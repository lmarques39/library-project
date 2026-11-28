// Single access point for catalogue data (PLAN.md §6). Reads the CMS through
// Payload's Local API (no HTTP) and maps it to the domain types in
// lib/schemas.ts. Server-only: never import from a client component.
import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getPayload, type CollectionSlug } from 'payload';
import config from '@payload-config';
import type * as P from '@/payload-types';
import type {
  Access,
  District,
  Edition,
  Item,
  LanguageCode,
  Library,
  Municipality,
  Person,
  PopularityPeriod,
  Rights,
  SearchDoc,
  SearchIndex,
  Subject,
  Theme,
  Work,
} from './schemas';
import { ACCESS_LABELS, ACCESS_RANK, LANGUAGE_LABELS, PERIODS, periodOf } from './labels';
import { BLOB_PREFIX, blobBaseUrl } from './blob';
import { catalogueTag } from './cache-tags';
import { surnameKey } from './format';
import { safeHttpsUrl } from './safe-url';
import { coverIsOfEdition } from './cover-edition';

// ---------------------------------------------------------------- loading

type Ref = string | number | { id: string | number } | null | undefined;
const rawId = (ref: Ref) => (typeof ref === 'object' && ref !== null ? ref.id : ref);
/** Relationship value (id or populated doc) → text id. */
const sid = (ref: Ref): string => String(rawId(ref));
/** Relationship value (id or populated doc) → numeric id. */
const nid = (ref: Ref): number => Number(rawId(ref));

export const FREE_SOURCES = {
  gutenberg: 'Project Gutenberg',
  wikisource: 'Wikisource',
  bnd: 'Biblioteca Nacional Digital',
  other: 'outra fonte',
} as const;

export interface FreeText {
  source: keyof typeof FREE_SOURCES;
  sourceUrl: string | null;
  license: string | null;
  file: { id: number; filename: string; filesize: number } | null;
}

export interface BuyLink {
  title: string;
  publisher: string;
  language: LanguageCode;
  url: string;
}

/** A cover image with the licence information the site must show next to it. */
export interface CoverImage {
  alt: string;
  credit: string;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string;
  /** Full-size image (own origin, served by the CMS). */
  src: string;
  width: number;
  height: number;
  /** Small copies for lists (200 and 400 px wide). */
  thumbSrc: string;
  cardSrc: string;
}

/**
 * Public URL of a cover file. With Vercel Blob (BLOB_READ_WRITE_TOKEN) the browser loads it
 * straight from the public Blob store (no function invocation per image; the host is in the
 * CSP img-src, lib/security-headers.ts). Locally the files are served by Payload.
 * Works for the original and for the `sizes` filenames alike.
 */
const coverUrl = (filename: string) => {
  const blob = blobBaseUrl();
  return blob
    ? `${blob}/${BLOB_PREFIX.covers}/${encodeURIComponent(filename)}`
    : `/api/covers/file/${encodeURIComponent(filename)}`;
};

/** A work as the site uses it: metadata plus where to read or buy it. */
export interface CatalogueWork extends Work {
  cover: CoverImage | null;
  freeText: FreeText | null;
  buyLinks: BuyLink[];
}

interface Snapshot {
  districts: District[];
  municipalities: Municipality[];
  libraries: Library[];
  persons: Person[];
  subjects: Subject[];
  works: CatalogueWork[];
  editions: Edition[];
  items: Item[];
  themes: Theme[];
  popularity: Record<PopularityPeriod, { editionId: number; views: number }[]>;
}

// Every collection is read once and kept in Next's data cache under its own tag
// (cms/revalidate.ts expires the tag of the collection that was edited). Pages
// and the /dados routes built from these reads inherit the tags, so they are
// regenerated on the next visit after an edit. The one-hour lifetime is only a
// safety net for changes made without going through the CMS hooks (e.g. a seed
// run straight against the production database).
const SAFETY_NET_SECONDS = 3600;
const listCached = <S extends CollectionSlug>(collection: S) =>
  unstable_cache(
    async () => {
      const payload = await getPayload({ config });
      return (await payload.find({ collection, pagination: false, depth: 0, overrideAccess: true, sort: 'id' })).docs;
    },
    ['catalogue', collection],
    { tags: [catalogueTag(collection)], revalidate: SAFETY_NET_SECONDS },
  );
const cachedDocs = {
  districts: listCached('districts'),
  municipalities: listCached('municipalities'),
  libraries: listCached('libraries'),
  persons: listCached('persons'),
  subjects: listCached('subjects'),
  works: listCached('works'),
  editions: listCached('editions'),
  items: listCached('items'),
  files: listCached('files'),
  covers: listCached('covers'),
  themes: listCached('themes'),
};
const cachedMostViewed = unstable_cache(
  async () => (await getPayload({ config })).findGlobal({ slug: 'most-viewed', depth: 0, overrideAccess: true }),
  ['catalogue', 'most-viewed'],
  { tags: [catalogueTag('most-viewed')], revalidate: SAFETY_NET_SECONDS },
);

// Row → domain type. Shared with the single-record download lookups below.
// URLs typed in the CMS are re-checked (https only) before they can reach an href.
type FileDoc = Pick<P.File, 'id' | 'filename' | 'filesize'>;
const fileRef = (f: FileDoc | undefined) =>
  f?.filename ? { id: f.id, filename: f.filename, filesize: f.filesize ?? 0 } : null;

const toLibrary = (x: P.Library): Library => ({
  id: x.id,
  name: x.name,
  municipalityId: sid(x.municipalityId),
  address: x.address,
  lat: x.lat,
  lon: x.lon,
  hours: x.hours,
  phone: x.phone ?? null,
  email: x.email ?? null,
  website: safeHttpsUrl(x.website),
});

const toEdition = (x: P.Edition): Edition => ({
  id: x.id,
  workId: sid(x.workId),
  title: x.title,
  subtitle: x.subtitle ?? null,
  slug: x.slug,
  publisher: x.publisher,
  place: x.place,
  year: x.year,
  isbn: x.isbn ?? null,
  language: x.language as LanguageCode,
  pages: x.pages,
});

const toItem = (x: P.Item, file: FileDoc | undefined): Item => ({
  id: x.id,
  editionId: nid(x.editionId),
  libraryId: sid(x.libraryId),
  access: x.access as Access,
  rights: x.rights as Rights,
  checkedAt: x.checkedAt.slice(0, 10),
  file: fileRef(file),
});

function toFreeText(ft: P.Work['freeText'], file: FileDoc | undefined): FreeText | null {
  const sourceUrl = safeHttpsUrl(ft?.sourceUrl);
  return ft?.source && (sourceUrl || file)
    ? { source: ft.source, sourceUrl, license: ft.license ?? null, file: fileRef(file) }
    : null;
}

async function fetchSnapshot(): Promise<Snapshot> {
  const [d, m, l, p, s, w, e, i, f, cv, t, mv] = await Promise.all([
    cachedDocs.districts(),
    cachedDocs.municipalities(),
    cachedDocs.libraries(),
    cachedDocs.persons(),
    cachedDocs.subjects(),
    cachedDocs.works(),
    cachedDocs.editions(),
    cachedDocs.items(),
    cachedDocs.files(),
    cachedDocs.covers(),
    cachedDocs.themes(),
    cachedMostViewed(),
  ]);
  const files = new Map((f as P.File[]).map((x) => [x.id, x]));
  const covers = new Map((cv as P.Cover[]).map((x) => [x.id, x]));

  return {
    districts: (d as P.District[]).map((x) => ({ code: x.id, name: x.name })),
    municipalities: (m as P.Municipality[]).map((x) => ({
      code: x.id,
      name: x.name,
      slug: x.slug,
      districtId: sid(x.districtId),
    })),
    libraries: (l as P.Library[]).map(toLibrary),
    persons: (p as P.Person[]).map((x) => ({
      id: x.id,
      name: x.name,
      slug: x.slug ?? x.id, // optional, unused in the CMS (author pages use the id)
      birthYear: x.birthYear ?? null,
      deathYear: x.deathYear ?? null,
      bio: x.bio,
      role: x.role,
    })),
    subjects: (s as P.Subject[]).map((x) => ({ id: x.id, label: x.label, scheme: 'CDU', code: x.code })),
    works: (w as P.Work[]).map((x) => {
      const ft = x.freeText;
      const ftFile = ft?.file ? files.get(nid(ft.file)) : undefined;
      const cv = x.cover ? covers.get(nid(x.cover)) : undefined;
      return {
        id: x.id,
        title: x.title,
        originalLanguage: x.originalLanguage as LanguageCode,
        firstPublished: x.firstPublished,
        subjects: (x.subjects ?? []).map(sid),
        authorIds: (x.authorIds ?? []).map(sid),
        cover:
          cv?.filename && cv.width && cv.height
            ? {
                alt: cv.alt,
                credit: cv.credit,
                license: cv.license,
                licenseUrl: safeHttpsUrl(cv.licenseUrl),
                sourceUrl: safeHttpsUrl(cv.sourceUrl) ?? '',
                src: coverUrl(cv.filename),
                width: cv.width,
                height: cv.height,
                thumbSrc: coverUrl(cv.sizes?.thumbnail?.filename ?? cv.filename),
                cardSrc: coverUrl(cv.sizes?.card?.filename ?? cv.filename),
              }
            : null,
        freeText: toFreeText(ft, ftFile),
        buyLinks: (x.buyLinks ?? []).flatMap((b) => {
          const url = safeHttpsUrl(b.url);
          return url ? [{ title: b.title, publisher: b.publisher, language: b.language as LanguageCode, url }] : [];
        }),
      };
    }),
    editions: (e as P.Edition[]).map(toEdition),
    items: (i as P.Item[]).map((x) => toItem(x, x.file ? files.get(nid(x.file)) : undefined)),
    themes: (t as P.Theme[])
      .map((x) => ({
        id: x.id,
        title: x.title,
        description: x.description,
        workIds: (x.workIds ?? []).map(sid),
        order: x.order ?? 0,
      }))
      .sort((a, b) => a.order - b.order),
    popularity: {
      semana: ((mv as P.MostViewed).semana ?? []).map((r) => ({ editionId: nid(r.editionId), views: r.views })),
      mes: ((mv as P.MostViewed).mes ?? []).map((r) => ({ editionId: nid(r.editionId), views: r.views })),
    },
  };
}

function index(s: Snapshot) {
  const byId = <T, K>(list: T[], key: (t: T) => K) => new Map(list.map((t) => [key(t), t]));
  const itemsByEdition = new Map<number, Item[]>();
  for (const i of s.items) {
    const list = itemsByEdition.get(i.editionId) ?? [];
    list.push(i);
    itemsByEdition.set(i.editionId, list);
  }
  const editionsByWork = new Map<string, Edition[]>();
  for (const e of s.editions) {
    const list = editionsByWork.get(e.workId) ?? [];
    list.push(e);
    editionsByWork.set(e.workId, list);
  }
  return {
    ...s,
    district: byId(s.districts, (d) => d.code),
    municipality: byId(s.municipalities, (m) => m.code),
    municipalityBySlug: byId(s.municipalities, (m) => m.slug),
    library: byId(s.libraries, (l) => l.id),
    person: byId(s.persons, (p) => p.id),
    subject: byId(s.subjects, (x) => x.id),
    work: byId(s.works, (w) => w.id),
    edition: byId(s.editions, (e) => e.id),
    item: byId(s.items, (i) => i.id),
    theme: byId(s.themes, (t) => t.id),
    itemsByEdition,
    editionsByWork,
  };
}
type Catalogue = ReturnType<typeof index>;

// During `next build` thousands of pages render in the same process, and no
// edits can happen meanwhile: load once. At runtime, load once per request
// (React cache); content edits revalidate the pages (cms/revalidate.ts).
let buildMemo: Promise<Catalogue> | null = null;
const load = () => fetchSnapshot().then(index);
const catalogue = cache((): Promise<Catalogue> => {
  if (process.env.NEXT_PHASE === 'phase-production-build') return (buildMemo ??= load());
  return load();
});

// ---------------------------------------------------------------- helpers

export interface Holding {
  item: Item;
  library: Library;
  municipality: Municipality;
  district: District;
  downloadable: boolean;
}

export interface CatalogueRecord {
  edition: Edition;
  work: CatalogueWork;
  authors: Person[];
  subjects: Subject[];
  holdings: Holding[];
}

/** The PDF can be downloaded only when all three hold. */
export function isDownloadable(item: Pick<Item, 'access' | 'rights' | 'file'>): boolean {
  return item.access === 'pdf' && item.rights === 'public_domain' && item.file !== null;
}

/** Access as the public sees it: "pdf" without a usable file is on-site only. */
export function effectiveAccess(item: Item): Access {
  if (isDownloadable(item)) return 'pdf';
  return item.access === 'pdf' ? 'local' : item.access;
}

export function recordHref(e: Pick<Edition, 'id' | 'slug'>): string {
  return `/livro/${e.id}-${e.slug}`;
}
export function personHref(p: Pick<Person, 'id' | 'slug'>): string {
  return `/autor/${p.id}`;
}
export function libraryHref(m: Pick<Municipality, 'slug'>): string {
  return `/bibliotecas/${m.slug}`;
}

/** Parses the `[ref]` segment of /livro/[id]-[slug]. */
export function parseRecordRef(ref: string): number | null {
  const m = /^(\d+)(?:-|$)/.exec(ref);
  return m ? Number(m[1]) : null;
}

function holdingsFor(c: Catalogue, editionId: number): Holding[] {
  return (c.itemsByEdition.get(editionId) ?? [])
    .map((item) => {
      const library = c.library.get(item.libraryId)!;
      const municipality = c.municipality.get(library.municipalityId)!;
      const district = c.district.get(municipality.districtId)!;
      return { item, library, municipality, district, downloadable: isDownloadable(item) };
    })
    .sort(
      (a, b) =>
        ACCESS_RANK[effectiveAccess(a.item)] - ACCESS_RANK[effectiveAccess(b.item)] ||
        a.library.name.localeCompare(b.library.name, 'pt'),
    );
}

function record(c: Catalogue, id: number): CatalogueRecord | undefined {
  const edition = c.edition.get(id);
  if (!edition) return undefined;
  const work = c.work.get(edition.workId);
  if (!work) return undefined;
  return {
    edition,
    work,
    authors: work.authorIds.map((a) => c.person.get(a)).filter((p): p is Person => Boolean(p)),
    subjects: work.subjects.map((s) => c.subject.get(s)).filter((x): x is Subject => Boolean(x)),
    holdings: holdingsFor(c, id),
  };
}

function bestAccess(holdings: Holding[]): Access {
  return holdings.map((h) => effectiveAccess(h.item)).sort((a, b) => ACCESS_RANK[a] - ACCESS_RANK[b])[0] ?? 'unavailable';
}

// ---------------------------------------------------------------- records

export async function getRecord(id: number) {
  return record(await catalogue(), id);
}

export async function listRecordRefs(): Promise<string[]> {
  const c = await catalogue();
  return c.editions.map((e) => recordHref(e).split('/').at(-1)!);
}

export interface Card {
  id: number;
  href: string;
  title: string;
  lang: LanguageCode;
  authors: string;
  year: number;
  /**
   * The year as shown, one rule everywhere: a card for an edition says
   * "Edição de 1836"; a card for a work says "Obra de 1572" (first publication).
   */
  yearLabel: string;
  best: Access;
  /** Card-size cover image, only when the image shows this very edition. */
  cover: string | null;
}

function card(c: Catalogue, e: Edition): Card {
  const r = record(c, e.id)!;
  return {
    id: e.id,
    href: recordHref(e),
    title: e.title,
    lang: e.language,
    authors: r.authors.map((a) => a.name).join(', '),
    year: e.year,
    yearLabel: `Edição de ${e.year}`,
    best: bestAccess(r.holdings),
    // Covers are per work and usually show the first edition: elsewhere the typographic cover is honest.
    cover: r.work.cover && coverIsOfEdition(r.work.cover, e, r.work.originalLanguage) ? r.work.cover.cardSrc : null,
  };
}

/** Card for a work (themes, "more by"): the year is the work's first publication, not an edition's. */
function workCard(c: Catalogue, e: Edition): Card {
  return { ...card(c, e), yearLabel: `Obra de ${c.work.get(e.workId)!.firstPublished}` };
}

/** "12 edições (1836–2020)": the span of editions the catalogue holds for a work. */
export function editionSpan(editions: Pick<Edition, 'year'>[]): string {
  const n = editions.length;
  const years = editions.map((e) => e.year);
  const from = Math.min(...years);
  const to = Math.max(...years);
  return `${n} ${n === 1 ? 'edição' : 'edições'}${n > 1 && from !== to ? ` (${from}–${to})` : ''}`;
}

/** Other works by the same author(s): one edition per work, preferring a downloadable one. */
export async function moreByAuthors(rec: CatalogueRecord, limit = 6): Promise<Card[]> {
  const c = await catalogue();
  const authorIds = new Set(rec.work.authorIds);
  const works = c.works.filter((w) => w.id !== rec.work.id && w.authorIds.some((a) => authorIds.has(a)));
  return works.slice(0, limit).flatMap((w) => {
    const eds = c.editionsByWork.get(w.id) ?? [];
    const pick = eds.find((e) => bestAccess(holdingsFor(c, e.id)) === 'pdf') ?? eds[0];
    return pick ? [workCard(c, pick)] : [];
  });
}

export interface ShelfItem extends Card {
  views: number;
}

/** "Os mais vistos" shelf for a period, ranked. */
export async function getMostViewed(period: PopularityPeriod): Promise<ShelfItem[]> {
  const c = await catalogue();
  return c.popularity[period].flatMap(({ editionId, views }) => {
    const e = c.edition.get(editionId);
    return e ? [{ ...card(c, e), views }] : [];
  });
}

/** Recently added downloadable PDFs (by holding check date). */
export async function getRecent(limit = 8): Promise<(Card & { addedAt: string; library: string })[]> {
  const c = await catalogue();
  const seen = new Set<number>();
  return [...c.items]
    .filter(isDownloadable)
    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt) || b.id.localeCompare(a.id))
    .filter((i) => (seen.has(i.editionId) ? false : (seen.add(i.editionId), true)))
    .slice(0, limit)
    .map((i) => ({ ...card(c, c.edition.get(i.editionId)!), addedAt: i.checkedAt, library: c.library.get(i.libraryId)!.name }));
}

// ---------------------------------------------------------------- downloads

export interface Download {
  item: Item;
  edition: Edition;
  library: Library;
  filename: string;
}

/**
 * Returns what to stream for /descarregar/[item], or null if not allowed.
 * Always reads fresh (a librarian may have just withdrawn the file) and fetches
 * only what it needs: the holding with its edition, library and file (depth 1),
 * not the whole catalogue. The rights check is the same `isDownloadable`.
 */
export async function getDownload(itemId: string): Promise<Download | null> {
  const payload = await getPayload({ config });
  const doc = await payload.findByID({ collection: 'items', id: itemId, depth: 1, overrideAccess: true, disableErrors: true });
  if (!doc) return null;
  // Unpopulated relationships (deleted target) come back as bare ids: not downloadable.
  const { file, editionId, libraryId } = doc;
  if (typeof file !== 'object' || file === null) return null;
  if (typeof editionId !== 'object' || typeof libraryId !== 'object') return null;
  const item = toItem(doc, file);
  if (!isDownloadable(item) || !item.file) return null;
  return { item, edition: toEdition(editionId), library: toLibrary(libraryId), filename: item.file.filename };
}

/** The complete free PDF of a work (/descarregar/obra/[work]), or null. Fresh read of just that work and its file. */
export async function getWorkDownload(workId: string) {
  const payload = await getPayload({ config });
  const work = await payload.findByID({ collection: 'works', id: workId, depth: 1, overrideAccess: true, disableErrors: true });
  const file = work?.freeText?.file;
  if (!work || typeof file !== 'object' || file === null || !file.filename) return null;
  return { work: { id: work.id, title: work.title }, filename: file.filename };
}

// ---------------------------------------------------------------- people

export interface AuthorSummary extends Person {
  sortKey: string;
  works: number;
  downloadable: number;
}

export async function listAuthors(): Promise<AuthorSummary[]> {
  const c = await catalogue();
  const collator = new Intl.Collator('pt');
  return c.persons
    .map((p) => {
      const works = c.works.filter((w) => w.authorIds.includes(p.id));
      const downloadable = works.reduce(
        (n, w) =>
          n + (c.editionsByWork.get(w.id) ?? []).filter((e) => bestAccess(holdingsFor(c, e.id)) === 'pdf').length,
        0,
      );
      return { ...p, sortKey: surnameKey(p.name), works: works.length, downloadable };
    })
    .sort((a, b) => collator.compare(a.sortKey, b.sortKey) || collator.compare(a.name, b.name));
}

export async function getAuthor(id: string) {
  const c = await catalogue();
  const person = c.person.get(id);
  if (!person) return undefined;
  const collator = new Intl.Collator('pt');
  const works = c.works
    .filter((w) => w.authorIds.includes(id))
    .sort((a, b) => a.firstPublished - b.firstPublished || collator.compare(a.title, b.title))
    .map((w) => {
      const editions = [...(c.editionsByWork.get(w.id) ?? [])].sort((a, b) => a.year - b.year).map((e) => card(c, e));
      return {
        work: w,
        subjects: w.subjects.map((s) => c.subject.get(s)?.label ?? s),
        coauthors: w.authorIds.filter((a) => a !== id).map((a) => c.person.get(a)!),
        editions,
      };
    });
  return { person, works };
}

export async function listAuthorIds(): Promise<string[]> {
  return (await catalogue()).persons.map((p) => p.id);
}

// ---------------------------------------------------------------- libraries

export interface LibrarySummary {
  library: Library;
  municipality: Municipality;
  district: District;
  href: string;
  holdings: number;
  pdfs: number;
}

function librarySummaries(c: Catalogue): LibrarySummary[] {
  const counts = new Map<string, { holdings: number; pdfs: number }>();
  for (const i of c.items) {
    const n = counts.get(i.libraryId) ?? { holdings: 0, pdfs: 0 };
    n.holdings++;
    if (isDownloadable(i)) n.pdfs++;
    counts.set(i.libraryId, n);
  }
  return c.libraries.map((library) => {
    const municipality = c.municipality.get(library.municipalityId)!;
    return {
      library,
      municipality,
      district: c.district.get(municipality.districtId)!,
      href: libraryHref(municipality),
      ...(counts.get(library.id) ?? { holdings: 0, pdfs: 0 }),
    };
  });
}

/** Libraries grouped by district, A–Z inside each group. */
export async function listLibrariesByDistrict() {
  const c = await catalogue();
  const collator = new Intl.Collator('pt');
  const all = librarySummaries(c);
  return c.districts
    .map((district) => ({
      district,
      libraries: all
        .filter((l) => l.district.code === district.code)
        .sort((a, b) => collator.compare(a.municipality.name, b.municipality.name)),
    }))
    .filter((g) => g.libraries.length > 0);
}

export async function listMunicipalitySlugs(): Promise<string[]> {
  const c = await catalogue();
  return c.libraries.map((l) => c.municipality.get(l.municipalityId)!.slug);
}

export async function getLibraryPage(municipalitySlug: string) {
  const c = await catalogue();
  const municipality = c.municipalityBySlug.get(municipalitySlug);
  if (!municipality) return undefined;
  const summary = librarySummaries(c).find((s) => s.municipality.code === municipality.code);
  if (!summary) return undefined;
  const seen = new Set<string>();
  const highlights = c.items
    .filter((i) => i.libraryId === summary.library.id && isDownloadable(i))
    .map((i) => c.edition.get(i.editionId)!)
    .filter((e) => (seen.has(e.workId) ? false : (seen.add(e.workId), true)))
    .sort((a, b) => a.year - b.year)
    .slice(0, 6)
    .map((e) => card(c, e));
  return { ...summary, highlights };
}

/** District list with PDF counts, for the home page. */
export async function listDistrictStats() {
  const groups = await listLibrariesByDistrict();
  return groups.map(({ district, libraries }) => ({
    district,
    libraries: libraries.length,
    pdfs: libraries.reduce((n, l) => n + l.pdfs, 0),
  }));
}

// ---------------------------------------------------------------- themes

export async function listThemes() {
  const c = await catalogue();
  return c.themes.map((t) => ({ ...t, count: t.workIds.length }));
}

export async function getTheme(id: string) {
  const c = await catalogue();
  const theme = c.theme.get(id);
  if (!theme) return undefined;
  const works = theme.workIds.flatMap((wid) => {
    const w = c.work.get(wid);
    if (!w) return [];
    const eds = c.editionsByWork.get(w.id) ?? [];
    const pick = eds.find((e) => bestAccess(holdingsFor(c, e.id)) === 'pdf') ?? eds[0];
    return pick ? [{ work: w, card: workCard(c, pick), editions: eds.length, span: editionSpan(eds) }] : [];
  });
  return { theme, works };
}

// ---------------------------------------------------------------- stats & search

export async function getStats() {
  const c = await catalogue();
  return {
    editions: c.editions.length,
    // Editions (not copies) with at least one downloadable PDF.
    editionsWithPdf: new Set(c.items.filter(isDownloadable).map((i) => i.editionId)).size,
    pdfs: c.items.filter(isDownloadable).length,
    // Works with a free full text (the PDF behind "Descarregar o texto integral").
    fullTexts: c.works.filter((w) => w.freeText?.file).length,
    libraries: c.libraries.length,
    authors: c.persons.length,
  };
}

/** Builds the slim index the /pesquisa page downloads. */
export async function buildSearchIndex(): Promise<SearchIndex> {
  const c = await catalogue();
  const docs: SearchDoc[] = c.editions.flatMap((edition) => {
    const r = record(c, edition.id);
    if (!r) return [];
    const access = [...new Set(r.holdings.map((h) => effectiveAccess(h.item)))].sort(
      (a, b) => ACCESS_RANK[a] - ACCESS_RANK[b],
    );
    return [
      {
        id: edition.id,
        href: recordHref(edition),
        title: edition.title,
        subtitle: edition.subtitle,
        lang: edition.language,
        authors: r.authors.map((a) => a.name).join('; '),
        year: edition.year,
        publisher: edition.publisher,
        place: edition.place,
        subjects: r.work.subjects,
        period: periodOf(edition.year),
        districts: [...new Set(r.holdings.map((h) => h.district.code))],
        municipalities: [...new Set(r.holdings.map((h) => h.municipality.code))],
        access,
        best: access[0] ?? 'unavailable',
        library: r.holdings[0]?.library.name ?? '—',
        otherLibraries: Math.max(0, r.holdings.length - 1),
        cover: r.work.cover && coverIsOfEdition(r.work.cover, edition, r.work.originalLanguage) ? r.work.cover.thumbSrc : null,
      },
    ];
  });

  const usedLangs = new Set(docs.map((d) => d.lang));
  const collator = new Intl.Collator('pt');
  return {
    docs,
    labels: {
      lingua: Object.entries(LANGUAGE_LABELS)
        .filter(([v]) => usedLangs.has(v as LanguageCode))
        .map(([value, label]) => ({ value, label })),
      periodo: PERIODS.map(({ value, label }) => ({ value, label })),
      assunto: [...c.subjects].sort((a, b) => collator.compare(a.label, b.label)).map((s) => ({ value: s.id, label: s.label })),
      distrito: c.districts.map((d) => ({ value: d.code, label: d.name })),
      acesso: Object.entries(ACCESS_LABELS).map(([value, label]) => ({ value, label })),
      municipio: [...c.municipalities]
        .sort((a, b) => collator.compare(a.name, b.name))
        .map((m) => ({ value: m.code, label: m.name, district: m.districtId })),
    },
  };
}

/** Flat export for /dados-abertos (fictional data, CC0). */
export async function exportCatalogue() {
  const c = await catalogue();
  return c.editions.map((e) => {
    const r = record(c, e.id)!;
    return {
      id: e.id,
      titulo: e.title,
      subtitulo: e.subtitle,
      autores: r.authors.map((a) => a.name).join('; '),
      editor: e.publisher,
      local: e.place,
      ano: e.year,
      isbn: e.isbn,
      lingua: e.language,
      paginas: e.pages,
      assuntos: r.subjects.map((s) => s.label).join('; '),
      bibliotecas: r.holdings.map((h) => h.library.name).join('; '),
      pdf_disponivel: r.holdings.some((h) => h.downloadable),
      url: recordHref(e),
    };
  });
}
