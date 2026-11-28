import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { coverIsOfEdition } from '../../lib/cover-edition';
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
  year: number;
  language: string;
}
interface Work {
  id: string;
  originalLanguage: string;
}

// Works whose cover image was downloaded (the seed attaches it); the rest keep the typographic cover.
const covers: CoverEntry[] = (JSON.parse(readFileSync('data/covers.json', 'utf8')) as CoverEntry[]).filter((c) =>
  existsSync(`media/covers/${c.file}`),
);
const editions: Edition[] = JSON.parse(readFileSync('data/editions.json', 'utf8'));
const works: Work[] = JSON.parse(readFileSync('data/works.json', 'utf8'));
const firstEdition = (workId: string) => editions.find((e) => e.workId === workId)!;
const withCover = new Set(covers.map((c) => c.workId));
const sample = covers[0]!;
const sampleEdition = firstEdition(sample.workId);
const href = (e: Edition) => `/livro/${e.id}-${e.slug}`;

test.skip(covers.length === 0, 'No cover images downloaded (node scripts/covers/fetch-covers.mjs)');

test.describe('cover images', () => {
  test('cover files come from /media/capas: image type, immutable cache, no traversal', async ({ page, request }) => {
    await page.goto(href(sampleEdition));
    const src = await page.getByRole('img', { name: sample.alt }).getAttribute('src');
    const res = await request.get(src!);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/^image\/(jpeg|png|webp)$/);
    expect(res.headers()['cache-control']).toBe('public, max-age=31536000, s-maxage=31536000, immutable');
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
    expect(res.headers().location).toBeUndefined();
    expect((await request.get('/media/capas/..%2F..%2F.env')).status()).toBe(404);
    expect((await request.get('/media/capas/nao-existe.jpg')).status()).toBe(404);
    expect((await request.get('/media/capas/ficheiro.svg')).status()).toBe(404);
  });

  test('book page: image has the CMS alt text, real size, own origin and the credit', async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await page.goto(href(sampleEdition));
    const img = page.getByRole('img', { name: sample.alt });
    await expect(img).toBeVisible();
    // Loaded (not broken), served from our own origin, with explicit size and no inline style.
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    const src = await img.getAttribute('src');
    expect(src).toMatch(/^\/media\/capas\/[\w.%-]+$/);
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
    // Cards only show the image for the edition it depicts (lib/cover-edition.ts); other editions get the typographic cover.
    const match = covers
      .map((c) => {
        const work = works.find((w) => w.id === c.workId)!;
        const edition = editions.find((e) => e.workId === c.workId && coverIsOfEdition(c, e, work.originalLanguage));
        return edition ? { cover: c, edition } : null;
      })
      .find(Boolean);
    test.skip(!match, 'No edition matches the edition its cover depicts');
    const { edition } = match!;
    await page.goto(`/pesquisa?q=${encodeURIComponent(edition.title)}`);
    await waitForResults(page);
    const card = page.locator('li', { has: page.locator(`a[href="${href(edition)}"]`) }).first();
    const img = card.locator('img');
    await expect(img).toHaveAttribute('alt', '');
    await expect(img).toHaveAttribute('src', /^\/media\/capas\//);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect(await img.getAttribute('loading')).toBe('lazy');
    await expectNoAxeViolations(page, testInfo, `pesquisa-capa-${testInfo.project.name}`);
  });

  test('search results: other editions of a work with a cover show the typographic cover', async ({ page }) => {
    const work = works.find((w) => w.id === sample.workId)!;
    const other = editions.find((e) => e.workId === sample.workId && !coverIsOfEdition(sample, e, work.originalLanguage));
    test.skip(!other, 'Every edition matches the cover');
    await page.goto(`/pesquisa?q=${encodeURIComponent(other!.title)}`);
    await waitForResults(page);
    const card = page.locator('li', { has: page.locator(`a[href="${href(other!)}"]`) }).first();
    await expect(card).toBeVisible();
    await expect(card.locator('img[src*="/media/capas/"]')).toHaveCount(0);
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
