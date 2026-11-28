import 'server-only';
import { getPayload } from 'payload';
import config from '@payload-config';
import { applyDownload, budgetBytes } from './budget-core';

/**
 * Monthly download budget: the only real cap on the Vercel Hobby plan, where going over a
 * free limit blocks the feature for ~30 days. One read and one write per download; a race
 * between two simultaneous downloads may overshoot by a file, which is acceptable.
 * Returns false when this download would exceed DOWNLOAD_BUDGET_MB.
 */
export async function checkAndCount(bytes: number): Promise<boolean> {
  try {
    const payload = await getPayload({ config });
    const stored = await payload.findGlobal({ slug: 'usage', depth: 0, overrideAccess: true });
    const { allowed, next } = applyDownload(stored, bytes, budgetBytes());
    if (!allowed) return false;
    await payload.updateGlobal({
      slug: 'usage',
      data: next,
      depth: 0,
      overrideAccess: true,
      context: { skipRevalidate: true },
    });
    return true;
  } catch (error) {
    // A counter failure must not take the downloads down with it.
    console.error('download budget check failed', error);
    return true;
  }
}
