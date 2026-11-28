import { buildSearchIndex } from '@/lib/data';

// Prerendered; regenerated after edits in /admin (cms/revalidate.ts).
export const dynamic = 'force-static';

export async function GET() {
  return Response.json(await buildSearchIndex());
}
