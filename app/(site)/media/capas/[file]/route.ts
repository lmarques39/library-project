import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { COVERS_DIR } from '@/cms/collections';
import { blobCoverUrl } from '@/lib/blob';

// Covers are served by the site itself (never from a public Blob URL, which is permanent and
// could be hotlinked). The names carry a random suffix in Blob, so the response is immutable
// and Vercel's CDN keeps it: the store is read about once per region.
export const maxDuration = 15;

const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const text = (body: string, status: number) =>
  new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const raw = (await params).file;
  const name = path.basename(raw);
  const type = TYPES[path.extname(name).toLowerCase()];
  // Only plain file names with an image extension (no separators, no dot-files).
  if (name !== raw || !type || name.startsWith('.') || /[\\/\0]/.test(name)) return text('Imagem não encontrada.', 404);
  const headers: Record<string, string> = {
    'Content-Type': type,
    // s-maxage: Vercel's CDN only keeps a function response when told to (max-age alone is for browsers).
    'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  const head = req.method === 'HEAD';

  const remote = blobCoverUrl(name);
  if (remote) {
    let upstream: Response;
    try {
      upstream = await fetch(remote, { method: head ? 'HEAD' : 'GET' });
    } catch {
      return text('Imagem indisponível.', 502);
    }
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return text('Imagem não encontrada.', 404);
    }
    const length = upstream.headers.get('content-length');
    if (length) headers['Content-Length'] = length;
    return new Response(head ? null : upstream.body, { headers });
  }

  const file = path.resolve(COVERS_DIR, name);
  if (!file.startsWith(COVERS_DIR + path.sep)) return text('Pedido inválido.', 400);
  let info;
  try {
    info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
  } catch {
    return text('Imagem não encontrada.', 404);
  }
  headers['Content-Length'] = String(info.size);
  if (head) return new Response(null, { headers });
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>, { headers });
}

export const HEAD = GET;
