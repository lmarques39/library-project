/**
 * Adds your own PDFs to the private family shelf (/estante) in one go, instead of one by one in /admin.
 *
 *   npm run shelf:import -- shelf-import/livros.json                       # local (.env: SQLite + media/)
 *   set -a; source .env.vercel-production; set +a
 *   npm run shelf:import -- shelf-import/livros.json                       # production (Turso + Blob)
 *
 * The manifest is a JSON list (see shelf-import.example.json). `file` is the path to the PDF on this
 * computer, absolute or relative to the manifest. No cover image is uploaded (it would only take Blob
 * space): the site draws a typographic cover with the title and the author. A real cover can still be
 * added later in /admin. Books whose title is already on the shelf are skipped, so the command can be
 * run again after adding entries.
 *
 * It runs on this computer through Payload's Local API, so the 4.5 MB limit of Vercel functions does not
 * apply. The shelf's own checks still do: real PDF bytes, 100 MB per file, the storage limit
 * (SHELF_STORAGE_LIMIT_MB). Keep the manifest out of git: shelf-import/ is gitignored.
 */
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { getPayload } from 'payload';
import { z } from 'zod';
import config from '@payload-config';

const Entry = z.object({
  file: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  authors: z.array(z.string().min(1)).optional(),
  year: z.number().int().optional(),
  language: z.enum(['pt', 'en', 'es', 'fr', 'it', 'la']).optional(),
  publisher: z.string().optional(),
  subjects: z.array(z.string().min(1)).optional(),
  description: z.string().optional(),
});

const manifestPath = process.argv.slice(2).find((a) => a.endsWith('.json')) ?? process.env.SHELF_MANIFEST;
if (!manifestPath) {
  console.error('Usage: npm run shelf:import -- <manifest.json>');
  process.exit(1);
}
const baseDir = path.dirname(path.resolve(manifestPath));
const entries = z.array(Entry).parse(JSON.parse(readFileSync(manifestPath, 'utf8')));
const resolve = (p: string) => (path.isAbsolute(p) ? p : path.resolve(baseDir, p));

const payload = await getPayload({ config });
const target = process.env.DATABASE_URI?.startsWith('libsql://') ? 'produção (Turso + Blob)' : 'local';
console.log(`Estante: ${entries.length} livro(s) no manifesto → ${target}`);

// A fresh context per call: the Blob plugin marks the context after an upload (see scripts/seed.ts).
const opts = () =>
  ({
    context: { skipRevalidate: true },
    overrideAccess: true,
    depth: 0,
  }) as const;
let added = 0;
for (const entry of entries) {
  const existing = await payload.count({
    collection: 'shelf-books',
    where: { title: { equals: entry.title } },
    overrideAccess: true,
  });
  if (existing.totalDocs > 0) {
    console.log(`· já existe: ${entry.title}`);
    continue;
  }
  const pdfPath = resolve(entry.file);
  const pdf = readFileSync(pdfPath);
  const file = await payload.create({
    collection: 'shelf-files',
    data: { description: entry.title },
    file: {
      data: pdf,
      mimetype: 'application/pdf',
      name: path.basename(pdfPath),
      size: statSync(pdfPath).size,
    },
    ...opts(),
  });

  const { title, subtitle, authors, year, language, publisher, subjects, description } = entry;
  const book = {
    title,
    subtitle,
    authors,
    year,
    language,
    publisher,
    subjects,
    description,
  };
  // slug '' : the collection's beforeValidate hook makes it from the title.
  await payload.create({
    collection: 'shelf-books',
    data: { ...book, slug: '', file: file.id },
    ...opts(),
  });
  added++;
  console.log(`✓ ${entry.title} (${(pdf.length / 1048576).toFixed(1)} MB)`);
}
console.log(`Feito: ${added} livro(s) acrescentado(s).`);
process.exit(0);
