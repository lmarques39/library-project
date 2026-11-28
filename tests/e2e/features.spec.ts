import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { mockMapTiles, resultCount, seed, trackErrors, waitForResults } from './helpers';

test.describe('search combobox (APG list autocomplete)', () => {
  test('suggestions, arrow keys, Enter chooses and searches', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    const box = page.getByRole('combobox', { name: 'Título, autor ou assunto' });
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(box).toHaveAttribute('aria-autocomplete', 'list');
    await box.fill('os mai');
    const list = page.getByRole('listbox', { name: 'Sugestões' });
    await expect(list).toBeVisible();
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    await expect(box).toHaveAttribute('aria-controls', (await list.getAttribute('id'))!);
    // Nothing is auto-selected; focus stays in the input.
    await expect(box).not.toHaveAttribute('aria-activedescendant');
    await box.press('ArrowDown');
    const first = list.getByRole('option').first();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(box).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id'))!);
    await expect(box).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: /sugest/ })).toHaveText(/\d+ sugest(ão|ões) disponíve(l|is)/);
    await box.press('Enter');
    await expect(page).toHaveURL(/\/pesquisa\?q=Os\+Maias/);
    await waitForResults(page);
    expect(errors).toEqual([]);
  });

  test('Escape closes the list, then clears the input', async ({ page }) => {
    await page.goto('/pesquisa');
    await waitForResults(page);
    const box = page.getByRole('combobox', { name: 'Título, autor, editor ou assunto' });
    await box.fill('florb');
    await expect(page.getByRole('listbox')).toBeVisible();
    await box.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(box).toHaveValue('florb');
    await box.press('Escape');
    await expect(box).toHaveValue('');
  });

  test('home scope "Autores" sends the query to /autores', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('radio', { name: 'Autores' }).check();
    const box = page.getByRole('combobox', { name: 'Nome do autor' });
    await box.fill('florbela');
    await expect(page.getByRole('listbox')).toBeHidden(); // suggestions are for books
    await box.press('Enter');
    await expect(page).toHaveURL(/\/autores\?q=florbela/);
    await expect(page.locator('main').getByRole('link', { name: /Espanca, Florbela/ })).toBeVisible();
    await expect(page.locator('main').getByRole('link', { name: /Queirós/ })).toBeHidden();
  });
});

test.describe('PDF downloads', () => {
  test('public-domain holding: real download, size shown, labelled per library', async ({ page }) => {
    const { href, item } = seed.pdfRecord();
    await page.goto(href);
    const link = page.locator(`a[href="/descarregar/${item.id}"]`);
    await expect(link).toHaveAccessibleName(/^Descarregar PDF \(\d+(,\d)? (KB|MB)\), exemplar da Biblioteca Municipal de /);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    const bytes = readFileSync((await download.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    // A complete text, not a one-page placeholder.
    expect(bytes.length).toBeGreaterThan(40_000);
    await expect(page.getByText(/O PDF tem o texto integral da obra, obtido de (Project Gutenberg|Wikisource)/)).toBeVisible();
  });

  test('protected translation: free original text + publisher page to view and buy', async ({ page, request }) => {
    const { href, workId } = seed.editionTitled('The Maias');
    await page.goto(href);
    await expect(page.getByRole('heading', { level: 2, name: 'Ler gratuitamente' })).toBeVisible();
    const free = page.getByRole('link', { name: /^Descarregar o texto integral \(PDF, [\d,]+ (KB|MB)\): Os Maias$/ });
    await expect(free).toHaveAttribute('href', `/descarregar/obra/${workId}`);
    const res = await request.get(`/descarregar/obra/${workId}`);
    expect(res.headers()['content-type']).toBe('application/pdf');
    const buy = page.getByRole('link', { name: 'The Maias' });
    await expect(buy).toHaveAttribute('href', 'https://www.ndbooks.com/book/the-maias/');
    await expect(buy).toHaveAttribute('lang', 'en');
    await expect(page.getByText('(sítio externo)').first()).toBeAttached();
  });

  test('in-copyright edition: no download button, explained, and the URL is refused', async ({ page, request }) => {
    const { href, item } = seed.inCopyrightRecord();
    await page.goto(href);
    await expect(page.getByRole('link', { name: /Descarregar PDF/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Direitos: Protegida por direitos de autor' })).toBeVisible();
    const res = await request.get(`/descarregar/${item.id}`);
    expect(res.status()).toBe(404);
  });

  test('an old or wrong slug redirects permanently to the current one', async ({ request }) => {
    const { href } = seed.pdfRecord();
    const id = href.split('/').at(-1)!.split('-')[0];
    const res = await request.get(`/livro/${id}-slug-antigo`, { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    // next start may repeat the Location header ("a, a"): read the first value.
    const location = (r: typeof res) => r.headersArray().find((h) => h.name.toLowerCase() === 'location')!.value.split(',')[0]!;
    expect(new URL(location(res), 'http://x').pathname).toBe(href);
    // The id alone also resolves to the canonical address.
    const bare = await request.get(`/livro/${id}`, { maxRedirects: 0 });
    expect(bare.status()).toBe(308);
    expect(new URL(location(bare), 'http://x').pathname).toBe(href);
    expect((await request.get(href, { maxRedirects: 0 })).status()).toBe(200);
  });

  test('path tricks are refused', async ({ request }) => {
    expect((await request.get('/descarregar/..%2F..%2F.env')).status()).toBe(404);
    expect((await request.get('/api/files')).status()).toBe(403);
  });
});

test.describe('advanced search', () => {
  test('error summary takes focus and links to the fields', async ({ page }) => {
    await page.goto('/pesquisa/avancada');
    await page.getByRole('button', { name: 'Pesquisar' }).click();
    const summary = page.getByRole('alert', { name: /problema/ });
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Preencha pelo menos um campo.');
    await expect(page).toHaveTitle(/^Erro: Pesquisa avançada/);

    await page.getByLabel('Desde o ano').fill('1950');
    await page.getByLabel('Até ao ano').fill('1900');
    await page.getByRole('button', { name: 'Pesquisar' }).click();
    const ate = page.getByLabel('Até ao ano');
    await expect(ate).toHaveAttribute('aria-invalid', 'true');
    await expect(ate).toHaveAccessibleDescription(/tem de ser igual ou posterior ao ano inicial/);
    await summary.getByRole('link', { name: /Até ao ano/ }).click();
    await expect(ate).toBeFocused();
  });

  test('valid fields become a filtered search with chips', async ({ page }) => {
    await page.goto('/pesquisa/avancada');
    await page.getByLabel('Título').fill('lusiadas');
    await page.getByLabel('Desde o ano').fill('1900');
    await page.getByLabel('Até ao ano').fill('1950');
    await page.getByRole('button', { name: 'Pesquisar' }).click();
    await expect(page).toHaveURL(/\/pesquisa\?titulo=lusiadas&de=1900&ate=1950/);
    await waitForResults(page);
    expect(await resultCount(page)).toBeGreaterThan(0);
    const chips = page.getByRole('list', { name: 'Filtros ativos' });
    await expect(chips.getByRole('button', { name: 'Remover filtro: Título: «lusiadas»' })).toBeVisible();
    await expect(chips.getByRole('button', { name: 'Remover filtro: Desde o ano 1900' })).toBeVisible();
    const years = (await page.locator('ol li dl div:first-child dd').allTextContents()).map(Number);
    expect(years.every((y) => y >= 1900 && y <= 1950)).toBe(true);
  });
});

test.describe('directories', () => {
  test('authors: A–Z index, live filter, author page', async ({ page }) => {
    await page.goto('/autores');
    await expect(page.getByRole('navigation', { name: 'Índice alfabético' })).toBeVisible();
    await page.getByLabel('Filtrar autores').fill('pessoa');
    await expect(page.getByRole('status').filter({ hasText: 'autor' })).toHaveText('1 autor para «pessoa»');
    await page.getByRole('link', { name: 'Pessoa, Fernando' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Fernando Pessoa' })).toBeFocused();
    await expect(page.getByRole('heading', { level: 3, name: 'Mensagem' })).toBeVisible();
  });

  test('libraries: grouped by district, filter, library page links to its catalogue', async ({ page }) => {
    await page.goto('/bibliotecas');
    await expect(page.getByRole('heading', { level: 2, name: 'Aveiro' })).toBeVisible();
    await page.getByLabel('Filtrar bibliotecas').fill('funchal');
    await expect(page.getByRole('link', { name: 'Biblioteca Municipal de Funchal' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Aveiro' })).toBeHidden();
    await page.getByRole('link', { name: 'Biblioteca Municipal de Funchal' }).click();
    await page.getByRole('link', { name: 'Ver os livros desta biblioteca' }).click();
    await waitForResults(page);
    await expect(page.getByRole('list', { name: 'Filtros ativos' })).toContainText('Município: Funchal');
  });

  test('map: nothing loads until asked; markers are keyboard links', async ({ page }) => {
    const tileRequests: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('openfreemap')) tileRequests.push(r.url());
    });
    await mockMapTiles(page);
    await page.goto('/bibliotecas');
    await page.waitForLoadState('networkidle');
    expect(tileRequests).toEqual([]);
    await page.getByRole('button', { name: 'Mostrar o mapa' }).click();
    const markers = page.locator('.maplibregl-marker[href^="/bibliotecas/"]');
    await expect(markers).toHaveCount(seed.counts.libraries, { timeout: 10_000 });
    await expect(markers.first()).toHaveAccessibleName(/^Biblioteca Municipal de .+ \(\d+ PDF\)$/);
    expect(tileRequests.length).toBeGreaterThan(0);
    await page.getByRole('link', { name: 'Saltar o mapa' }).click();
    await expect(page.locator('#depois-do-mapa')).toBeFocused();
  });

  test('themes list and theme page', async ({ page }) => {
    await page.goto('/temas');
    await page.getByRole('link', { name: 'Vozes femininas' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Vozes femininas' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Charneca em Flor' })).toBeVisible();
  });

  test('open data: CSV export', async ({ request }) => {
    const res = await request.get('/dados/catalogo.csv');
    expect(res.headers()['content-type']).toContain('text/csv');
    const text = await res.text();
    // header + one row per edition + trailing newline
    expect(text.split('\r\n')).toHaveLength(seed.counts.editions + 2);
  });
});
