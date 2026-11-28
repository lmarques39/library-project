import { expect, test } from '@playwright/test';
import { resultCount, resultsStatus, trackErrors, waitForResults } from './helpers';

test.describe('/pesquisa', () => {
  test('labelled search, unique title, results heading', async ({ page }) => {
    await page.goto('/pesquisa');
    await waitForResults(page);
    const input = page.getByRole('combobox', { name: 'Título, autor, editor ou assunto' });
    await input.fill('Os Maias');
    await input.press('Enter');
    await expect(page).toHaveURL(/q=Os\+Maias/);
    await expect(page).toHaveTitle('Pesquisa: Os Maias – Biblioteca Geral da Tuga');
    await expect(page.getByRole('heading', { level: 2, name: 'Resultados para «Os Maias»' })).toBeVisible();
    await expect(page.locator('ol li h3 a').first()).toHaveText(/Os Maias/);
  });

  test('accent-insensitive: "Eca" = "Eça"', async ({ page }) => {
    await page.goto('/pesquisa?q=E%C3%A7a');
    await waitForResults(page);
    const withAccent = await resultCount(page);
    await page.goto('/pesquisa?q=Eca');
    await waitForResults(page);
    expect(withAccent).toBeGreaterThan(50);
    expect(await resultCount(page)).toBe(withAccent);
  });

  test('pre-1990 spelling: "acção" = "ação"', async ({ page }) => {
    await page.goto('/pesquisa?q=a%C3%A7%C3%A3o');
    await waitForResults(page);
    const modern = await resultCount(page);
    await page.goto('/pesquisa?q=ac%C3%A7%C3%A3o');
    await waitForResults(page);
    expect(modern).toBeGreaterThan(0);
    expect(await resultCount(page)).toBe(modern);
  });

  test('facet: live count, URL, chip, focus stays on the checkbox', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/pesquisa');
    await waitForResults(page);
    const before = await resultCount(page);

    const facet = page.getByRole('group', { name: 'Língua' });
    const english = facet.getByRole('checkbox', { name: /^Inglês/ });
    await english.check();
    await expect(english).toBeFocused();
    await expect(page).toHaveURL(/lingua=en/);
    await expect.poll(() => resultCount(page)).toBeLessThan(before);
    await expect(page.getByRole('list', { name: 'Filtros ativos' }).getByRole('button')).toHaveText(
      /Remover filtro: Língua: Inglês/,
    );
    // Every visible result title is marked up as English.
    const langs = await page.locator('ol li h3 a').evaluateAll((as) => as.map((a) => a.getAttribute('lang')));
    expect(new Set(langs)).toEqual(new Set(['en']));
    expect(errors).toEqual([]);
  });

  test('facets combine: OR within a group, AND across groups', async ({ page }) => {
    await page.goto('/pesquisa?lingua=en');
    await waitForResults(page);
    const en = await resultCount(page);
    await page.goto('/pesquisa?lingua=en&lingua=fr');
    await waitForResults(page);
    const enFr = await resultCount(page);
    expect(enFr).toBeGreaterThan(en);
    await page.goto('/pesquisa?lingua=en&lingua=fr&acesso=pdf');
    await waitForResults(page);
    expect(await resultCount(page)).toBeLessThan(enFr);
  });

  test('result count is a debounced polite status region', async ({ page }) => {
    await page.goto('/pesquisa?q=camilo');
    await waitForResults(page);
    const status = resultsStatus(page);
    await expect(status).toHaveAttribute('aria-atomic', 'true');
    await expect(status).toHaveText(/\d+ resultados para «camilo»/);
    await page.getByRole('group', { name: 'Acesso' }).getByRole('checkbox', { name: /^Disponível em PDF/ }).check();
    const immediately = await status.textContent();
    await page.getByRole('group', { name: 'Acesso' }).getByRole('checkbox', { name: /^Só consulta no local/ }).check();
    // The region has not churned on every click…
    expect(await status.textContent()).toBe(immediately);
    // …but settles on the final count.
    await expect(status).not.toHaveText(immediately!, { timeout: 2000 });
  });

  test('removing a chip moves focus to the next chip, then to the results heading', async ({ page }) => {
    await page.goto('/pesquisa?lingua=pt&acesso=pdf');
    await waitForResults(page);
    const chips = page.getByRole('list', { name: 'Filtros ativos' }).getByRole('button');
    await expect(chips).toHaveCount(2);
    await chips.first().focus();
    await page.keyboard.press('Enter');
    await expect(chips).toHaveCount(1);
    await expect(chips.first()).toBeFocused();
    await expect(chips.first()).toHaveText(/Acesso: Disponível em PDF/);
    await page.keyboard.press('Enter');
    await expect(page.locator('#resultados-titulo')).toBeFocused();
    await expect(page).toHaveURL(/\/pesquisa$/);
  });

  test('pagination: nav landmark, aria-current, real links, focus to results', async ({ page }) => {
    await page.goto('/pesquisa');
    await waitForResults(page);
    const nav = page.getByRole('navigation', { name: 'Paginação' });
    await expect(nav.getByRole('link', { name: 'Página 1' })).toHaveAttribute('aria-current', 'page');
    const next = nav.getByRole('link', { name: 'Seguinte página' });
    await expect(next).toHaveAttribute('href', '/pesquisa?pagina=2');
    const firstTitle = await page.locator('ol li h3 a').first().textContent();
    await next.click();
    await expect(page).toHaveURL(/pagina=2/);
    await expect(page.locator('#resultados-titulo')).toBeFocused();
    await expect(nav.getByRole('link', { name: 'Página 2' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('ol').first()).toHaveAttribute('start', '21');
    expect(await page.locator('ol li h3 a').first().textContent()).not.toBe(firstTitle);
    await expect(page).toHaveTitle(/\(página 2\)/);
    // Back button restores page 1.
    await page.goBack();
    await expect(nav.getByRole('link', { name: 'Página 1' })).toHaveAttribute('aria-current', 'page');
  });

  test('changing a filter resets to page 1', async ({ page }) => {
    await page.goto('/pesquisa?pagina=4');
    await waitForResults(page);
    await page.getByRole('group', { name: 'Assunto' }).getByRole('checkbox', { name: /^Poesia/ }).check();
    await expect(page).not.toHaveURL(/pagina=/);
  });

  test('sort select reorders by year', async ({ page }) => {
    await page.goto('/pesquisa?q=lus%C3%ADadas');
    await waitForResults(page);
    await page.getByLabel('Ordenar por').selectOption('antigos');
    await expect(page).toHaveURL(/ordem=antigos/);
    const years = await page.locator('ol li dl div:first-child dd').allTextContents();
    const nums = years.map(Number);
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
  });

  test('cards: one link each, stretched; covers hidden from AT', async ({ page }) => {
    await page.goto('/pesquisa');
    await waitForResults(page);
    const card = page.locator('ol li').first();
    await expect(card.locator('a, button, input, select')).toHaveCount(1);
    await expect(card.locator('[aria-hidden="true"]').first()).toBeAttached();
    // Clicking anywhere on the card follows the title link.
    const href = await card.locator('h3 a').getAttribute('href');
    const box = (await card.boundingBox())!;
    await page.mouse.click(box.x + box.width - 10, box.y + box.height - 10);
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  test('status is shown as icon + text, not colour alone', async ({ page }) => {
    await page.goto('/pesquisa?acesso=pdf');
    await waitForResults(page);
    const badge = page.locator('ol li').first().getByText('Disponível em PDF');
    await expect(badge).toBeVisible();
    await expect(badge.locator('svg[aria-hidden="true"]')).toHaveCount(1);
  });

  test('helpful empty state', async ({ page }) => {
    await page.goto('/pesquisa?q=xyzzy&lingua=pt');
    await waitForResults(page);
    await expect(resultsStatus(page)).toHaveText('Nenhum resultado para «xyzzy»');
    await expect(page.getByText('Não encontrámos livros para «xyzzy» com os filtros escolhidos.')).toBeVisible();
    await page.getByRole('button', { name: 'remova todos os filtros' }).click();
    await expect(page).toHaveURL(/\/pesquisa\?q=xyzzy$/);
    await expect(page.locator('#resultados-titulo')).toBeFocused();
  });

  test('no-JS fallback is a working GET form', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/pesquisa');
    const form = page.getByRole('search');
    await expect(form).toHaveAttribute('action', '/pesquisa');
    await expect(form).toHaveAttribute('method', 'get');
    // (Playwright text selectors skip <noscript>, so read the rendered text.)
    expect(await page.locator('main').innerText()).toContain('os resultados da pesquisa precisam de JavaScript');
    await expect(page.getByText('A carregar o catálogo…')).toBeHidden();
    await context.close();
  });
});

test.describe('/pesquisa on small screens', () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test('filters open in a modal dialog; Esc closes and focus returns', async ({ page }) => {
    await page.goto('/pesquisa');
    await waitForResults(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Filtrar resultados' })).toBeHidden();
    const opener = page.getByRole('button', { name: /^Filtros/ });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Filtrar resultados' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('checkbox', { name: /^Francês/ }).check();
    await expect(page).toHaveURL(/lingua=fr/);
    await expect(dialog.getByRole('button', { name: /^Ver \d+ resultados?$/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(opener).toHaveText(/Filtros \(1 ativo\)/);
  });

  test('focus is trapped inside the open dialog', async ({ page }) => {
    await page.goto('/pesquisa');
    await waitForResults(page);
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Filtrar resultados' });
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const inside = await dialog.evaluate((d) => d.contains(document.activeElement) || document.activeElement === document.body);
      expect(inside).toBe(true);
    }
  });
});

test.describe('reflow and text spacing', () => {
  test('320 CSS px (≈400% zoom): no horizontal scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/', '/pesquisa?q=camilo&lingua=pt&acesso=pdf', '/livro/1-os-lusiadas']) {
      await page.goto(path);
      if (path.startsWith('/pesquisa')) await waitForResults(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });

  test('WCAG 1.4.12 text spacing does not clip or overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/pesquisa?q=eca');
    await waitForResults(page);
    // A user style sheet (bookmarklet / extension). Constructed via CSSOM, so the
    // site's CSP (style-src 'self', no inline <style>) does not block it.
    await page.evaluate((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
        p { margin-block-end: 2em !important; }`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // No text box with clipped content.
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('main h3, main p, main button, main a, main label')]
        .filter((el) => getComputedStyle(el).overflow === 'hidden' && el.scrollHeight > el.clientHeight + 1)
        .map((el) => el.textContent),
    );
    expect(clipped).toEqual([]);
  });
});
