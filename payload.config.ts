import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sqliteAdapter } from '@payloadcms/db-sqlite';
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
  Users,
  Works,
} from './cms/collections';

const dirname = path.dirname(fileURLToPath(import.meta.url));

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
function trustedOrigins(siteUrl = process.env.SITE_URL): string[] {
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
  serverURL: process.env.SITE_URL,
  // Resizes cover images (the thumbnail and card sizes of the Covers collection).
  sharp,
  secret,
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
  collections: [Editions, Items, Files, Covers, Works, Persons, Subjects, Themes, Libraries, Municipalities, Districts, Users],
  globals: [MostViewed],
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URI ?? 'file:./db/payload.sqlite' },
    migrationDir: path.resolve(dirname, 'migrations'),
    push: false, // schema changes go through migrations/ (npm run setup)
  }),
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  graphQL: { disable: true },
  telemetry: false,
});
