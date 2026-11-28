// Deletes the LOCAL SQLite database and uploaded PDFs and cover copies (development only).
import { mkdirSync, rmSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

// Never against a remote database (Turso) or Blob storage: those hold production data.
try { loadEnvFile('.env'); } catch { /* no .env: defaults are local */ }
const uri = process.env.DATABASE_URI ?? 'file:./db/payload.sqlite';
if (!uri.startsWith('file:') || process.env.BLOB_READ_WRITE_TOKEN) {
  console.error('db:reset recusado: DATABASE_URI não é um ficheiro local ou BLOB_READ_WRITE_TOKEN está definido.');
  process.exit(1);
}
rmSync('db', { recursive: true, force: true });
rmSync('media/pdfs', { recursive: true, force: true });
rmSync('media/cover-files', { recursive: true, force: true });
mkdirSync('db', { recursive: true });
mkdirSync('media/pdfs', { recursive: true });
mkdirSync('media/cover-files', { recursive: true });
console.log('Base de dados local e PDF apagados.');
