import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, trackErrors, waitForResults } from './helpers';

interface CoverEntry {
  workId: string;
  file: string;
  sourceUrl: string;
  license: string;
  credit: string;
  alt: string;
}
interface Edition {
  id: number;
  workId: string;
  slug: string;
  title: string;
}

// Works whose cover image was downloaded (the seed attaches it); the rest keep the typographic cover.
const covers: CoverEntry[] = (JSON.parse(readFileSync('data/covers.json', 'utf8')) as CoverEntry[]).filter((c) =>
  existsSync(`media/covers/${c.file}`),
);
const editions: Edition[] = JSON.parse(readFileSync('data/editions.json', 'utf8'));
const firstEdition = (workId: string) => editions.find((e) => e.workId === workId)!;
const withCover = new Set(covers.map((c) => c.workId));
const sample = covers[0]!;
const sampleEdition = firstEdition(sample.workId);
const href = (e: Edition) => `/livro/${e.id}-${e.slug}`;

test.skip(covers.length === 0, 'No cover images downloaded (node scripts/covers/fetch-covers.mjs)');

test.describe('cover images', () => {
  test('book page: image has the CMS alt text, real size, own origin and the credit', async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await page.goto(href(sampleEdition));
    const img = page.getByRole('img', { name: sample.alt });
    await expect(img).toBeVisible();
    // Loaded (not broken), served from our own origin, with explicit size and no inline style.
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    const src = await img.getAttribute('src');
    expect(src).toMatch(/^\/api\/covers\/file\/[\w.%-]+$/);
    expect(Number(await img.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(await img.getAttribute('height'))).toBeGreaterThan(0);
    expect(await img.getAttribute('style')).toBeNull();
    expect(await img.getAttribute('loading')).toBe('eager'); // the page's main image
    // Credit and licence, with a link to where the image comes from.
    const caption = page.locator('figure', { has: img }).locator('figcaption');
    await expect(caption).toContainText(`Capa: ${sample.credit}`);
    await expect(caption).toContainText(sample.license);
    await expect(caption.locator(`a[href="${sample.sourceUrl}"]`)).toHaveCount(1);
    expect(errors, 'console errors').toEqual([]);
    await expectNoAxeViolations(page, testInfo, `livro-capa-${testInfo.project.name}`);
  });

  test('the image file is public, an image, and not served as anything else', async ({ request, page }) => {
    await page.goto(href(sampleEdition));
    const src = (await page.getByRole('img', { name: sample.alt }).getAttribute('src'))!;
    const res = await request.get(src);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/^image\/(jpeg|png|webp)/);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
  });

  test('search results: the cover is decorative (alt="") next to the title text', async ({ page }, testInfo) => {
    await page.goto(`/pesquisa?q=${encodeURIComponent(sampleEdition.title)}`);
    await waitForResults(page);
    const card = page.locator('li', { has: page.getByRole('link', { name: sampleEdition.title, exact: true }) }).first();
    const img = card.locator('img');
    await expect(img).toHaveAttribute('alt', '');
    await expect(img).toHaveAttribute('src', /^\/api\/covers\/file\//);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect(await img.getAttribute('loading')).toBe('lazy');
    await expectNoAxeViolations(page, testInfo, `pesquisa-capa-${testInfo.project.name}`);
  });

  test('home and author pages show covers without hotlinking or inline styles', async ({ page }) => {
    for (const path of ['/', '/autores', '/pesquisa']) {
      await page.goto(path);
      const imgs = await page.locator('img').evaluateAll((els) =>
        (els as HTMLImageElement[]).map((e) => ({ src: e.getAttribute('src') ?? '', style: e.getAttribute('style') })),
      );
      for (const i of imgs) {
        expect(i.src.startsWith('/'), `${path}: ${i.src} is not on our origin`).toBe(true);
        expect(i.style).toBeNull();
      }
    }
  });

  test('a work without a cover keeps the typographic cover (no image, no credit)', async ({ page }) => {
    const bare = editions.find((e) => !withCover.has(e.workId))!;
    await page.goto(href(bare));
    await expect(page.locator('figure')).toHaveCount(0);
    await expect(page.getByText('Capa:')).toHaveCount(0);
  });
});
