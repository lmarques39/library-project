import 'server-only';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { PDF_DIR } from '@/cms/collections';
import { blobPdfUrl } from '@/lib/blob';

const text = (body: string, status: number, extra: Record<string, string> = {}) =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });

export const notAvailable = () => text('Este PDF não está disponível para descarregar.', 404);

/**
 * `attachment` with an ASCII fallback name and the exact UTF-8 name (RFC 6266 /
 * RFC 5987), so accented titles survive and no header injection is possible.
 */
export function contentDisposition(name: string): string {
  const fallback =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|-+$/g, '') || 'documento.pdf';
  const encoded = encodeURIComponent(name.replace(/[\r\n"\\]/g, '')).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * Streams a stored PDF as an attachment (or, with Vercel Blob, redirects to it). The stored name never escapes the
 * PDF folder. HEAD gets the same headers without the body.
 *
 * Caching: the response may be kept by the browser only (`private`) and must
 * be revalidated each time (`no-cache` + ETag), because a holding's rights or
 * file can change in the CMS at any moment.
 */
export async function pdfResponse(storedName: string, downloadName: string, req?: Request): Promise<Response> {
  // On Vercel the PDFs live in Blob. A function response is capped at 4.5 MB,
  // so instead of streaming we redirect to the file's (unguessable) Blob URL;
  // the caller has already checked access and rights.
  const remote = blobPdfUrl(storedName);
  if (remote) {
    return new Response(null, {
      status: 302,
      headers: { Location: remote, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }
  const file = path.resolve(PDF_DIR, path.basename(storedName));
  if (!file.startsWith(PDF_DIR + path.sep)) return text('Pedido inválido.', 400);
  let info;
  try {
    info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
  } catch {
    return text('O ficheiro não foi encontrado no servidor.', 404);
  }
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/pdf',
    'Content-Disposition': contentDisposition(downloadName),
    'Cache-Control': 'private, no-cache',
    ETag: etag,
    'Last-Modified': info.mtime.toUTCString(),
    'X-Content-Type-Options': 'nosniff',
  };
  if (req?.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  headers['Content-Length'] = String(info.size);
  if (req?.method === 'HEAD') return new Response(null, { headers });
  let body: Buffer;
  try {
    body = await readFile(file);
  } catch {
    return text('O ficheiro não foi encontrado no servidor.', 404);
  }
  return new Response(new Uint8Array(body), { headers });
}
