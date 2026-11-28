// Zod schemas for the catalogue (PLAN.md §8). They validate the mock JSON in
// /data when the seed loads it (scripts/seed.ts) and define the domain types.
// At runtime the CMS fields (cms/collections.ts) enforce the same rules; the
// public site does not parse the data again.
import { z } from 'zod';
import { isValidIsbn } from './isbn';

export const LanguageCode = z.enum(['pt', 'en', 'es', 'fr', 'it', 'la']);
export type LanguageCode = z.infer<typeof LanguageCode>;

export const Access = z.enum(['pdf', 'local', 'unavailable']);
export type Access = z.infer<typeof Access>;

export const Rights = z.enum(['public_domain', 'in_copyright', 'orphan', 'unknown']);
export type Rights = z.infer<typeof Rights>;

/** https only: these URLs end up in href attributes (see lib/safe-url.ts). */
export const HttpsUrl = z.url().startsWith('https://');

const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const Year = z.number().int().min(1000).max(2100);

export const District = z.object({
  code: z.string().regex(/^\d{2}$/),
  name: z.string().min(1),
});
export type District = z.infer<typeof District>;

export const Municipality = z.object({
  code: z.string().regex(/^\d{4}$/),
  name: z.string().min(1),
  slug: Slug,
  districtId: z.string(),
});
export type Municipality = z.infer<typeof Municipality>;

export const Library = z.object({
  id: Slug,
  name: z.string().min(1),
  municipalityId: z.string(),
  address: z.string(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  hours: z.string(),
  phone: z.string().nullable(),
  email: z.email().nullable(),
  website: HttpsUrl.nullable(),
});
export type Library = z.infer<typeof Library>;

export const Person = z.object({
  id: Slug,
  name: z.string().min(1),
  slug: Slug,
  birthYear: Year.nullable(),
  deathYear: Year.nullable(),
  bio: z.string(),
  role: z.string(),
});
export type Person = z.infer<typeof Person>;

export const Subject = z.object({
  id: Slug,
  label: z.string().min(1),
  scheme: z.literal('CDU'),
  code: z.string(),
});
export type Subject = z.infer<typeof Subject>;

export const Work = z.object({
  id: z.string().regex(/^w\d+$/),
  title: z.string().min(1),
  originalLanguage: LanguageCode,
  firstPublished: Year,
  subjects: z.array(z.string()).min(1),
  authorIds: z.array(z.string()).min(1),
});
export type Work = z.infer<typeof Work>;

export const Edition = z.object({
  id: z.number().int().positive(),
  workId: z.string(),
  title: z.string().min(1),
  subtitle: z.string().nullable(),
  slug: Slug,
  publisher: z.string(),
  place: z.string(),
  year: Year,
  isbn: z
    .string()
    .refine(isValidIsbn, 'ISBN-10 or ISBN-13 with a valid check digit')
    .nullable(),
  language: LanguageCode,
  pages: z.number().int().positive(),
});
export type Edition = z.infer<typeof Edition>;

/** Holding as generated in data/items.json (seed input). */
export const SeedItem = z.object({
  id: z.string().regex(/^i\d+$/),
  editionId: z.number().int().positive(),
  libraryId: z.string(),
  accessUrl: HttpsUrl.nullable(),
  format: z.literal('PDF'),
  sizeBytes: z.number().int().positive().nullable(),
  access: Access,
  rights: Rights,
  checkedAt: z.iso.date(),
});
export type SeedItem = z.infer<typeof SeedItem>;

/** Holding as stored in the CMS: the PDF is an uploaded file, not a URL. */
export const Item = SeedItem.omit({ accessUrl: true, format: true, sizeBytes: true }).extend({
  file: z.object({ id: z.union([z.number(), z.string()]), filename: z.string(), filesize: z.number() }).nullable(),
});
export type Item = z.infer<typeof Item>;

export const PopularityPeriod = z.enum(['semana', 'mes']);
export type PopularityPeriod = z.infer<typeof PopularityPeriod>;

/** Fictional in Phase 1; Phase 2 counts views server-side without cookies. */
export const Popularity = z.object({
  period: PopularityPeriod,
  items: z
    .array(z.object({ editionId: z.number().int().positive(), views: z.number().int().nonnegative() }))
    .max(20),
});
export type Popularity = z.infer<typeof Popularity>;

export const Theme = z.object({
  id: Slug,
  title: z.string().min(1),
  description: z.string(),
  workIds: z.array(z.string()),
  order: z.number(),
});
export type Theme = z.infer<typeof Theme>;

// ---------- Search index (what the browser downloads) ----------

export const SearchDoc = z.object({
  id: z.number(),
  href: z.string(),
  title: z.string(),
  subtitle: z.string().nullable(),
  lang: LanguageCode,
  authors: z.string(),
  year: z.number(),
  publisher: z.string(),
  place: z.string(),
  subjects: z.array(z.string()),
  period: z.string(),
  districts: z.array(z.string()),
  municipalities: z.array(z.string()),
  access: z.array(Access),
  best: Access,
  library: z.string(),
  otherLibraries: z.number().int().nonnegative(),
  /** Small cover image URL (own origin), when the work has one. */
  cover: z.string().nullable().optional(),
});
export type SearchDoc = z.infer<typeof SearchDoc>;

const Option = z.object({ value: z.string(), label: z.string() });

export const SearchIndex = z.object({
  docs: z.array(SearchDoc),
  labels: z.object({
    lingua: z.array(Option),
    periodo: z.array(Option),
    assunto: z.array(Option),
    distrito: z.array(Option),
    acesso: z.array(Option),
    municipio: z.array(Option.extend({ district: z.string() })),
  }),
});
export type SearchIndex = z.infer<typeof SearchIndex>;
