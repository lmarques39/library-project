// Deletes the LOCAL SQLite database and uploaded PDFs and cover copies (development only).
import { mkdirSync, rmSync } from 'node:fs';
rmSync('db', { recursive: true, force: true });
rmSync('media/pdfs', { recursive: true, force: true });
rmSync('media/cover-files', { recursive: true, force: true });
mkdirSync('db', { recursive: true });
mkdirSync('media/pdfs', { recursive: true });
mkdirSync('media/cover-files', { recursive: true });
console.log('Base de dados local e PDF apagados.');
