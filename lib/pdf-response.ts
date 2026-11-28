import 'server-only';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { PDF_DIR } from '@/cms/collections';
import { blobPdfUrl } from '@/lib/blob';
import { checkAndCount } from '@/lib/budget';
import { secondsUntilNextMonth } from '@/lib/budget-core';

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

export const overBudget = () =>
  text('O limite mensal de descargas foi atingido. Tente novamente no próximo mês.', 503, {
    'Retry-After': String(secondsUntilNextMonth()),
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

/** Where a PDF lives and how its response may be cached (the public catalogue, or the private shelf). */
export interface PdfSource {
  /** Local folder (used when `remote` is null, i.e. without Blob). */
  dir: string;
  /** Blob URL, server side only. */
  remote: string | null;
  cacheControl: string;
}

/**
 * Streams a stored PDF as an attachment. On Vercel it is fetched from Blob and piped through
 * (streamed responses are not subject to the 4.5 MB function limit), so the permanent Blob URL
 * never reaches a visitor. The stored name never escapes the PDF folder. HEAD gets the same
 * headers without the body; HEAD and 304 do not count towards the monthly budget.
 *
 * Caching: the response may be kept by the browser only (`private`) and must
 * be revalidated each time (`no-cache` + ETag), because a holding's rights or
 * file can change in the CMS at any moment. The private shelf passes its own source: a different
 * folder and `private, no-store`.
 */
export async function pdfResponse(
  storedName: string,
  downloadName: string,
  req?: Request,
  source: PdfSource = { dir: PDF_DIR, remote: blobPdfUrl(storedName), cacheControl: 'private, no-cache' },
): Promise<Response> {
  const baseHeaders = (): Record<string, string> => ({
    'Content-Type': 'application/pdf',
    'Content-Disposition': contentDisposition(downloadName),
    'Cache-Control': source.cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  const head = req?.method === 'HEAD';
  const clientEtag = req?.headers.get('if-none-match') ?? null;

  const remote = source.remote;
  if (remote) {
    let upstream: Response;
    try {
      upstream = await fetch(remote, {
        method: head ? 'HEAD' : 'GET',
        headers: clientEtag ? { 'If-None-Match': clientEtag } : undefined,
        cache: 'no-store',
      });
    } catch {
      return text('O ficheiro não está disponível neste momento.', 502);
    }
    if (upstream.status !== 200 && upstream.status !== 304) {
      await upstream.body?.cancel();
      return text('O ficheiro não foi encontrado no servidor.', 404);
    }
    const headers = baseHeaders();
    const etag = upstream.headers.get('etag');
    const modified = upstream.headers.get('last-modified');
    const length = upstream.headers.get('content-length');
    if (etag) headers.ETag = etag;
    if (modified) headers['Last-Modified'] = modified;
    if (upstream.status === 304) return new Response(null, { status: 304, headers });
    if (length) headers['Content-Length'] = length;
    if (head) return new Response(null, { headers });
    if (!upstream.body || !(await checkAndCount(Number(length) || 0))) {
      await upstream.body?.cancel();
      return upstream.body ? overBudget() : text('O ficheiro não foi encontrado no servidor.', 404);
    }
    return new Response(upstream.body, { headers });
  }

  const file = path.resolve(source.dir, path.basename(storedName));
  if (!file.startsWith(source.dir + path.sep)) return text('Pedido inválido.', 400);
  let info;
  try {
    info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
  } catch {
    return text('O ficheiro não foi encontrado no servidor.', 404);
  }
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers = baseHeaders();
  headers.ETag = etag;
  headers['Last-Modified'] = info.mtime.toUTCString();
  if (clientEtag === etag) return new Response(null, { status: 304, headers });
  headers['Content-Length'] = String(info.size);
  if (head) return new Response(null, { headers });
  if (!(await checkAndCount(info.size))) return overBudget();
  const stream = createReadStream(file);
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { headers });
}
