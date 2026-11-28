import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { SHELF_COVERS_DIR } from '@/cms/shelf';
import { blobShelfUrl } from '@/lib/blob';
import { getShelfCoverDoc } from '@/lib/shelf';
import { getShelfUser } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const notFound = () =>
  new Response('Imagem não encontrada.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });

/**
 * A shelf cover, only for the owner and the family readers (404 for anyone else). The browser may
 * keep it for an hour but no shared cache (the CDN) may: `private`. `?tamanho=card` is the small copy used in the list.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getShelfUser();
  const raw = (await params).id;
  if (!user || !/^\d{1,9}$/.test(raw)) return notFound();
  const doc = await getShelfCoverDoc(user, Number(raw));
  const small = new URL(req.url).searchParams.get('tamanho') === 'card' ? doc?.sizes?.card?.filename : null;
  const stored = small || doc?.filename;
  if (!doc || !stored) return notFound();
  const name = path.basename(stored);
  const type = TYPES[path.extname(name).toLowerCase()];
  if (!type || name.startsWith('.')) return notFound();

  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  const head = req.method === 'HEAD';

  const remote = blobShelfUrl('covers', { filename: name, prefix: doc.prefix, _objectKey: doc._objectKey });
  if (remote) {
    let upstream: Response;
    try {
      upstream = await fetch(remote, { method: head ? 'HEAD' : 'GET' });
    } catch {
      return notFound();
    }
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return notFound();
    }
    const length = upstream.headers.get('content-length');
    if (length) headers['Content-Length'] = length;
    return new Response(head ? null : upstream.body, { headers });
  }

  const file = path.resolve(SHELF_COVERS_DIR, name);
  if (!file.startsWith(SHELF_COVERS_DIR + path.sep)) return notFound();
  let info;
  try {
    info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
  } catch {
    return notFound();
  }
  headers['Content-Length'] = String(info.size);
  if (head) return new Response(null, { headers });
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>, { headers });
}

export const HEAD = GET;
