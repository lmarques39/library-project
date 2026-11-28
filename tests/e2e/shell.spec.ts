import { expect, test } from '@playwright/test';

test.describe('page shell', () => {
  test('skip link is the first focusable element and moves focus to <main>', async ({ page }) => {
    await page.goto('/pesquisa');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar para o conteúdo' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('landmarks, language, single h1 and demo banner', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByText('Demonstração – dados fictícios.')).toBeVisible();
    await expect(page.getByRole('search', { name: 'Pesquisa principal' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Declaração de Acessibilidade' })).toBeVisible();
  });

  test('zoom is not blocked', async ({ page }) => {
    await page.goto('/');
    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewport).not.toMatch(/maximum-scale|user-scalable\s*=\s*no/);
  });

  test('current section is marked with aria-current', async ({ page }) => {
    await page.goto('/pesquisa');
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Catálogo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('client-side navigation moves focus to the new h1 and updates the title', async ({ page }) => {
    await page.goto('/pesquisa');
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Temas' }).click();
    await expect(page).toHaveURL(/\/temas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Temas' })).toBeFocused();
    await expect(page).toHaveTitle('Temas – Biblioteca Geral da Tuga');
  });

  test('theme toggle: real button, aria-pressed, persisted across reloads', async ({ page }, testInfo) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Modo escuro' });
    const startsDark = testInfo.project.name === 'dark';
    await expect(toggle).toHaveAttribute('aria-pressed', String(startsDark));
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', String(!startsDark));
    await expect(page.locator('html')).toHaveAttribute('data-theme', startsDark ? 'light' : 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', startsDark ? 'light' : 'dark');
    await expect(toggle).toHaveAttribute('aria-pressed', String(!startsDark));
  });

  test('theme is applied before any bundle runs (no flash)', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('bgt-theme', 'dark');
      } catch {}
    });
    // Block all JS bundles: only the inline <head> script can set the theme.
    await page.route('**/_next/static/**/*.js', (route) => route.abort());
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe('rgb(20, 24, 26)');
  });

  test('storage failures do not break the theme script', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('blocked');
        },
      });
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/);
    await page.getByRole('button', { name: 'Modo escuro' }).click(); // must not throw
  });

  test('fonts are self-hosted (no third-party requests)', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost')) external.push(r.url());
    });
    await page.goto('/pesquisa?q=pessoa');
    await page.waitForLoadState('networkidle');
    expect(external).toEqual([]);
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`);
    });
    expect(loaded.join()).toContain('Atkinson Hyperlegible Next');
    expect(loaded.join()).toContain('Source Serif 4');
  });
});
