import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sqliteAdapter } from '@payloadcms/db-sqlite';
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob';
import { en } from '@payloadcms/translations/languages/en';
import { buildConfig } from 'payload';
import sharp from 'sharp';
import {
  Covers,
  Districts,
  Editions,
  Files,
  Items,
  Libraries,
  MostViewed,
  Municipalities,
  Persons,
  Subjects,
  Themes,
  Usage,
  Users,
  Works,
} from './cms/collections';
import { isAdmin } from './cms/access';
import { ShelfBooks, ShelfCovers, ShelfFiles, shelfStorageLimitBytes, storedBytes } from './cms/shelf';
import { BLOB_PREFIX } from './lib/blob';
import { siteUrl as resolveSiteUrl } from './lib/site-url';

const dirname = path.dirname(fileURLToPath(import.meta.url));

// On Vercel there is no persistent disk: a local SQLite file would be empty and lost.
if (process.env.VERCEL && !process.env.DATABASE_URI?.startsWith('libsql://')) {
  throw new Error('On Vercel, DATABASE_URI must be a Turso URL (libsql://…) with DATABASE_AUTH_TOKEN.');
}

// The secret signs login tokens and cookies: refuse to start with a missing or weak one.
const secret = process.env.PAYLOAD_SECRET;
if (!secret) throw new Error('PAYLOAD_SECRET is missing. Run `npm run setup` to create .env.');
if (secret.length < 32) {
  const msg = 'PAYLOAD_SECRET is too short (at least 32 characters; `npm run setup` generates 64).';
  if (process.env.NODE_ENV === 'production') throw new Error(msg);
  console.warn(`Warning: ${msg}`);
}

/**
 * Origins allowed to call the REST API with credentials (CORS) and to use the
 * auth cookie (CSRF): the site itself, plus the local dev (3000) and test
 * (4173) servers when the site runs on localhost.
 */
function trustedOrigins(siteUrl = resolveSiteUrl()): string[] {
  const origins = new Set<string>();
  try {
    if (siteUrl) origins.add(new URL(siteUrl).origin);
  } catch {
    throw new Error(`SITE_URL is not a valid URL: ${siteUrl}`);
  }
  const local = !siteUrl || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(siteUrl).origin);
  if (local) for (const port of [3000, 4173]) origins.add(`http://localhost:${port}`);
  return [...origins];
}
const origins = trustedOrigins();

export default buildConfig({
  serverURL: resolveSiteUrl(),
  // Resizes cover images (the thumbnail and card sizes of the Covers collection).
  sharp,
  secret,
  // The public site reads through the Local API; these limits only bound what staff (REST/admin) can ask for.
  maxDepth: 3,
  defaultDepth: 1,
  cors: origins,
  csrf: origins,
  // PDFs are a few MB (the largest is ~6 MB); anything above 60 MB is refused with 413.
  upload: {
    limits: { fileSize: 60 * 1024 * 1024 },
    requestSizeLimit: 61 * 1024 * 1024,
    abortOnLimit: true,
  },
  admin: {
    user: Users.slug,
    // No Gravatar: it would send a hash of each staff email to a third party (and CSP blocks it).
    avatar: 'default',
    meta: { titleSuffix: ' – Admin · Biblioteca Geral da Tuga' },
    importMap: { baseDir: dirname },
  },
  // Admin UI in English; the public site is pt-PT.
  i18n: { supportedLanguages: { en }, fallbackLanguage: 'en' },
  collections: [Editions, Items, Files, Covers, Works, Persons, Subjects, Themes, Libraries, Municipalities, Districts, Users, ShelfBooks, ShelfFiles, ShelfCovers],
  globals: [MostViewed, Usage],
  db: sqliteAdapter({
    // Local: a SQLite file. Production (Vercel): Turso/libSQL, `libsql://…` plus an auth token.
    client: {
      url: process.env.DATABASE_URI ?? 'file:./db/payload.sqlite',
      authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
    },
    migrationDir: path.resolve(dirname, 'migrations'),
    push: false, // schema changes go through migrations/ (npm run setup)
  }),
  plugins: [
    // On Vercel the disk is read-only and not shared, so uploads go to Vercel Blob.
    // Without BLOB_READ_WRITE_TOKEN (local dev, tests) the plugin is off and
    // files stay in media/. `alwaysInsertFields` keeps the DB schema (the
    // `prefix` column) identical in both modes, so one set of migrations fits both.
    vercelBlobStorage({
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      token: process.env.BLOB_READ_WRITE_TOKEN,
      alwaysInsertFields: true,
      // Unguessable file URLs: PDFs are only handed out after the rights check.
      addRandomSuffix: true,
      // Uploads pass through the server so cms/upload-guards.ts can check the
      // real bytes. On Vercel that caps an /admin upload at 4.5 MB.
      clientUploads: false,
      collections: {
        files: { prefix: BLOB_PREFIX.files },
        covers: { prefix: BLOB_PREFIX.covers },
        'shelf-covers': { prefix: BLOB_PREFIX.shelfCovers },
      },
    }),
    // Second instance, only for the family shelf's PDFs: `clientUploads` is a plugin-wide option, so
    // it needs its own instance (the plugin supports several, each with its own upload endpoint).
    // The browser sends the file straight to Blob (a personal PDF is often over the 4.5 MB request
    // limit of a Vercel function). The server then never sees the bytes at upload time: the type
    // is checked afterwards (cms/shelf.ts verifyClientUpload) and the storage limit up front.
    vercelBlobStorage({
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      token: process.env.BLOB_READ_WRITE_TOKEN,
      alwaysInsertFields: true,
      addRandomSuffix: true,
      clientUploads: {
        // Only the owner, and only while there is room left in the store.
        access: async ({ req }) => isAdmin(req) && (await storedBytes(req)) < shelfStorageLimitBytes(),
      },
      collections: { 'shelf-files': { prefix: BLOB_PREFIX.shelfFiles } },
    }),
  ],
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  graphQL: { disable: true },
  telemetry: false,
});
