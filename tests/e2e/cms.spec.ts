import { expect, test, type APIRequestContext } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { seed } from './helpers';

// These tests change data, so they run once (light project), in order, and
// undo every change they make.
test.describe.configure({ mode: 'serial' });
test.skip(({ colorScheme }) => colorScheme !== 'light', 'CMS tests run once (light project)');
test.skip(!process.env.ADMIN_PASSWORD || !process.env.LIBRARIAN_PASSWORD, 'Run `npm run setup` first (.env)');

async function login(request: APIRequestContext, email: string, password: string) {
  const res = await request.post('/api/users/login', { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBe(true);
  return { Authorization: `JWT ${(await res.json()).token}` };
}

test('admin signs in to /admin (English UI) and sees the catalogue collections', async ({ page }) => {
  await page.goto('/admin');
  await page.locator('#field-email').fill(process.env.ADMIN_EMAIL!);
  await page.locator('#field-password').fill(process.env.ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('link', { name: 'Holdings' }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('link', { name: 'PDF files' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Works' }).first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('an edit in the CMS reaches the public page and the search index', async ({ request, page }) => {
  const auth = await login(request, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
  const { href } = seed.pdfRecord();
  const id = Number(href.split('/').at(-1)!.split('-')[0]);
  const marker = `edição de teste ${Date.now()}`;
  try {
    expect((await request.patch(`/api/editions/${id}`, { headers: auth, data: { subtitle: marker } })).ok()).toBe(true);
    // On-demand revalidation: the next visit regenerates, the one after serves it.
    await expect
      .poll(async () => (await page.goto(href), await page.locator('main').textContent()), { timeout: 15_000 })
      .toContain(marker);
    const index = await (await request.get('/dados/pesquisa.json')).text();
    expect(index).toContain(marker);
  } finally {
    await request.patch(`/api/editions/${id}`, { headers: auth, data: { subtitle: null } });
  }
});

test('an edition edit also reaches the open-data exports (JSON and CSV)', async ({ request }) => {
  const auth = await login(request, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
  const { id } = seed.firstEdition();
  const marker = `exportação de teste ${Date.now()}`;
  try {
    expect((await request.patch(`/api/editions/${id}`, { headers: auth, data: { subtitle: marker } })).ok()).toBe(true);
    await expect.poll(async () => (await request.get('/dados/catalogo.json')).text(), { timeout: 15_000 }).toContain(marker);
    await expect.poll(async () => (await request.get('/dados/catalogo.csv')).text(), { timeout: 15_000 }).toContain(marker);
  } finally {
    await request.patch(`/api/editions/${id}`, { headers: auth, data: { subtitle: null } });
  }
  await expect.poll(async () => (await request.get('/dados/catalogo.json')).text(), { timeout: 15_000 }).not.toContain(marker);
});

// Catalogue metadata is admin-only (SECURITY.md): librarians manage holdings and PDFs of their own library.
test('librarians cannot change works, authors, editions, themes or libraries; admins can', async ({ request }) => {
  const librarian = await login(request, process.env.LIBRARIAN_EMAIL!, process.env.LIBRARIAN_PASSWORD!);
  const admin = await login(request, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
  const { workId } = seed.pdfRecordWork();
  const personId = seed.firstAuthorId();
  const marker = `teste ${Date.now()}`;

  // Read the current values so every change can be undone.
  const work = await (await request.get(`/api/works/${workId}`)).json();
  const person = await (await request.get(`/api/persons/${personId}`)).json();

  for (const [url, data] of [
    [`/api/works/${workId}`, { title: marker }],
    [`/api/persons/${personId}`, { bio: marker }],
    [`/api/editions/${seed.firstEdition().id}`, { subtitle: marker }],
    ['/api/libraries/bm-lisboa', { hours: marker }],
  ] as const) {
    expect((await request.patch(url, { headers: librarian, data })).status(), `librarian PATCH ${url}`).toBe(403);
  }
  expect((await request.post('/api/works', { headers: librarian, data: { id: 'w999999', title: marker } })).status()).toBe(403);
  expect((await request.delete(`/api/persons/${personId}`, { headers: librarian })).status()).toBe(403);

  try {
    expect((await request.patch(`/api/works/${workId}`, { headers: admin, data: { title: marker } })).ok()).toBe(true);
    expect((await request.patch(`/api/persons/${personId}`, { headers: admin, data: { bio: marker } })).ok()).toBe(true);
  } finally {
    await request.patch(`/api/works/${workId}`, { headers: admin, data: { title: work.title } });
    await request.patch(`/api/persons/${personId}`, { headers: admin, data: { bio: person.bio } });
  }
  expect((await (await request.get(`/api/works/${workId}`)).json()).title).toBe(work.title);
});

test('librarians only manage their own library, and rights are enforced', async ({ request }) => {
  const auth = await login(request, process.env.LIBRARIAN_EMAIL!, process.env.LIBRARIAN_PASSWORD!);
  const other = seed.itemNotOf('bm-lisboa');
  expect((await request.patch(`/api/items/${other.id}`, { headers: auth, data: { access: 'unavailable' } })).status()).toBe(403);

  const protectedItem = seed.itemOf('bm-lisboa', (i) => i.rights === 'in_copyright');
  const res = await request.patch(`/api/items/${protectedItem.id}`, { headers: auth, data: { access: 'pdf' } });
  expect(res.status()).toBe(400);
  expect(JSON.stringify(await res.json())).toContain('Access');

  expect((await request.delete(`/api/editions/${seed.firstEdition().id}`, { headers: auth })).status()).toBe(403);
  expect((await request.get('/api/users', { headers: auth })).ok()).toBe(true); // only sees self
  const users = await (await request.get('/api/users', { headers: auth })).json();
  expect(users.docs).toHaveLength(1);
});

test('a librarian uploads a PDF and it becomes downloadable; removing it withdraws it', async ({ request, page }) => {
  const auth = await login(request, process.env.LIBRARIAN_EMAIL!, process.env.LIBRARIAN_PASSWORD!);
  const item = seed.itemOf('bm-lisboa', (i) => i.rights === 'public_domain' && i.access !== 'pdf');
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Teste');
  const pdf = Buffer.from(await doc.save());

  const upload = await request.post('/api/files', {
    headers: auth,
    multipart: {
      file: { name: `teste-${Date.now()}.pdf`, mimeType: 'application/pdf', buffer: pdf },
      _payload: JSON.stringify({ description: 'Ficheiro de teste' }),
    },
  });
  expect(upload.ok(), await upload.text()).toBe(true);
  const fileId = (await upload.json()).doc.id;

  try {
    // `uploadedBy` is set once on upload and cannot be reassigned through the API.
    const me = (await (await request.get('/api/users/me', { headers: auth })).json()).user;
    const admin = await login(request, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
    const adminId = (await (await request.get('/api/users/me', { headers: admin })).json()).user.id;
    expect(adminId).not.toBe(me.id);
    await request.patch(`/api/files/${fileId}`, { headers: auth, data: { uploadedBy: adminId } });
    await request.patch(`/api/files/${fileId}`, { headers: admin, data: { uploadedBy: adminId } });
    const stored = (await (await request.get(`/api/files/${fileId}`, { headers: admin })).json()).uploadedBy;
    expect(typeof stored === 'object' ? stored.id : stored).toBe(me.id);

    const patch = await request.patch(`/api/items/${item.id}`, { headers: auth, data: { file: fileId, access: 'pdf' } });
    expect(patch.ok(), await patch.text()).toBe(true);
    const dl = await request.get(`/descarregar/${item.id}`);
    expect(dl.status()).toBe(200);
    expect(dl.headers()['content-type']).toBe('application/pdf');
  } finally {
    await request.patch(`/api/items/${item.id}`, { headers: auth, data: { access: item.access, file: null } });
    await request.delete(`/api/files/${fileId}`, { headers: auth });
  }
  expect((await request.get(`/descarregar/${item.id}`)).status()).toBe(404);
  await page.goto('/');
});

// Only staff upload covers, and only safe images with licence data (here, not in covers.spec.ts, so it
// runs in series with the other CMS tests: uploads revalidate the whole site).
test.describe('covers collection', () => {

  // 1x1 transparent PNG.
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  const meta = { alt: 'Teste', credit: 'Teste', license: 'CC0', sourceUrl: 'https://commons.wikimedia.org/wiki/File:Teste.png' };

  // Sign in again (up to 3 times) if the token's session ended mid-test (an authenticated call gets 403).
  async function login(request: APIRequestContext) {
    const res = await request.post('/api/users/login', {
      data: { email: process.env.LIBRARIAN_EMAIL, password: process.env.LIBRARIAN_PASSWORD },
    });
    return { Authorization: `JWT ${(await res.json()).token}` };
  }
  type Upload = { name: string; mimeType: string; buffer: Buffer };
  const send = (request: APIRequestContext, headers: Record<string, string>, file: Upload, data: object) =>
    request.post('/api/covers', { headers, multipart: { file, _payload: JSON.stringify(data) } });
  async function post(request: APIRequestContext, headers: Record<string, string>, file: Upload, data: object) {
    let res = await send(request, headers, file, data);
    for (let i = 0; i < 3 && res.status() === 403 && headers.Authorization; i++) {
      Object.assign(headers, await login(request));
      res = await send(request, headers, file, data);
    }
    return res;
  }
  const status = async (res: Awaited<ReturnType<typeof post>>) => (res.status() === 400 ? 400 : `${res.status()} ${await res.text()}`);

  test('anonymous users cannot upload; public can list', async ({ request }) => {
    const res = await post(request, {}, { name: 't.png', mimeType: 'image/png', buffer: PNG }, meta);
    expect(res.status()).toBe(403);
    const list = await request.get('/api/covers');
    expect(list.status()).toBe(200);
    expect(JSON.stringify(await list.json())).not.toMatch(/uploadedBy/);
  });

  test('SVG, mislabelled files, missing licence data and http sources are refused', async ({ request }) => {
    const auth = await login(request);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(await status(await post(request, auth, { name: 't.svg', mimeType: 'image/svg+xml', buffer: svg }, meta))).toBe(400);
    // An SVG dressed up as a PNG.
    expect(await status(await post(request, auth, { name: 't.png', mimeType: 'image/png', buffer: svg }, meta))).toBe(400);
    // A PDF is not an image.
    // (refused either by our byte check, 400, or by Payload's own file-type check, 403)
    expect([400, 403]).toContain((await post(request, auth, { name: 't.png', mimeType: 'image/png', buffer: Buffer.from('%PDF-1.4\n') }, meta)).status());
    const png = { name: 't.png', mimeType: 'image/png', buffer: PNG };
    expect(await status(await post(request, auth, png, { ...meta, alt: '' }))).toBe(400);
    expect(await status(await post(request, auth, png, { ...meta, credit: '' }))).toBe(400);
    expect(await status(await post(request, auth, png, { ...meta, license: '' }))).toBe(400);
    expect(await status(await post(request, auth, png, { ...meta, sourceUrl: 'http://example.org/x' }))).toBe(400);
    expect(await status(await post(request, auth, png, { ...meta, sourceUrl: 'javascript:alert(1)' }))).toBe(400);
  });

  test('a valid image with licence data is accepted, then removed', async ({ request }) => {
    const auth = await login(request);
    const res = await post(request, auth, { name: `teste-${Date.now()}.png`, mimeType: 'image/png', buffer: PNG }, meta);
    expect(res.status(), await res.text()).toBe(201);
    const id = (await res.json()).doc.id;
    expect((await request.delete(`/api/covers/${id}`, { headers: auth })).ok()).toBe(true);
  });
});
