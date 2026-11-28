import { SHELF_PDF_DIR } from '@/cms/shelf';
import { blobShelfUrl } from '@/lib/blob';
import { pdfResponse } from '@/lib/pdf-response';
import { getShelfFileDoc, shelfDownloadName } from '@/lib/shelf';
import { getShelfUser } from '@/lib/session';

// Per request: it depends on the session cookie, and a private file must never be cached.
export const dynamic = 'force-dynamic';
// A private PDF streams through the function (it is not a public URL); allow time for a big scan.
export const maxDuration = 60;

const notFound = () =>
  new Response('Ficheiro não encontrado.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });

/**
 * A shelf PDF, only for the owner and the family readers. Anyone else (no session, wrong role,
 * unknown id) gets the same 404, so the route does not reveal what exists. It counts towards the
 * monthly download budget like any other download (lib/pdf-response.ts).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getShelfUser();
  const raw = (await params).id;
  if (!user || !/^\d{1,9}$/.test(raw)) return notFound();
  const doc = await getShelfFileDoc(user, Number(raw));
  if (!doc?.filename) return notFound();
  return pdfResponse(doc.filename, await shelfDownloadName(user, doc), req, {
    dir: SHELF_PDF_DIR,
    remote: blobShelfUrl('files', { filename: doc.filename, prefix: doc.prefix, _objectKey: doc._objectKey }),
    cacheControl: 'private, no-store',
  });
}

// HEAD: same checks and headers, no body.
export const HEAD = GET;
