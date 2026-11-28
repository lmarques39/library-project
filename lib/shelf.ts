import 'server-only';
import { getPayload, type TypedUser } from 'payload';
import config from '@payload-config';
import type { ShelfBook as ShelfBookDoc, ShelfCover, ShelfFile } from '@/payload-types';
import type { LanguageCode } from './schemas';
import { normalize } from './search';

// Data layer of the private family shelf. Deliberately NOT part of lib/data.ts (the public,
// cached catalogue): nothing there reads these collections, so a shelf book cannot reach the
// search index, the open-data exports, the sitemap or the counts. Reads go through the Local
// API with the visitor's own user and access control ON (admin or reader), after the page or
// route has already checked the session. The shelf is small, so it is read whole and filtered
// in memory; nothing is cached (it is private and may change at any time).

export interface ShelfCoverRef {
  id: number;
  alt: string;
  width: number | null;
  height: number | null;
}
export interface ShelfFileRef {
  id: number;
  filename: string;
  size: number;
}
export interface ShelfBook {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  year: number | null;
  language: LanguageCode | null;
  publisher: string | null;
  subjects: string[];
  description: string | null;
  cover: ShelfCoverRef | null;
  file: ShelfFileRef | null;
}

const populated = <T extends object>(v: number | T | null | undefined): T | null => (v && typeof v === 'object' ? v : null);

function toBook(doc: ShelfBookDoc): ShelfBook {
  const cover = populated<ShelfCover>(doc.cover);
  const file = populated<ShelfFile>(doc.file);
  return {
    id: doc.id,
    slug: doc.slug,
    title: doc.title,
    subtitle: doc.subtitle ?? null,
    authors: doc.authors ?? [],
    year: doc.year ?? null,
    language: doc.language ?? null,
    publisher: doc.publisher ?? null,
    subjects: doc.subjects ?? [],
    description: doc.description ?? null,
    cover: cover ? { id: cover.id, alt: cover.alt, width: cover.width ?? null, height: cover.height ?? null } : null,
    file: file?.filename ? { id: file.id, filename: file.filename, size: file.filesize ?? 0 } : null,
  };
}

const byTitle = (a: ShelfBook, b: ShelfBook) => a.title.localeCompare(b.title, 'pt-PT', { sensitivity: 'base' });

/** Every book of the shelf, A to Z by title. Throws if `user` may not read the shelf (access control is on). */
export async function listShelfBooks(user: TypedUser): Promise<ShelfBook[]> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'shelf-books',
    user,
    overrideAccess: false,
    depth: 1,
    pagination: false,
  });
  return docs.map(toBook).sort(byTitle);
}

export async function getShelfBook(user: TypedUser, slug: string): Promise<ShelfBook | null> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'shelf-books',
    where: { slug: { equals: slug } },
    user,
    overrideAccess: false,
    depth: 1,
    limit: 1,
  });
  return docs[0] ? toBook(docs[0]) : null;
}

/** Stored file names and size of a shelf PDF or cover, for the streaming routes. */
export async function getShelfFileDoc(user: TypedUser, id: number): Promise<ShelfFile | null> {
  const payload = await getPayload({ config });
  try {
    return await payload.findByID({ collection: 'shelf-files', id, user, overrideAccess: false, depth: 0 });
  } catch {
    return null; // not found, or not allowed: the caller answers 404 either way
  }
}

export async function getShelfCoverDoc(user: TypedUser, id: number): Promise<ShelfCover | null> {
  const payload = await getPayload({ config });
  try {
    return await payload.findByID({ collection: 'shelf-covers', id, user, overrideAccess: false, depth: 0 });
  } catch {
    return null;
  }
}

/** Title of a book's PDF as a download name ("os-maias.pdf"). */
export function downloadName(book: Pick<ShelfBook, 'slug'>): string {
  return `${book.slug}.pdf`;
}

/**
 * Download name of a shelf PDF: the slug of the book that uses it ("clean-code.pdf"), not the stored
 * name, which carries Blob's random suffix. Falls back to the stored name for a file no book uses yet.
 */
export async function shelfDownloadName(user: TypedUser, file: Pick<ShelfFile, 'id' | 'filename'>): Promise<string> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'shelf-books',
    where: { file: { equals: file.id } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
    select: { slug: true },
  });
  return docs[0]?.slug ? downloadName(docs[0]) : (file.filename ?? 'livro.pdf');
}

// ------------------------------------------------------------------ search and filters

export interface ShelfQuery {
  q: string;
  autor: string;
  lingua: string;
  assunto: string;
  /** Decade start (1950 = 1950-1959), or '' */
  decada: string;
}

export const EMPTY_QUERY: ShelfQuery = { q: '', autor: '', lingua: '', assunto: '', decada: '' };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Reads the URL parameters (anything unknown is ignored; values are trimmed and capped). */
export function parseShelfQuery(params: Record<string, string | string[] | undefined>): ShelfQuery {
  const clean = (v: string | string[] | undefined, max: number) => first(v).replace(/\s+/g, ' ').trim().slice(0, max);
  const decada = clean(params.decada, 4);
  return {
    q: clean(params.q, 120),
    autor: clean(params.autor, 120),
    lingua: clean(params.lingua, 2),
    assunto: clean(params.assunto, 120),
    decada: /^\d{4}$/.test(decada) ? decada : '',
  };
}

export const activeFilters = (q: ShelfQuery) => [q.q, q.autor, q.lingua, q.assunto, q.decada].filter(Boolean).length;

const tokens = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);
const decadeOf = (year: number) => String(Math.floor(year / 10) * 10);

/** Text search over title, subtitle, authors and subjects (every word must match; case and accents ignored), plus the exact filters. */
export function filterShelfBooks(books: ShelfBook[], query: ShelfQuery): ShelfBook[] {
  const words = tokens(query.q);
  return books.filter((b) => {
    if (words.length) {
      const hay = normalize([b.title, b.subtitle ?? '', ...b.authors, ...b.subjects].join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    if (query.autor && !b.authors.includes(query.autor)) return false;
    if (query.lingua && b.language !== query.lingua) return false;
    if (query.assunto && !b.subjects.includes(query.assunto)) return false;
    if (query.decada && (b.year === null || decadeOf(b.year) !== query.decada)) return false;
    return true;
  });
}

export interface ShelfFacets {
  autores: string[];
  linguas: LanguageCode[];
  assuntos: string[];
  decadas: string[];
}

const sortedUnique = (values: string[]) =>
  [...new Set(values)].sort((a, b) => a.localeCompare(b, 'pt-PT', { sensitivity: 'base' }));

/** Choices for the filter menus, from the whole shelf (so a filter never hides its own alternatives). */
export function shelfFacets(books: ShelfBook[]): ShelfFacets {
  return {
    autores: sortedUnique(books.flatMap((b) => b.authors)),
    linguas: [...new Set(books.flatMap((b) => (b.language ? [b.language] : [])))].sort(),
    assuntos: sortedUnique(books.flatMap((b) => b.subjects)),
    decadas: [...new Set(books.flatMap((b) => (b.year === null ? [] : [decadeOf(b.year)])))].sort(),
  };
}
