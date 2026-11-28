import { getWorkDownload } from '@/lib/data';
import { slugify } from '@/lib/slug';
import { notAvailable, pdfResponse } from '@/lib/pdf-response';

export const dynamic = 'force-dynamic';

/** The complete public-domain text of a work (e.g. for an edition that is a protected translation). */
export async function GET(req: Request, { params }: { params: Promise<{ work: string }> }) {
  const dl = await getWorkDownload((await params).work);
  if (!dl) return notAvailable();
  return pdfResponse(dl.filename, `${slugify(dl.work.title)}-texto-integral.pdf`, req);
}

// HEAD: same checks and headers, no body. Every other method gets 405 from Next.
export const HEAD = GET;
