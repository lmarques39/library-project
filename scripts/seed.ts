// Loads the fictional catalogue (data/*.json, validated with Zod) into the CMS.
// Real, complete public-domain PDFs (built by `npm run texts:build` into
// media/free-texts/) are attached to their works and to the holdings marked
// "pdf". Holdings of works without a free text become "on-site only".
// Cover images (data/covers.json + media/covers/) are attached to their works.
// Real publisher pages (data/buy-links.json) are added to the works.
// Run through Payload so it uses the same config and DB:
//   npm run seed       (only if the DB is empty)
//   npm run db:reset   (delete the local DB + PDFs + covers, migrate, seed again)
import { existsSync, readFileSync } from 'node:fs';
import { getPayload } from 'payload';
import { z } from 'zod';
import config from '@payload-config';
import {
  District,
  Edition,
  HttpsUrl,
  Library,
  Municipality,
  Person,
  Popularity,
  SeedItem,
  Subject,
  Theme,
  Work,
} from '../lib/schemas';

const read = <T extends z.ZodType>(name: string, schema: T): z.infer<T>[] => {
  const parsed = z.array(schema).safeParse(JSON.parse(readFileSync(`data/${name}.json`, 'utf8')));
  if (!parsed.success) throw new Error(`data/${name}.json is invalid:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
};

const FreeTextEntry = z.object({
  workId: z.string(),
  source: z.enum(['gutenberg', 'wikisource', 'bnd', 'other']),
  ref: z.union([z.string(), z.number(), z.array(z.number())]),
  sourceName: z.string(),
  sourceUrl: HttpsUrl,
  license: z.string(),
});
const BuyLinkEntry = z.object({
  workId: z.string(),
  title: z.string(),
  publisher: z.string(),
  language: z.enum(['pt', 'en', 'es', 'fr', 'it', 'la']),
  url: HttpsUrl,
  verifiedAt: z.iso.date(),
});
const CoverEntry = z.object({
  workId: z.string(),
  file: z.string().regex(/^w\d+\.(jpe?g|png|webp)$/i),
  commonsTitle: z.string(),
  sourceUrl: z.url().startsWith('https://'),
  license: z.string().min(1),
  licenseUrl: z.url().startsWith('https://').nullable().optional(),
  credit: z.string().min(1),
  alt: z.string().min(1),
});
const readOptional = <T extends z.ZodType>(name: string, schema: T): z.infer<T>[] =>
  existsSync(`data/${name}.json`) ? read(name, schema) : [];

const data = {
  districts: read('districts', District),
  municipalities: read('municipalities', Municipality),
  libraries: read('libraries', Library),
  persons: read('persons', Person),
  subjects: read('subjects', Subject),
  works: read('works', Work),
  editions: read('editions', Edition),
  items: read('items', SeedItem),
  popularity: read('popularity', Popularity),
  themes: read('themes', Theme),
  freeTexts: readOptional('free-texts', FreeTextEntry),
  buyLinks: readOptional('buy-links', BuyLinkEntry),
  covers: readOptional('covers', CoverEntry),
};

const payload = await getPayload({ config });
const ctx = { skipRevalidate: true };

const existing = await payload.count({ collection: 'editions', overrideAccess: true });
if (existing.totalDocs > 0) {
  console.log(`A base de dados já tem ${existing.totalDocs} edições. Para recomeçar: npm run db:reset`);
  process.exit(0);
}

const t0 = Date.now();
// A remote database (Turso) can drop a connection mid-seed (ECONNRESET, "fetch
// failed"). Retry those a few times; if the failed attempt had already written
// the row, the retry hits the unique id and that counts as done.
const transient = (e: unknown) => /fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|EAI_AGAIN/i.test(`${e} ${(e as { cause?: unknown })?.cause}`);
const duplicate = (e: unknown) => /UNIQUE constraint failed|already exists|must be unique/i.test(`${e} ${(e as { cause?: unknown })?.cause}`);
async function withRetry(create: () => Promise<unknown>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await create();
    } catch (e) {
      if (attempt > 1 && duplicate(e)) return;
      if (!transient(e) || attempt === 5) throw e;
      console.warn(`  ligação interrompida, nova tentativa (${attempt}/4)…`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

async function load<T>(label: string, rows: T[], create: (row: T) => Promise<unknown>) {
  let n = 0;
  for (const row of rows) {
    await withRetry(() => create(row));
    n++;
    if (n % 500 === 0) console.log(`  ${label}: ${n}/${rows.length}`);
  }
  console.log(`✓ ${label}: ${rows.length}`);
}

// A fresh context object per call: plugins write flags into req.context (the
// Vercel Blob plugin sets `skipCloudStorage` after an upload), and a shared
// object would leak that flag into every later create, silently skipping uploads.
const opts = () => ({ context: { ...ctx }, overrideAccess: true, depth: 0 }) as const;

await load('distritos', data.districts, (d) => payload.create({ collection: 'districts', data: { id: d.code, name: d.name }, ...opts() }));
await load('municípios', data.municipalities, (m) => payload.create({ collection: 'municipalities', data: { ...m, id: m.code }, ...opts() }));
await load('bibliotecas', data.libraries, (l) =>
  payload.create({ collection: 'libraries', data: { ...l, phone: l.phone ?? undefined }, ...opts() }),
);
await load('assuntos', data.subjects, (s) => payload.create({ collection: 'subjects', data: s, ...opts() }));
await load('autores', data.persons, (p) =>
  payload.create({
    collection: 'persons',
    data: { ...p, birthYear: p.birthYear ?? undefined, deathYear: p.deathYear ?? undefined },
    ...opts(),
  }),
);
// Complete public-domain PDFs, uploaded once per work.
const freeFileByWork = new Map<string, number>();
for (const ft of data.freeTexts) {
  const path = `media/free-texts/${ft.workId}.pdf`;
  if (!existsSync(path)) continue;
  const buf = readFileSync(path);
  const work = data.works.find((w) => w.id === ft.workId)!;
  const file = await payload.create({
    collection: 'files',
    data: { description: `${work.title} – texto integral (${ft.sourceName})` },
    file: { data: buf, mimetype: 'application/pdf', name: `${ft.workId}-${work.title.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase()}.pdf`, size: buf.length },
    ...opts(),
  });
  freeFileByWork.set(ft.workId, file.id);
}
console.log(`✓ PDF com texto integral: ${freeFileByWork.size}`);

// Cover images (free licences only, see data/covers.json), one per work.
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
const coverByWork = new Map<string, number>();
for (const c of data.covers) {
  const path = `media/covers/${c.file}`;
  if (!existsSync(path)) continue;
  const buf = readFileSync(path);
  const ext = c.file.split('.').pop()!.toLowerCase() as keyof typeof MIME;
  const doc = await payload.create({
    collection: 'covers',
    data: {
      alt: c.alt,
      credit: c.credit,
      license: c.license,
      licenseUrl: c.licenseUrl ?? undefined,
      sourceUrl: c.sourceUrl,
    },
    file: { data: buf, mimetype: MIME[ext], name: c.file, size: buf.length },
    ...opts(),
  });
  coverByWork.set(c.workId, doc.id);
}
console.log(`✓ capas: ${coverByWork.size}`);

await load('obras', data.works, (w) => {
  const ft = data.freeTexts.find((x) => x.workId === w.id);
  return payload.create({
    collection: 'works',
    data: {
      ...w,
      cover: coverByWork.get(w.id),
      freeText: ft
        ? { source: ft.source, sourceUrl: ft.sourceUrl, license: ft.license, file: freeFileByWork.get(w.id) }
        : undefined,
      buyLinks: data.buyLinks
        .filter((b) => b.workId === w.id)
        .map(({ title, publisher, language, url }) => ({ title, publisher, language, url })),
    },
    ...opts(),
  });
});
await load('edições', data.editions, (e) =>
  payload.create({
    collection: 'editions',
    data: { ...e, subtitle: e.subtitle ?? undefined, isbn: e.isbn ?? undefined },
    ...opts(),
  }),
);

const editionMap = new Map(data.editions.map((e) => [e.id, e]));

await load('exemplares', data.items, async (item) => {
  const { id, editionId, libraryId, rights, checkedAt } = item;
  const workId = editionMap.get(editionId)!.workId;
  const fileId = item.access === 'pdf' ? freeFileByWork.get(workId) : undefined;
  // No real free text for this work: the holding can only be consulted on site.
  const access = item.access === 'pdf' && !fileId ? 'local' : item.access;
  await payload.create({
    collection: 'items',
    data: { id, editionId, libraryId, access, rights, checkedAt, file: fileId },
    ...opts(),
  });
});

await load('temas', data.themes, (t) => payload.create({ collection: 'themes', data: t, ...opts() }));

const pop = Object.fromEntries(data.popularity.map((p) => [p.period, p.items]));
await payload.updateGlobal({ slug: 'most-viewed', data: { semana: pop.semana, mes: pop.mes }, ...opts() });
console.log('✓ os mais vistos');

const { ADMIN_EMAIL, ADMIN_PASSWORD, LIBRARIAN_EMAIL, LIBRARIAN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  await payload.create({
    collection: 'users',
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: 'Administração', role: 'admin' },
    overrideAccess: true,
  });
  console.log(`✓ administrador: ${ADMIN_EMAIL}`);
}
if (LIBRARIAN_EMAIL && LIBRARIAN_PASSWORD) {
  await payload.create({
    collection: 'users',
    data: {
      email: LIBRARIAN_EMAIL,
      password: LIBRARIAN_PASSWORD,
      name: 'Bibliotecário (Lisboa)',
      role: 'librarian',
      library: 'bm-lisboa',
    },
    overrideAccess: true,
  });
  console.log(`✓ bibliotecário: ${LIBRARIAN_EMAIL} (Biblioteca Municipal de Lisboa)`);
}

console.log(`Seed concluído em ${Math.round((Date.now() - t0) / 1000)} s.`);
process.exit(0);
