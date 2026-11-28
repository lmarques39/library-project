import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload';
import { revalidatePath } from 'next/cache';

/**
 * Content changed in /admin → mark every public page (and the search index
 * route) stale. Next regenerates each page on its next visit. Outside a Next
 * request (e.g. the seed script) there is nothing to revalidate.
 */
function revalidateSite() {
  try {
    revalidatePath('/', 'layout');
  } catch {
    /* not running inside Next (seed/CLI) */
  }
}

export const afterChangeRevalidate: CollectionAfterChangeHook = ({ doc, context }) => {
  if (!context.skipRevalidate) revalidateSite();
  return doc;
};
export const afterDeleteRevalidate: CollectionAfterDeleteHook = ({ doc, context }) => {
  if (!context.skipRevalidate) revalidateSite();
  return doc;
};
export const globalAfterChangeRevalidate: GlobalAfterChangeHook = ({ doc, context }) => {
  if (!context.skipRevalidate) revalidateSite();
  return doc;
};

export const revalidateHooks = {
  afterChange: [afterChangeRevalidate],
  afterDelete: [afterDeleteRevalidate],
};
