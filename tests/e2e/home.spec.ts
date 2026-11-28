import { expect, test } from '@playwright/test';

test.describe('home: "Os mais vistos" shelf', () => {
  test('ranked list of 10, no autoplay, prev disabled at start', async ({ page }) => {
    // Fake clock: 3 s of page time pass instantly, so any timer-driven autoplay would fire.
    await page.clock.install();
    await page.goto('/');
    const shelf = page.getByRole('region', { name: 'Os mais vistos' });
    const list = shelf.getByRole('list', { name: 'Os 10 livros mais vistos esta semana' });
    await expect(list.getByRole('listitem')).toHaveCount(10);
    await expect(list).toHaveJSProperty('tagName', 'OL');
    await expect(shelf.getByRole('button', { name: 'Anteriores' })).toHaveAttribute('aria-disabled', 'true');
    // Never moves on its own.
    const before = await list.evaluate((el) => el.scrollLeft);
    await page.clock.runFor(3000);
    expect(await list.evaluate((el) => el.scrollLeft)).toBe(before);
  });

  test('period radios swap week/month lists', async ({ page }) => {
    await page.goto('/');
    const shelf = page.getByRole('region', { name: 'Os mais vistos' });
    await expect(shelf.getByRole('radio', { name: 'Esta semana' })).toBeChecked();
    await shelf.getByRole('radio', { name: 'Este mês' }).check();
    await expect(shelf.getByRole('radio', { name: 'Este mês' })).toBeChecked();
    await expect(shelf.getByRole('list', { name: 'Os 10 livros mais vistos este mês' })).toBeVisible();
  });

  test('next/prev scroll the track; at the end Next stays focusable but disabled', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/');
    const shelf = page.getByRole('region', { name: 'Os mais vistos' });
    const list = shelf.getByRole('list');
    const next = shelf.getByRole('button', { name: 'Seguintes' });
    const prev = shelf.getByRole('button', { name: 'Anteriores' });
    await next.click();
    await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await expect(prev).toHaveAttribute('aria-disabled', 'false');
    for (let i = 0; i < 10; i++) await next.click();
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(next).toBeFocused();
    await prev.click();
    await expect(next).toHaveAttribute('aria-disabled', 'false');
  });

  test('keyboard: tabbing to a card scrolls it into view', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/');
    const links = page.getByRole('region', { name: 'Os mais vistos' }).locator('ol a');
    await links.first().focus();
    for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
    await expect(links.nth(7)).toBeFocused();
    await expect(links.nth(7)).toBeInViewport();
  });

  test('works without JS as a scrollable list', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('#mais-vistos-lista > li')).toHaveCount(10);
    await ctx.close();
  });
});

test.describe('footer', () => {
  test('structure: labelled nav, headings, contacts, wordmark', async ({ page }) => {
    await page.goto('/');
    const footer = page.getByRole('contentinfo');
    const nav = footer.getByRole('navigation', { name: 'Rodapé' });
    await expect(nav.getByRole('heading', { level: 2, name: 'Menu' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Declaração de Acessibilidade' })).toBeVisible();
    await expect(footer.getByRole('link', { name: 'acessibilidade@example.org' })).toHaveAttribute(
      'href',
      'mailto:acessibilidade@example.org',
    );
    await expect(footer.getByText('Biblioteca Geral da Tuga', { exact: true })).toBeVisible();
  });

  test('focus ring stays visible on the green background', async ({ page }, testInfo) => {
    await page.goto('/');
    const link = page.getByRole('contentinfo').getByRole('link', { name: 'Catálogo' });
    await link.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    const outline = await link.evaluate((el) => getComputedStyle(el).outlineColor);
    expect(outline).toBe(testInfo.project.name === 'dark' ? 'rgb(138, 180, 248)' : 'rgb(250, 247, 240)');
  });
});
