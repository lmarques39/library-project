import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { applyDownload, budgetBytes, monthOf, secondsUntilNextMonth } from '../../lib/budget-core';
import { siteCsp } from '../../lib/security-headers';
import { mockMapTiles, seed, trackErrors, waitForResults } from './helpers';

// Security headers, CSP (zero violations on real pages), REST API exposure,
// upload validation and the staff password / lockout rules. SECURITY.md lists
// the measures these tests pin down.

/** Records CSP violations from the first script on (before any page code runs). */
async function trackCsp(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__csp.push(`${e.effectiveDirective} blocked ${e.blockedURI || '(inline)'} at ${e.sourceFile}:${e.lineNumber}`);
    });
  });
  const errors = trackErrors(page);
  return async () => {
    const csp = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
    return { csp, errors };
  };
}

const directives = (csp: string) =>
  Object.fromEntries(
    csp
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([name, ...values]) => [name!, values]),
  );

function expectCommonHeaders(h: Record<string, string>) {
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['cross-origin-opener-policy']).toBe('same-origin');
  for (const feature of ['camera', 'microphone', 'geolocation', 'payment', 'usb']) {
    expect(h['permissions-policy']).toContain(`${feature}=()`);
  }
  expect(h['x-powered-by']).toBeUndefined();
  // Local `next start` is plain http: no HSTS (it is sent only when SITE_URL is https in production).
  expect(h['strict-transport-security']).toBeUndefined();
  const d = directives(h['content-security-policy']!);
  expect(d['object-src']).toEqual(["'none'"]);
  expect(d['base-uri']).toEqual(["'self'"]);
  expect(d['form-action']).toEqual(["'self'"]);
  expect(d['frame-ancestors']).toEqual(["'none'"]);
  expect(d['script-src']).not.toContain("'unsafe-eval'");
  expect(d['img-src']).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:']));
  expect(d['upgrade-insecure-requests']).toBeUndefined();
  return d;
}

test.describe('HTTP security headers', () => {
  test('public page: strict site CSP', async ({ request }) => {
    const res = await request.get('/');
    expect(res.status()).toBe(200);
    const csp = res.headersArray().filter((x) => x.name.toLowerCase() === 'content-security-policy');
    expect(csp, 'exactly one CSP header').toHaveLength(1);
    const d = expectCommonHeaders(res.headers());
    expect(d['default-src']).toEqual(["'self'"]);
    expect(d['style-src']).toEqual(["'self'"]);
    expect(d['worker-src']).toEqual(["'self'", 'blob:']);
    expect(d['connect-src']).toEqual(["'self'", 'https://tiles.openfreemap.org']);
    expect(d['frame-src']).toEqual(["'none'"]);
  });

  test('PDF download: attachment, nosniff, revalidated cache; GET/HEAD only', async ({ request }) => {
    const { item } = seed.pdfRecord();
    const url = `/descarregar/${item.id}`;
    const res = await request.get(url);
    expect(res.status()).toBe(200);
    const h = res.headers();
    expectCommonHeaders(h);
    expect(h['content-type']).toBe('application/pdf');
    expect(h['content-disposition']).toMatch(/^attachment; filename="[A-Za-z0-9._-]+\.pdf"; filename\*=UTF-8''[\w.%-]+\.pdf$/);
    expect(h['cache-control']).toBe('private, no-cache');
    expect(h.etag).toBeTruthy();
    expect(h.location).toBeUndefined(); // streamed by the site, never a redirect to Blob
    expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');

    const again = await request.get(url, { headers: { 'If-None-Match': h.etag! } });
    expect(again.status()).toBe(304);

    const head = await request.head(url);
    expect(head.status()).toBe(200);
    expect(head.headers()['content-length']).toBe(h['content-length']);
    expect((await head.body()).length).toBe(0);

    for (const method of ['POST', 'PUT', 'DELETE']) {
      expect((await request.fetch(url, { method })).status(), method).toBe(405);
    }
  });

  test('work PDF: attachment, ETag/304, HEAD, GET/HEAD only', async ({ request }) => {
    const url = `/descarregar/obra/${seed.freeTextWorkId()}`;
    const res = await request.get(url);
    expect(res.status()).toBe(200);
    const h = res.headers();
    expectCommonHeaders(h);
    expect(h['content-type']).toBe('application/pdf');
    expect(h['content-disposition']).toMatch(/^attachment; filename="[A-Za-z0-9._-]+\.pdf"; filename\*=UTF-8''[\w.%-]+\.pdf$/);
    expect(h['cache-control']).toBe('private, no-cache');
    expect(h.etag).toBeTruthy();
    expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');

    expect((await request.get(url, { headers: { 'If-None-Match': h.etag! } })).status()).toBe(304);

    const head = await request.head(url);
    expect(head.status()).toBe(200);
    expect(head.headers()['content-length']).toBe(h['content-length']);
    expect((await head.body()).length).toBe(0);

    for (const method of ['POST', 'PUT', 'DELETE']) {
      expect((await request.fetch(url, { method })).status(), method).toBe(405);
    }
    expect((await request.get('/descarregar/obra/w-nao-existe')).status()).toBe(404);
  });

  test('/admin: its own CSP (inline styles allowed), still no framing', async ({ request }) => {
    const res = await request.get('/admin/login');
    expect(res.status()).toBe(200);
    const csp = res.headersArray().filter((x) => x.name.toLowerCase() === 'content-security-policy');
    expect(csp, 'exactly one CSP header').toHaveLength(1);
    const d = expectCommonHeaders(res.headers());
    expect(d['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d['connect-src']).not.toContain('https://tiles.openfreemap.org');
  });
});

test.describe('Content-Security-Policy: no violations', () => {
  const PAGES: { name: string; path: string; ready?: (page: Page) => Promise<void> }[] = [
    { name: 'início', path: '/' },
    { name: 'pesquisa', path: '/pesquisa?q=e%C3%A7a', ready: waitForResults },
    { name: 'pesquisa avançada', path: '/pesquisa/avancada' },
    { name: 'livro', path: seed.pdfRecord().href },
    { name: 'autores', path: '/autores' },
    { name: 'temas', path: '/temas' },
    { name: 'tema', path: '/temas/leituras-do-secundario' },
    { name: 'sobre', path: '/sobre' },
    { name: 'acessibilidade', path: '/acessibilidade' },
    { name: 'dados abertos', path: '/dados-abertos' },
    { name: '404', path: '/nao-existe' },
  ];
  for (const p of PAGES) {
    test(p.name, async ({ page }) => {
      const report = await trackCsp(page);
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      await p.ready?.(page);
      const { csp, errors } = await report();
      expect(csp).toEqual([]);
      expect(errors.filter((e) => p.path !== '/nao-existe' || !/404/.test(e))).toEqual([]);
    });
  }

  test('bibliotecas with the map open (MapLibre worker + tiles)', async ({ page }) => {
    await mockMapTiles(page);
    const report = await trackCsp(page);
    await page.goto('/bibliotecas');
    await page.getByRole('button', { name: 'Mostrar o mapa' }).click();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await expect(page.locator('.maplibregl-marker').first()).toBeAttached();
    await expect(page.locator('.maplibregl-ctrl-zoom-in')).toBeVisible();
    const { csp, errors } = await report();
    expect(csp).toEqual([]);
    expect(errors).toEqual([]);
    await expect(page.getByRole('alert', { name: /mapa/ })).toHaveCount(0);
  });

  test('/admin login page', async ({ page }) => {
    const report = await trackCsp(page);
    await page.goto('/admin/login');
    await expect(page.locator('#field-username')).toBeVisible();
    await page.waitForLoadState('networkidle');
    const { csp, errors } = await report();
    expect(csp).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('REST API exposure (anonymous)', () => {
  test('users and files are not readable; accounts cannot be created', async ({ request }) => {
    for (const path of ['/api/users', '/api/users/count', '/api/files', '/api/files/count', '/api/payload-preferences']) {
      expect((await request.get(path)).status(), path).toBe(403);
    }
    const { item } = seed.pdfRecord();
    expect((await request.get(`/api/items/${item.id}?depth=2`)).status()).toBe(403);

    const strong = { email: `intruso-${Date.now()}@example.org`, password: 'uma-frase-longa-e-segura-123' };
    expect((await request.post('/api/users', { data: { ...strong, role: 'admin' } })).status()).toBe(403);
    expect((await request.post('/api/users/first-register', { data: strong })).status()).toBe(403);
    expect((await request.get('/api/users/me')).ok()).toBe(true);
    expect((await (await request.get('/api/users/me')).json()).user).toBeNull();
    expect((await request.post('/api/graphql', { data: { query: '{ Users { docs { email } } }' } })).status()).toBe(404);
  });

  test('the catalogue API is closed to anonymous users', async ({ request }) => {
    for (const path of ['/api/works', '/api/editions', '/api/items', '/api/covers', '/api/libraries', '/api/persons', '/api/subjects', '/api/globals/most-viewed', '/api/globals/usage']) {
      expect((await request.get(path)).status(), path).toBe(403);
    }
  });

  test('CORS: only trusted origins get credentials', async ({ request }) => {
    const evil = await request.get('/api/users/me', { headers: { Origin: 'https://evil.example' } });
    expect(evil.headers()['access-control-allow-origin']).toBeUndefined();
    const ours = await request.get('/api/users/me', { headers: { Origin: 'http://localhost:4173' } });
    expect(ours.headers()['access-control-allow-origin']).toBe('http://localhost:4173');
  });
});

test.describe('staff accounts and uploads', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(({ colorScheme }) => colorScheme !== 'light', 'API tests run once (light project)');
  test.skip(!process.env.ADMIN_PASSWORD, 'Run `npm run setup` first (.env)');

  async function adminAuth(request: APIRequestContext) {
    const res = await request.post('/api/users/login', {
      data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    expect(res.ok()).toBe(true);
    return { Authorization: `JWT ${(await res.json()).token}` };
  }

  test('login cookie is HttpOnly + SameSite=Strict; other origins cannot use it (CSRF)', async ({ playwright, baseURL }) => {
    const ctx = await playwright.request.newContext({ baseURL });
    try {
      const res = await ctx.post('/api/users/login', {
        data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
      });
      expect(res.ok()).toBe(true);
      const cookie = res.headersArray().find((x) => x.name.toLowerCase() === 'set-cookie' && /payload-token=/.test(x.value))!.value;
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      // With the cookie: our origin is signed in, a foreign origin is not.
      expect((await (await ctx.get('/api/users/me', { headers: { Origin: 'http://localhost:4173' } })).json()).user).not.toBeNull();
      expect((await (await ctx.get('/api/users/me', { headers: { Origin: 'https://evil.example' } })).json()).user).toBeNull();
    } finally {
      await ctx.dispose();
    }
  });

  test('/admin signed in: dashboard, lists and edit views have no CSP violations', async ({ page }) => {
    const report = await trackCsp(page);
    await page.goto('/admin');
    await page.locator('#field-username').fill(process.env.ADMIN_EMAIL!);
    await page.locator('#field-password').fill(process.env.ADMIN_PASSWORD!);
    await page.locator('button[type="submit"]').click();
    await expect(page.getByRole('link', { name: 'Holdings' }).first()).toBeVisible({ timeout: 15_000 });
    const { item } = seed.pdfRecord();
    for (const path of ['/admin/collections/files/create', `/admin/collections/items/${item.id}`, '/admin/account']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const { csp, errors } = await report();
      expect(csp, path).toEqual([]);
      expect(errors, path).toEqual([]);
    }
  });

  test('uploads: only real PDFs are accepted, whatever the name or Content-Type', async ({ request }) => {
    const auth = await adminAuth(request);
    const fakes = [
      { label: 'text renamed .pdf', name: 'falso.pdf', buffer: Buffer.from('Isto não é um PDF.\n'.repeat(20)) },
      { label: 'HTML renamed .pdf', name: 'pagina.pdf', buffer: Buffer.from('<!doctype html><script>alert(1)</script>') },
      { label: 'SVG renamed .pdf', name: 'imagem.pdf', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') },
      { label: 'PNG renamed .pdf', name: 'imagem2.pdf', buffer: Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex') },
    ];
    const pdf = Buffer.from(await (await PDFDocument.create()).save());
    fakes.push({ label: 'real PDF named .svg', name: 'documento.svg', buffer: pdf });
    for (const f of fakes) {
      const res = await request.post('/api/files', {
        headers: auth,
        multipart: { file: { name: f.name, mimeType: 'application/pdf', buffer: f.buffer } },
      });
      const body = await res.text();
      if (res.ok()) await request.delete(`/api/files/${JSON.parse(body).doc.id}`, { headers: auth });
      expect(res.status(), `${f.label}: ${body}`).toBe(400);
    }
  });

  test('password policy (12+ characters) and lockout after 5 failed logins', async ({ request }) => {
    const auth = await adminAuth(request);
    const email = `teste-bloqueio-${Date.now()}@example.org`;
    const password = 'frase-de-teste-muito-longa-42';
    const weak = await request.post('/api/users', {
      headers: auth,
      data: { email, password: 'curta123', role: 'librarian', library: 'bm-lisboa' },
    });
    expect(weak.status()).toBe(400);
    expect(await weak.text()).toContain('12 characters');

    const created = await request.post('/api/users', {
      headers: auth,
      data: { email, password, role: 'librarian', library: 'bm-lisboa' },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const id = (await created.json()).doc.id;
    try {
      expect((await request.patch(`/api/users/${id}`, { headers: auth, data: { password: 'ainda-curta' } })).status()).toBe(400);
      for (let i = 0; i < 5; i++) {
        expect((await request.post('/api/users/login', { data: { email, password: 'errada-errada-errada' } })).status()).toBe(401);
      }
      // Locked now: even the right password is refused.
      const locked = await request.post('/api/users/login', { data: { email, password } });
      expect(locked.status()).toBe(401);
      expect(await locked.text()).toMatch(/locked/i);
    } finally {
      expect((await request.delete(`/api/users/${id}`, { headers: auth })).ok()).toBe(true);
    }
  });
});

test.describe('CSP img-src without Blob (pure, no server)', () => {
  test('covers are same-origin: no Blob host in img-src', () => {
    const img = directives(siteCsp({ origin: 'http://localhost:3000' }))['img-src']!;
    expect(img).toContain("'self'");
    expect(img.join(' ')).not.toMatch(/blob\.vercel-storage\.com/);
  });
});

test.describe('monthly download budget (pure, no server)', () => {
  const MB = 1024 * 1024;
  const limit = 100 * MB;

  test('counts downloads and bytes within the month', () => {
    const first = applyDownload(null, 10 * MB, limit, '2026-11');
    expect(first).toEqual({ allowed: true, next: { month: '2026-11', bytes: 10 * MB, downloads: 1 } });
    const second = applyDownload(first.next, 5 * MB, limit, '2026-11');
    expect(second.next).toEqual({ month: '2026-11', bytes: 15 * MB, downloads: 2 });
  });

  test('refuses a download that would pass the limit, without counting it', () => {
    const stored = { month: '2026-11', bytes: 95 * MB, downloads: 7 };
    const over = applyDownload(stored, 6 * MB, limit, '2026-11');
    expect(over.allowed).toBe(false);
    expect(over.next).toEqual(stored);
    expect(applyDownload(stored, 5 * MB, limit, '2026-11').allowed).toBe(true); // exactly the limit
  });

  test('a new month starts from zero', () => {
    const r = applyDownload({ month: '2026-11', bytes: limit, downloads: 50 }, MB, limit, '2026-12');
    expect(r).toEqual({ allowed: true, next: { month: '2026-12', bytes: MB, downloads: 1 } });
  });

  test('budget from the environment, with a safe default', () => {
    expect(budgetBytes({ DOWNLOAD_BUDGET_MB: '10' })).toBe(10 * MB);
    expect(budgetBytes({})).toBe(6144 * MB);
    expect(budgetBytes({ DOWNLOAD_BUDGET_MB: 'abc' })).toBe(6144 * MB);
    expect(monthOf(new Date('2026-03-31T23:59:59Z'))).toBe('2026-03');
    expect(secondsUntilNextMonth(new Date('2026-11-30T23:00:00Z'))).toBe(3600);
  });
});
