// Vercel Blob storage for uploads (PDFs and covers) when the site runs on
// Vercel. Locally, without BLOB_READ_WRITE_TOKEN, uploads stay on disk
// (media/), so development and the tests work offline.
//
// Server code only. The token is a non-NEXT_PUBLIC variable, so it never
// reaches the browser bundle; no 'server-only' import here because
// payload.config.ts (also loaded by the Payload CLI) uses BLOB_PREFIX.

/** Folder (key prefix) of each upload collection inside the Blob store. */
export const BLOB_PREFIX = {
  files: 'pdfs',
  covers: 'covers',
  // Private family shelf (separate collections, see cms/shelf.ts).
  shelfFiles: 'shelf/pdfs',
  shelfCovers: 'shelf/covers',
} as const;

/** The store's public base URL, derived from the token exactly like @payloadcms/storage-vercel-blob does. */
export function blobBaseUrl(token = process.env.BLOB_READ_WRITE_TOKEN): string | null {
  if (!token) return null;
  if (process.env.STORAGE_VERCEL_BLOB_BASE_URL) return process.env.STORAGE_VERCEL_BLOB_BASE_URL.replace(/\/+$/, '');
  const storeId = token.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1]?.toLowerCase();
  return storeId ? `https://${storeId}.public.blob.vercel-storage.com` : null;
}

/**
 * Storage URL of a stored PDF in Blob. Server-side only: the site never hands this URL out
 * (it is permanent and could be hotlinked), it streams the file itself (lib/pdf-response.ts).
 */
export function blobPdfUrl(storedName: string): string | null {
  const base = blobBaseUrl();
  if (!base) return null;
  const name = storedName.split('/').pop() ?? storedName;
  return `${base}/${BLOB_PREFIX.files}/${encodeURIComponent(name)}`;
}

/** Storage URL of a cover image in Blob (server-side only, see blobPdfUrl). */
export function blobCoverUrl(storedName: string): string | null {
  const base = blobBaseUrl();
  if (!base) return null;
  const name = storedName.split('/').pop() ?? storedName;
  return `${base}/${BLOB_PREFIX.covers}/${encodeURIComponent(name)}`;
}

/** What the storage plugin keeps about an upload: the collection prefix, a per-upload folder (client uploads) and the file name. */
export interface StoredUpload {
  filename: string;
  prefix?: string | null;
  _objectKey?: string | null;
}

/**
 * Storage URL of a shelf file in Blob (server-side only, never handed to a visitor). A client upload
 * lives in `<prefix>/<random uuid>/<name>`; a server upload in `<prefix>/<name>` (the name carries a
 * random suffix). Both are rebuilt from what the plugin stored on the document.
 */
export function blobShelfUrl(kind: 'files' | 'covers', doc: StoredUpload, filename = doc.filename): string | null {
  const base = blobBaseUrl();
  if (!base) return null;
  const fallback = kind === 'files' ? BLOB_PREFIX.shelfFiles : BLOB_PREFIX.shelfCovers;
  const folder = [doc.prefix || fallback, doc._objectKey].filter(Boolean).join('/');
  return `${base}/${folder}/${encodeURIComponent(filename.split('/').pop() ?? filename)}`;
}
