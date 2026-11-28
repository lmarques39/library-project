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

  test('landmarks, language, single h1 and fictitious-data notice in the footer', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    // No banner: the notice lives in the footer (and on /sobre).
    await expect(page.getByRole('contentinfo').getByText(/Demonstração com dados fictícios/)).toBeVisible();
    await expect(page.getByText('Demonstração – dados fictícios.')).toHaveCount(0);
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

test.describe('mobile menu (disclosure below 64em)', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('Menu button toggles aria-expanded and shows the links right after it', async ({ page }) => {
    await page.goto('/pesquisa');
    const menu = page.getByRole('button', { name: 'Menu' });
    const nav = page.getByRole('navigation', { name: 'Principal' });
    await expect(menu).toBeVisible(); // visible text label, not icon-only
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toHaveAttribute('aria-controls', 'menu-principal');
    await expect(nav).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Catálogo' })).toHaveAttribute('aria-current', 'page');
    // Keyboard order: Menu, then the first link.
    await menu.focus();
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', { name: 'Catálogo' })).toBeFocused();
    const box = await menu.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Escape closes the menu and returns focus to the button', async ({ page }) => {
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeHidden();
  });

  test('choosing a link navigates and collapses the menu', async ({ page }) => {
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.click();
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Temas' }).click();
    await expect(page).toHaveURL(/\/temas$/);
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  test('no horizontal overflow and the book title comes before the cover', async ({ page }) => {
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.goto('/pesquisa?q=lus%C3%ADadas');
    await page.locator('ol li h3 a').first().click();
    const h1 = page.locator('main h1, article h1').first();
    await expect(h1).toBeVisible();
    const order = await page.evaluate(() => {
      const heading = document.querySelector('article h1')!;
      const fig = document.querySelector('article figure, article [class*="fallbackCover"]');
      return fig ? Boolean(heading.compareDocumentPosition(fig) & Node.DOCUMENT_POSITION_FOLLOWING) : true;
    });
    expect(order).toBe(true);
  });
});

test.describe('mobile menu without JavaScript', () => {
  test.use({ viewport: { width: 375, height: 667 }, javaScriptEnabled: false });
  test('the links are visible and there is no dead Menu button', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Catálogo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
  });
});

test.describe('desktop navigation', () => {
  test('links are visible and there is no Menu button at 1280px', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Bibliotecas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
  });
});
