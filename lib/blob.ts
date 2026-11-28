// Vercel Blob storage for uploads (PDFs and covers) when the site runs on
// Vercel. Locally, without BLOB_READ_WRITE_TOKEN, uploads stay on disk
// (media/), so development and the tests work offline.
//
// Server code only. The token is a non-NEXT_PUBLIC variable, so it never
// reaches the browser bundle; no 'server-only' import here because
// payload.config.ts (also loaded by the Payload CLI) uses BLOB_PREFIX.

/** Folder (key prefix) of each upload collection inside the Blob store. */
export const BLOB_PREFIX = { files: 'pdfs', covers: 'covers' } as const;

/** The store's public base URL, derived from the token exactly like @payloadcms/storage-vercel-blob does. */
export function blobBaseUrl(token = process.env.BLOB_READ_WRITE_TOKEN): string | null {
  if (!token) return null;
  if (process.env.STORAGE_VERCEL_BLOB_BASE_URL) return process.env.STORAGE_VERCEL_BLOB_BASE_URL.replace(/\/+$/, '');
  const storeId = token.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1]?.toLowerCase();
  return storeId ? `https://${storeId}.public.blob.vercel-storage.com` : null;
}

/**
 * Download URL of a stored PDF in Blob (`?download=1` makes Blob answer with
 * `Content-Disposition: attachment`). File names carry a random suffix, so the
 * URL cannot be guessed: it is only handed out after the rights check.
 */
export function blobPdfUrl(storedName: string): string | null {
  const base = blobBaseUrl();
  if (!base) return null;
  const name = storedName.split('/').pop() ?? storedName;
  return `${base}/${BLOB_PREFIX.files}/${encodeURIComponent(name)}?download=1`;
}
