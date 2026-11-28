import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, mockMapTiles, seed, trackErrors, waitForResults } from './helpers';

// Every template × both themes (the project sets prefers-color-scheme).
const PAGES: { name: string; path: string; search?: boolean; status?: number }[] = [
  { name: 'inicio', path: '/' },
  { name: 'pesquisa', path: '/pesquisa', search: true },
  { name: 'pesquisa-consulta', path: '/pesquisa?q=e%C3%A7a', search: true },
  { name: 'pesquisa-filtros', path: '/pesquisa?q=lus%C3%ADadas&lingua=pt&acesso=pdf&distrito=11', search: true },
  { name: 'pesquisa-campos', path: '/pesquisa?titulo=lusiadas&autor=camoes&de=1900&ate=1990', search: true },
  { name: 'pesquisa-pagina-3', path: '/pesquisa?pagina=3', search: true },
  { name: 'pesquisa-sem-resultados', path: '/pesquisa?q=xyzzy&lingua=la', search: true },
  { name: 'pesquisa-avancada', path: '/pesquisa/avancada' },
  { name: 'livro-pdf', path: seed.pdfRecord().href },
  { name: 'livro-direitos', path: seed.inCopyrightRecord().href },
  { name: 'livro-traducao-comprar', path: seed.editionTitled('The Maias').href },
  { name: 'autores', path: '/autores' },
  { name: 'autor', path: '/autor/eca-de-queiros' },
  { name: 'bibliotecas', path: '/bibliotecas' },
  { name: 'biblioteca', path: '/bibliotecas/lisboa' },
  { name: 'temas', path: '/temas' },
  { name: 'tema', path: '/temas/geracao-de-70' },
  { name: 'sobre', path: '/sobre' },
  { name: 'ajuda', path: '/ajuda' },
  { name: 'acessibilidade', path: '/acessibilidade' },
  { name: 'dados-abertos', path: '/dados-abertos' },
  { name: '404', path: '/pagina-que-nao-existe', status: 404 },
];

async function themed(page: Page, scheme: string) {
  await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
}

test.describe('axe: WCAG 2.1 A/AA + best practices', () => {
  for (const p of PAGES) {
    test(p.name, async ({ page }, testInfo) => {
      const errors = trackErrors(page);
      const response = await page.goto(p.path);
      expect(response?.status()).toBe(p.status ?? 200);
      if (p.search) await waitForResults(page);
      await themed(page, testInfo.project.name);
      await expectNoAxeViolations(page, testInfo, `${p.name}-${testInfo.project.name}`);
      // Chromium logs the 404 document itself as a failed resource.
      const unexpected = p.status === 404 ? errors.filter((e) => !/status of 404/.test(e)) : errors;
      expect(unexpected, 'console errors').toEqual([]);
    });
  }

  test('livro: references expanded', async ({ page }, testInfo) => {
    await page.goto(seed.pdfRecord().href);
    await page.getByText('Ver referências bibliográficas').click();
    await expect(page.getByLabel('Referência NP 405')).toBeVisible();
    await expectNoAxeViolations(page, testInfo, `livro-citar-${testInfo.project.name}`);
  });

  test('combobox open with an active option', async ({ page }, testInfo) => {
    await page.goto('/');
    const box = page.getByRole('combobox', { name: 'Título, autor ou assunto' });
    await box.fill('mai');
    await expect(page.getByRole('listbox', { name: 'Sugestões' })).toBeVisible();
    await box.press('ArrowDown');
    await expectNoAxeViolations(page, testInfo, `combobox-${testInfo.project.name}`);
  });

  test('advanced search with errors', async ({ page }, testInfo) => {
    await page.goto('/pesquisa/avancada');
    await page.getByLabel('Desde o ano').fill('19');
    await page.getByRole('button', { name: 'Pesquisar' }).click();
    await expect(page.getByRole('alert', { name: /problema/ })).toBeVisible();
    await expectNoAxeViolations(page, testInfo, `avancada-erros-${testInfo.project.name}`);
  });

  test('libraries with the map open', async ({ page }, testInfo) => {
    await mockMapTiles(page);
    await page.goto('/bibliotecas');
    await page.getByRole('button', { name: 'Mostrar o mapa' }).click();
    await expect(page.getByRole('link', { name: 'Saltar o mapa' })).toBeVisible();
    await expect(page.locator('.maplibregl-ctrl-zoom-in')).toBeVisible();
    // MapLibre's own control markup is third-party; our markers and wrapper are checked.
    await expectNoAxeViolations(page, testInfo, `mapa-${testInfo.project.name}`, ['.maplibregl-ctrl-attrib']);
  });

  test('pesquisa: mobile 320px with the filters dialog open', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/pesquisa?q=camilo&lingua=pt');
    await waitForResults(page);
    await expectNoAxeViolations(page, testInfo, `mobile-${testInfo.project.name}`);
    await page.getByRole('button', { name: /^Filtros/ }).click();
    await expect(page.getByRole('dialog', { name: 'Filtrar resultados' })).toBeVisible();
    await expectNoAxeViolations(page, testInfo, `mobile-dialog-${testInfo.project.name}`);
  });

  test('home: shelf on "Este mês", scrolled', async ({ page }, testInfo) => {
    await page.goto('/');
    const shelf = page.getByRole('region', { name: 'Os mais vistos' });
    await shelf.getByRole('radio', { name: 'Este mês' }).check();
    await shelf.getByRole('button', { name: 'Seguintes' }).click();
    await expectNoAxeViolations(page, testInfo, `home-shelf-${testInfo.project.name}`);
  });

  test('home at 320px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await expectNoAxeViolations(page, testInfo, `home-mobile-${testInfo.project.name}`);
  });

  test('theme toggled manually (opposite of system) stays clean', async ({ page }, testInfo) => {
    await page.goto('/pesquisa?q=pessoa');
    await waitForResults(page);
    await page.getByRole('button', { name: 'Modo escuro' }).click();
    const other = testInfo.project.name === 'dark' ? 'light' : 'dark';
    await themed(page, other);
    await expectNoAxeViolations(page, testInfo, `toggled-${other}`);
  });
});
