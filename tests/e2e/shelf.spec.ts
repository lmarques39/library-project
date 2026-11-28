import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { expectNoAxeViolations, seed } from './helpers';

// The private family shelf (/entrar, /estante). Needs the local seed with SEED_SHELF_DEMO=1 and a
// reader account (READER_EMAIL/READER_PASSWORD in .env, created by `npm run setup` / `npm run seed`).
// The tests that log in through the API or change nothing run once (light project); the axe scans run in both themes.
test.skip(
  !process.env.READER_PASSWORD || !process.env.ADMIN_PASSWORD,
  'Run `npm run setup` and `npm run seed` first (.env needs READER_* and SEED_SHELF_DEMO=1)',
);

// The whole file runs in one worker, in order: every test logs the same reader in,
// and Payload keeps sessions on the user record, so concurrent logins race.
test.describe.configure({ mode: 'serial' });

const AVO = { title: 'Receitas da Avó (livro de demonstração)', slug: 'receitas-da-avo-livro-de-demonstracao' };
const LETTERS = { title: 'Family Letters (demo book)', slug: 'family-letters-demo-book' };

async function uiLogin(page: Page, next?: string) {
  await page.goto(next ? `/entrar?seguinte=${next}` : '/entrar');
  await page.getByLabel('Nome de utilizador ou email').fill(process.env.READER_EMAIL!);
  await page.getByLabel('Palavra-passe').fill(process.env.READER_PASSWORD!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  // The pathname, not the whole URL: /entrar?seguinte=/estante would match too and end the wait before the login.
  await page.waitForURL((url) => url.pathname.startsWith('/estante'), { timeout: 15_000 });
}

/** Fetch from inside the page, so the browser sends the SameSite=Strict session cookie. */
async function inPageFetch(page: Page, url: string) {
  return page.evaluate(async (u) => {
    const r = await fetch(u);
    const bytes = new Uint8Array(await r.arrayBuffer()).subarray(0, 5);
    return {
      status: r.status,
      contentType: r.headers.get('content-type'),
      cacheControl: r.headers.get('cache-control') ?? '',
      disposition: r.headers.get('content-disposition') ?? '',
      head: String.fromCharCode(...bytes),
    };
  }, url);
}

async function apiLogin(request: APIRequestContext, email: string, password: string) {
  const res = await request.post('/api/users/login', { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBe(true);
  return { Authorization: `JWT ${(await res.json()).token}` };
}

/** File and cover ids of the demo book, read as the admin, so the anonymous tests probe ids that really exist. */
async function demoIds(request: APIRequestContext) {
  const admin = await apiLogin(request, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
  const res = await request.get(`/api/shelf-books?where[slug][equals]=${AVO.slug}&depth=1`, { headers: admin });
  const doc = (await res.json()).docs[0];
  return { fileId: doc.file.id as number, coverId: doc.cover.id as number };
}

test.describe('anonymous visitors', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(({ colorScheme }) => colorScheme !== 'light', 'API checks run once (light project)');

  test('/estante sends them to /entrar; a book, its file and its cover are 404; the API is closed', async ({ page, request }) => {
    await page.goto('/estante');
    await expect(page).toHaveURL(/\/entrar\?seguinte=(%2F|\/)estante$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar na área da família');

    expect((await request.get(`/estante/${AVO.slug}`)).status()).toBe(404);
    expect((await request.get('/estante/nao-existe')).status()).toBe(404);
    const { fileId, coverId } = await demoIds(request);
    expect((await request.get(`/estante/ficheiro/${fileId}`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get(`/estante/capa/${coverId}`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get('/api/shelf-books')).status()).toBe(403);
    expect((await request.get('/api/shelf-files')).status()).toBe(403);
    expect((await request.get('/api/shelf-covers')).status()).toBe(403);
  });

  test('wrong password shows an announced error and keeps focus on it', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByLabel('Nome de utilizador ou email').fill(process.env.READER_EMAIL!);
    await page.getByLabel('Palavra-passe').fill('palavra-passe-errada-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    const error = page.locator('#entrar-erro');
    await expect(error).toContainText('Nome de utilizador, email ou palavra-passe incorretos');
    await expect(error).toBeFocused();
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('the login page does not follow an external "seguinte"', async ({ page }) => {
    await uiLogin(page, 'https://evil.example');
    expect(new URL(page.url()).pathname).toBe('/estante');
    await page.goto('/entrar?seguinte=//evil.example/estante');
    expect(new URL(page.url()).hostname).not.toContain('evil');
    expect(new URL(page.url()).pathname).toBe('/estante');
  });
});

test.describe('family reader', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(({ colorScheme }) => colorScheme !== 'light', 'stateful checks run once (light project)');

  test('logs in through /entrar, searches, filters, reads a book and downloads the PDF', async ({ page }) => {
    await uiLogin(page, '/estante');
    const response = await page.goto('/estante');
    expect(response!.headers()['x-robots-tag']).toBe('noindex, nofollow');
    expect(response!.headers()['cache-control']).toContain('no-store');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estante da família');
    await expect(page.getByRole('heading', { level: 2, name: /livros? na estante/ })).toBeVisible();
    await expect(page.getByRole('link', { name: AVO.title })).toBeVisible();
    await expect(page.getByRole('link', { name: LETTERS.title })).toBeVisible();

    // Text search ignores case and accents: "AVO" finds "Avó".
    await page.goto('/estante?q=AVO');
    await expect(page.getByRole('heading', { level: 2, name: '1 livro encontrados' })).toBeVisible();
    await expect(page.getByRole('link', { name: AVO.title })).toBeVisible();
    await expect(page.getByRole('link', { name: LETTERS.title })).toHaveCount(0);

    // Filter by language, through the GET form.
    await page.goto('/estante');
    await page.getByLabel('Língua').selectOption('en');
    await page.getByRole('button', { name: 'Pesquisar' }).click();
    await expect(page).toHaveURL(/lingua=en/);
    await expect(page.getByRole('link', { name: LETTERS.title })).toBeVisible();
    await expect(page.getByRole('link', { name: AVO.title })).toHaveCount(0);
    await page.goto('/estante?q=xyzxyz');
    await expect(page.getByRole('heading', { level: 2, name: 'Nenhum livro encontrado' })).toBeVisible();

    // Book page: title first, cover with alt text, data list, download.
    await page.goto(`/estante/${AVO.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(AVO.title);
    const cover = page.locator('figure img');
    await expect(cover).toHaveAttribute('alt', /Capa/);
    // Fetched from inside the page: Playwright's request API does not send SameSite=Strict
    // cookies, the browser (same site) does.
    const coverRes = await inPageFetch(page, (await cover.getAttribute('src'))!);
    expect(coverRes.status).toBe(200);
    expect(coverRes.cacheControl).toMatch(/^private\b/); // never shared caches
    await expect(page.locator('dl dt').first()).toBeVisible();
    const link = page.getByRole('link', { name: /^Descarregar PDF \(/ });
    await expect(link).toBeVisible();
    const pdf = await inPageFetch(page, (await link.getAttribute('href'))!);
    expect(pdf.status).toBe(200);
    expect(pdf.contentType).toBe('application/pdf');
    expect(pdf.cacheControl).toBe('private, no-store');
    expect(pdf.disposition).toMatch(/^attachment/);
    // Named after the book, not the stored file (which carries a random suffix on Blob).
    expect(pdf.disposition).toContain(`filename="${AVO.slug}.pdf"`);
    expect(pdf.head).toBe('%PDF-');
  });

  test('a logged-in visitor is sent from /entrar to /estante; "Sair" ends the session', async ({ page }) => {
    await uiLogin(page);
    await page.goto('/entrar');
    await expect(page).toHaveURL(/\/estante$/);
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
    await page.goto('/estante');
    await expect(page).toHaveURL(/\/entrar/);
    expect((await inPageFetch(page, `/estante/${AVO.slug}`)).status).toBe(404); // in-page: the browser would send the cookie if it still existed
  });

  test('a reader cannot use /admin, write anything or read staff data', async ({ page, request }) => {
    await uiLogin(page);
    await page.goto('/admin');
    await expect(page.getByText(/not allowed to access this page|unauthorized/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'Holdings' })).toHaveCount(0);

    const reader = await apiLogin(request, process.env.READER_EMAIL!, process.env.READER_PASSWORD!);
    const { workId } = seed.pdfRecordWork();
    const marker = `leitor ${Date.now()}`;
    expect((await request.post('/api/shelf-books', { headers: reader, data: { title: marker } })).status()).toBe(403);
    expect((await request.post('/api/files', { headers: reader, data: { description: marker } })).status()).toBe(403);
    expect((await request.post('/api/covers', { headers: reader, data: { alt: marker } })).status()).toBe(403);
    expect((await request.patch(`/api/works/${workId}`, { headers: reader, data: { title: marker } })).status()).toBe(403);
    expect((await request.get('/api/files', { headers: reader })).status()).toBe(403);
    expect((await request.get('/api/works', { headers: reader })).status()).toBe(403);
    const users = await (await request.get('/api/users', { headers: reader })).json();
    expect(users.docs).toHaveLength(1); // only themself
    // What they may do: read the shelf through the API.
    expect((await request.get('/api/shelf-books', { headers: reader })).status()).toBe(200);
    expect((await request.patch(`/api/users/${users.docs[0].id}`, { headers: reader, data: { name: marker } })).status()).toBe(403);
  });
});

test.describe('username-only accounts', () => {
  test.skip(({ colorScheme }) => colorScheme !== 'light', 'API checks run once (light project)');

  test('a reader with a username and no email logs in on /entrar; bad usernames are refused', async ({ page, request }) => {
    const admin = await apiLogin(request, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
    const username = `leitor-${Date.now()}`;
    const password = 'Estante-Teste-9421!';
    // A username containing "@" (it could equal someone's email), spaces or a single letter is refused.
    for (const bad of ['alguem@example.org', 'com espaco', 'a']) {
      const res = await request.post('/api/users', { headers: admin, data: { username: bad, password, role: 'reader' } });
      expect(res.status(), bad).toBe(400);
    }
    // The password may not contain the username.
    expect((await request.post('/api/users', { headers: admin, data: { username, password: `${username}-1234`, role: 'reader' } })).status()).toBe(400);
    // Neither a username nor an email: refused.
    expect((await request.post('/api/users', { headers: admin, data: { password, role: 'reader' } })).status()).toBe(400);

    const created = await request.post('/api/users', { headers: admin, data: { username, password, name: 'Leitor de teste', role: 'reader' } });
    expect(created.status()).toBe(201);
    const id = (await created.json()).doc.id as number;
    try {
      await page.goto('/entrar');
      await page.getByLabel('Nome de utilizador ou email').fill(username.toUpperCase()); // case-insensitive
      await page.getByLabel('Palavra-passe').fill(password);
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForURL((url) => url.pathname === '/estante', { timeout: 15_000 });
      await expect(page.locator('main')).toContainText('Leitor de teste');
      await expect(page.getByRole('link', { name: AVO.title })).toBeVisible();
    } finally {
      expect((await request.delete(`/api/users/${id}`, { headers: admin })).status()).toBe(200);
    }
  });
});

test.describe('isolation from the public catalogue', () => {
  test.skip(({ colorScheme }) => colorScheme !== 'light', 'API checks run once (light project)');

  test('no shelf book appears in the search index, the open data, the sitemap or the home page', async ({ request }) => {
    for (const url of ['/dados/pesquisa.json', '/dados/catalogo.json', '/dados/catalogo.csv', '/sitemap.xml', '/']) {
      const body = await (await request.get(url)).text();
      expect(body, url).not.toContain('livro de demonstração');
      expect(body, url).not.toContain('Family Letters');
      expect(body, url).not.toContain(AVO.slug);
      expect(body, url).not.toContain('/estante/');
    }
  });
});

// Page-level accessibility, in both themes. Runs once (light project) and switches
// the theme itself: Payload keeps sessions on the user record, so the light and
// dark projects logging the same reader in at the same moment would race and
// invalidate each other's session.
test.describe('accessibility', () => {
  test.skip(({ colorScheme }) => colorScheme !== 'light', 'one login; both themes are checked inside');

  test('/entrar, /estante and a shelf book have no axe violations (light and dark)', async ({ page }, testInfo) => {
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/entrar');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page, testInfo, `entrar-${theme}`);
    }

    await uiLogin(page);
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/estante');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estante da família');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expectNoAxeViolations(page, testInfo, `estante-${theme}`);

      await page.goto(`/estante/${AVO.slug}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(AVO.title);
      await expectNoAxeViolations(page, testInfo, `estante-livro-${theme}`);
    }
  });
});
