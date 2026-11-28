import { existsSync, readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

/** Runs axe on the current page, attaches the full report, and asserts zero violations. */
export async function expectNoAxeViolations(page: Page, testInfo: TestInfo, label: string, exclude: string[] = []) {
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  for (const sel of exclude) builder = builder.exclude(sel);
  const results = await builder.analyze();
  await testInfo.attach(`axe-${label}.json`, {
    body: JSON.stringify(
      { url: page.url(), passes: results.passes.length, incomplete: results.incomplete.map((r) => r.id), violations: results.violations },
      null,
      2,
    ),
    contentType: 'application/json',
  });
  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
  }));
  expect(summary, `axe violations on ${label}`).toEqual([]);
  return results;
}

export const resultsStatus = (page: Page) => page.locator('#resultados-contagem');

/** Waits until the client-side search has rendered results (or the empty state). */
export async function waitForResults(page: Page) {
  await expect(page.locator('#resultados-titulo')).toBeVisible();
  await expect(resultsStatus(page)).toHaveText(/resultado/, { timeout: 10_000 });
}

/** Collects console errors and uncaught exceptions for the page's lifetime. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

export async function resultCount(page: Page): Promise<number> {
  const text = (await resultsStatus(page).textContent()) ?? '';
  if (/Nenhum resultado/.test(text)) return 0;
  const m = /([\d\s.]+)\s+resultados?/.exec(text);
  return m ? Number(m[1]!.replace(/\D/g, '')) : NaN;
}

// ---- seed data (the DB is seeded from these files) ----
interface SeedItem {
  id: string;
  editionId: number;
  libraryId: string;
  access: string;
  rights: string;
}
interface SeedEdition {
  id: number;
  slug: string;
  title: string;
}
const items: SeedItem[] = JSON.parse(readFileSync('data/items.json', 'utf8'));
const editions: SeedEdition[] = JSON.parse(readFileSync('data/editions.json', 'utf8'));
const workOf = new Map(
  (JSON.parse(readFileSync('data/editions.json', 'utf8')) as (SeedEdition & { workId: string })[]).map((e) => [e.id, e.workId]),
);
/** Works whose complete free PDF was built (the seed attaches it). */
const freeWorks = new Set(
  (JSON.parse(readFileSync('data/free-texts.json', 'utf8')) as { workId: string }[])
    .map((f) => f.workId)
    .filter((w) => existsSync(`media/free-texts/${w}.pdf`)),
);
const persons: { id: string }[] = JSON.parse(readFileSync('data/persons.json', 'utf8'));
const libraryCount = (JSON.parse(readFileSync('data/libraries.json', 'utf8')) as unknown[]).length;
const edition = (id: number) => editions.find((e) => e.id === id)!;
const href = (e: SeedEdition) => `/livro/${e.id}-${e.slug}`;

export const seed = {
  /** Sizes of the seeded catalogue, so tests do not hard-code them. */
  counts: { libraries: libraryCount, editions: editions.length },
  /** A work whose complete free PDF was built (the seed attaches it): /descarregar/obra/[work] serves it. */
  freeTextWorkId: () => [...freeWorks][0]!,
  /** Work of the first edition with a downloadable PDF. */
  pdfRecordWork() {
    const i = items.find((x) => x.access === 'pdf' && freeWorks.has(workOf.get(x.editionId)!))!;
    return { workId: workOf.get(i.editionId)! };
  },
  /** Id of an author present in the seed. */
  firstAuthorId: () => persons[0]!.id,
  /** The first seeded edition, for tests that only need some existing record. */
  firstEdition: () => ({ id: editions[0]!.id, slug: editions[0]!.slug, href: href(editions[0]!) }),
  /** An edition with at least one downloadable PDF (a real complete text). */
  pdfRecord() {
    const i = items.find((x) => x.access === 'pdf' && freeWorks.has(workOf.get(x.editionId)!))!;
    return { item: i, href: href(edition(i.editionId)), title: edition(i.editionId).title };
  },
  /** An edition whose holdings are all in copyright (no download possible). */
  inCopyrightRecord() {
    const byEd = new Map<number, SeedItem[]>();
    for (const i of items) byEd.set(i.editionId, [...(byEd.get(i.editionId) ?? []), i]);
    const [id, list] = [...byEd.entries()].find(([, l]) => l.every((x) => x.rights === 'in_copyright'))!;
    return { item: list[0]!, href: href(edition(id)) };
  },
  /** An edition (by exact title) and its work id. */
  editionTitled(title: string) {
    const e = (editions as (SeedEdition & { workId: string })[]).find((x) => x.title === title)!;
    return { href: href(e), workId: e.workId };
  },
  itemOf(libraryId: string, pred: (i: SeedItem) => boolean = () => true) {
    return items.find((i) => i.libraryId === libraryId && pred(i))!;
  },
  itemNotOf(libraryId: string) {
    return items.find((i) => i.libraryId !== libraryId)!;
  },
};

/** Minimal MapLibre style so map tests never hit the real tile server. */
export async function mockMapTiles(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        version: 8,
        sources: {},
        layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#e8e4da' } }],
      }),
    }),
  );
}
