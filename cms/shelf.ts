// The private family shelf (Parte B of the plan): three collections that are
// separate from the public catalogue ON PURPOSE. Nothing in lib/data.ts, the
// sitemap, the search index or the open-data exports reads them, so a private
// book cannot leak into any public output by construction.
//
// Access: the owner (admin) writes; the owner and the family readers read; nobody
// else, not even librarians. The site reads them through the Local API after
// checking the session (lib/session.ts); the REST API is closed to anonymous callers.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionBeforeOperationHook,
  type CollectionConfig,
  type PayloadRequest,
} from 'payload';
import { adminOnly, adminOrReader } from './access';
import { LANGUAGES, YEAR } from './collections';
import { checkUpload, FILE_KINDS, guardSize, guardUpload, mimeTypesFor } from './upload-guards';
import { blobShelfUrl } from '../lib/blob';
import { slugify } from '../lib/slug';

const dirname = path.dirname(fileURLToPath(import.meta.url));
export const SHELF_PDF_DIR = path.resolve(dirname, '../media/shelf-files');
export const SHELF_COVERS_DIR = path.resolve(dirname, '../media/shelf-covers');

const MB = 1024 * 1024;
// Personal PDFs (scans) are big. With client uploads they never pass through a function, so the
// 4.5 MB request limit does not apply; this is the sanity cap for one file.
const MAX_SHELF_PDF_BYTES = 100 * MB;
// Covers still pass through the server (they are small, and sharp resizes them).
const MAX_SHELF_COVER_BYTES = 4 * MB;

const shelfAccess = { read: adminOrReader, create: adminOnly, update: adminOnly, delete: adminOnly };
const GROUP = 'Shelf (private)';

// ------------------------------------------------------------------ storage guard

/** Total stored bytes the shelf may push the (shared, 1 GB) Blob store to. Default 850 MB; SHELF_STORAGE_LIMIT_MB overrides. */
export function shelfStorageLimitBytes(env: NodeJS.ProcessEnv = process.env): number {
  const mb = Number(env.SHELF_STORAGE_LIMIT_MB);
  return (Number.isFinite(mb) && mb > 0 ? mb : 850) * MB;
}

interface Sized {
  filesize?: number | null;
  sizes?: Record<string, { filesize?: number | null } | null | undefined> | null;
}
const bytesOf = (docs: Sized[]) =>
  docs.reduce(
    (sum, d) =>
      sum + (d.filesize ?? 0) + Object.values(d.sizes ?? {}).reduce((n, size) => n + (size?.filesize ?? 0), 0),
    0,
  );

/** Every byte the site keeps in uploads: public PDFs and covers plus the shelf's (resized copies included when known). */
export async function storedBytes(req: PayloadRequest): Promise<number> {
  const opts = { depth: 0, pagination: false, overrideAccess: true, req } as const;
  const [files, covers, shelfFiles, shelfCovers] = await Promise.all([
    req.payload.find({ collection: 'files', select: { filesize: true }, ...opts }),
    req.payload.find({ collection: 'covers', select: { filesize: true, sizes: true }, ...opts }),
    req.payload.find({ collection: 'shelf-files', select: { filesize: true }, ...opts }),
    req.payload.find({ collection: 'shelf-covers', select: { filesize: true, sizes: true }, ...opts }),
  ]);
  return [files, covers, shelfFiles, shelfCovers].reduce((n, r) => n + bytesOf(r.docs as Sized[]), 0);
}

const mbText = (n: number) => `${Math.round(n / MB)} MB`;

/** beforeOperation: refuses an upload that would take the stored total over SHELF_STORAGE_LIMIT_MB (413). */
export const guardShelfStorage: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'create' && operation !== 'update') return args;
  if (!req.user && !(args as { overrideAccess?: boolean }).overrideAccess) return args; // access control answers 403
  const file = req.file as { size?: number; data?: Buffer } | undefined;
  if (!file) return args;
  const incoming = file.size ?? file.data?.length ?? 0;
  const used = await storedBytes(req);
  const limit = shelfStorageLimitBytes();
  if (used + incoming > limit) {
    const msg = `Storage limit reached: ${mbText(used)} used of ${mbText(limit)}. Delete files you no longer need first.`;
    throw new APIError(`File: ${msg}`, 413, { errors: [{ message: msg, path: 'file' }] }, true);
  }
  return args;
};

// ------------------------------------------------------------------ PDF guards (client uploads)

/**
 * beforeOperation for shelf PDFs. A server upload (local dev, tests, the seed) is checked byte by
 * byte by guardUpload. A client upload (browser to Blob, production) has no bytes here (the
 * server only receives the declared name, type and size), so only the declared name and type are
 * checked now; the real first bytes are checked right after by verifyClientUpload.
 */
export const guardShelfPdf: CollectionBeforeOperationHook = async (ctx) => {
  const { args, operation, req } = ctx;
  if (operation !== 'create' && operation !== 'update') return args;
  const file = req.file as { name: string; mimetype: string; clientUploadContext?: unknown; tempFilePath?: string } | undefined;
  if (file?.clientUploadContext && !file.tempFilePath) {
    if (!/\.pdf$/i.test(file.name) || file.mimetype !== FILE_KINDS.pdf.mime) {
      const msg = 'Only PDF files (.pdf) are accepted.';
      throw new APIError(`File: ${msg}`, 400, { errors: [{ message: msg, path: 'file' }] }, true);
    }
    req.context.shelfClientUpload = true;
    return args;
  }
  await guardUpload(['pdf'])(ctx); // throws on a bad file; only mutates the file's mimetype
  return args;
};

/** Reads the first KB of a stored object with a Range request, plus its real total size. */
async function readBlobHead(url: string): Promise<{ head: Uint8Array; total: number | null }> {
  const res = await fetch(url, { headers: { Range: 'bytes=0-1023' }, cache: 'no-store' });
  if (!res.ok || !res.body) throw new Error(`Blob answered ${res.status}`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let read = 0;
  try {
    // A server that ignores Range would send the whole file: stop after 1 KB.
    while (read < 1024) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      read += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const head = new Uint8Array(Math.min(read, 1024));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, head.length - at);
    head.set(part, at);
    at += part.length;
    if (at >= head.length) break;
  }
  const range = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '');
  const length = res.headers.get('content-length');
  const total = range ? Number(range[1]) : res.status === 200 && length ? Number(length) : null;
  return { head, total };
}

/**
 * afterChange: for a file the browser uploaded straight to Blob, fetch its first KB and check the
 * PDF signature and the real size. Anything wrong deletes the document (and, through the storage
 * plugin's afterDelete, the object) and fails the request, which also rolls the create back.
 */
export const verifyClientUpload: CollectionAfterChangeHook = async ({ doc, req }) => {
  if (!req.context.shelfClientUpload) return doc;
  const url = blobShelfUrl('files', doc);
  if (!url) return doc;
  const reject = async (message: string): Promise<never> => {
    try {
      await req.payload.delete({ collection: 'shelf-files', id: doc.id, req, depth: 0, overrideAccess: true });
    } catch (error) {
      req.payload.logger.error({ err: error, msg: `shelf-files ${doc.id}: could not delete a rejected upload` });
    }
    throw new APIError(`File: ${message}`, 400, { errors: [{ message, path: 'file' }] }, true);
  };

  let found: Awaited<ReturnType<typeof readBlobHead>>;
  try {
    found = await readBlobHead(url);
  } catch {
    return reject('The uploaded file could not be read back from storage. Try again.');
  }
  const verdict = checkUpload({ name: doc.filename ?? '', mimetype: FILE_KINDS.pdf.mime, head: found.head }, ['pdf']);
  if ('error' in verdict) return reject(verdict.error);
  if (found.total !== null) {
    if (found.total > MAX_SHELF_PDF_BYTES) return reject(`The file is too large (maximum ${mbText(MAX_SHELF_PDF_BYTES)}).`);
    // The size came from the browser: it must match what is really stored, or the storage guard is blind.
    if (typeof doc.filesize === 'number' && doc.filesize > 0 && doc.filesize !== found.total) {
      return reject('The declared file size does not match the stored file.');
    }
    // The document is already counted (inside this transaction) with its declared size.
    const used = await storedBytes(req);
    if (used > shelfStorageLimitBytes()) return reject(`Storage limit reached (${mbText(shelfStorageLimitBytes())}).`);
  }
  return doc;
};

// ------------------------------------------------------------------ collections

export const ShelfFiles: CollectionConfig = {
  slug: 'shelf-files',
  labels: { singular: 'Shelf PDF', plural: 'Shelf PDFs' },
  admin: {
    group: GROUP,
    useAsTitle: 'filename',
    defaultColumns: ['filename', 'filesize', 'updatedAt'],
    description: 'Private PDFs for the family shelf (/estante). Never part of the public catalogue.',
  },
  access: shelfAccess,
  // No `mimeTypes` allow-list on purpose: with one, Payload downloads the WHOLE file back from Blob
  // after a client upload to validate it, which defeats uploading big PDFs from the browser.
  // The type is enforced by guardShelfPdf (declared) and verifyClientUpload (real bytes).
  upload: { staticDir: SHELF_PDF_DIR, pasteURL: false },
  hooks: {
    beforeOperation: [guardShelfPdf, guardSize(MAX_SHELF_PDF_BYTES), guardShelfStorage],
    afterChange: [verifyClientUpload],
  },
  fields: [{ name: 'description', type: 'text', label: 'Description' }],
};

export const ShelfCovers: CollectionConfig = {
  slug: 'shelf-covers',
  labels: { singular: 'Shelf cover', plural: 'Shelf covers' },
  admin: {
    group: GROUP,
    useAsTitle: 'alt',
    defaultColumns: ['filename', 'alt', 'updatedAt'],
    description: 'Private covers for the family shelf. No licence needed: they are never published.',
  },
  access: shelfAccess,
  upload: {
    staticDir: SHELF_COVERS_DIR,
    mimeTypes: mimeTypesFor(['jpeg', 'png', 'webp']),
    pasteURL: false,
    focalPoint: false,
    crop: false,
    // The list shows the 400 px copy (2x for dense screens); the book page shows the original.
    imageSizes: [{ name: 'card', width: 400 }],
    adminThumbnail: 'card',
  },
  hooks: {
    beforeOperation: [guardUpload(['jpeg', 'png', 'webp']), guardSize(MAX_SHELF_COVER_BYTES), guardShelfStorage],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      label: 'Alternative text (in Portuguese)',
      required: true,
      admin: { description: 'Describe the cover for screen-reader users. E.g. “Capa azul de Os Maias”.' },
    },
  ],
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ShelfBooks: CollectionConfig = {
  slug: 'shelf-books',
  labels: { singular: 'Shelf book', plural: 'Shelf books' },
  admin: {
    group: GROUP,
    useAsTitle: 'title',
    defaultColumns: ['title', 'authors', 'year', 'language'],
    description: 'Books of the family shelf, visible at /estante to the owner and the reader accounts only.',
  },
  access: shelfAccess,
  hooks: {
    beforeValidate: [
      // The slug is the page address (/estante/[slug]): made once from the title and then kept,
      // so a retitled book keeps its link. A clash gets -2, -3…
      async ({ data, originalDoc, req }) => {
        if (!data || data.slug || originalDoc?.slug) return data;
        const base = slugify(String(data.title ?? '')) || 'livro';
        let slug = base;
        for (let n = 2; ; n++) {
          const taken = await req.payload.count({
            collection: 'shelf-books',
            where: { slug: { equals: slug } },
            overrideAccess: true,
            req,
          });
          if (taken.totalDocs === 0) break;
          slug = `${base}-${n}`;
        }
        data.slug = slug;
        return data;
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', label: 'Title', required: true },
    { name: 'subtitle', type: 'text', label: 'Subtitle' },
    {
      // One entry per person (a list, not "A, B"): names such as "Saramago, José" contain commas.
      name: 'authors',
      type: 'text',
      hasMany: true,
      label: 'Authors',
      admin: { description: 'Type a name and press Enter; one entry per author, in the order shown on the site.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'year', type: 'number', label: 'Year', validate: YEAR },
        { name: 'language', type: 'select', label: 'Language', options: LANGUAGES },
        { name: 'publisher', type: 'text', label: 'Publisher' },
      ],
    },
    {
      name: 'subjects',
      type: 'text',
      hasMany: true,
      label: 'Subjects',
      admin: { description: 'Free tags, e.g. “romance”, “história”. Type and press Enter.' },
    },
    { name: 'description', type: 'textarea', label: 'Description' },
    {
      name: 'cover',
      type: 'upload',
      relationTo: 'shelf-covers',
      label: 'Cover image',
      admin: { description: 'Optional. Without one the site draws a typographic cover.' },
    },
    { name: 'file', type: 'upload', relationTo: 'shelf-files', label: 'PDF file' },
    {
      // Hidden, filled in from the title by the hook above (like persons.slug).
      name: 'slug',
      type: 'text',
      label: 'Slug (URL)',
      required: true,
      unique: true,
      index: true,
      admin: { hidden: true },
      validate: (v: unknown) => (typeof v === 'string' && SLUG.test(v) ? true : 'Use only a-z, 0-9 and hyphens.'),
    },
  ],
};
