import { getDownload } from '@/lib/data';
import { notAvailable, pdfResponse } from '@/lib/pdf-response';

// Always evaluated per request: rights and files can change in /admin.
export const dynamic = 'force-dynamic';
// A lookup plus a redirect or a short stream: fail fast instead of holding a function open.
export const maxDuration = 15;

/**
 * A holding's PDF: only if it is marked "PDF download", the work is in the
 * public domain and a file is attached (lib/data.ts isDownloadable).
 */
export async function GET(req: Request, { params }: { params: Promise<{ item: string }> }) {
  const dl = await getDownload((await params).item);
  if (!dl) return notAvailable();
  return pdfResponse(dl.filename, `${dl.edition.slug}-texto-integral.pdf`, req);
}

// HEAD: same checks and headers, no body. Every other method gets 405 from Next.
export const HEAD = GET;
