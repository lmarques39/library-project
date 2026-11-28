import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload';
import { revalidatePath, revalidateTag } from 'next/cache';
import { after } from 'next/server';
import { catalogueTag } from '../lib/cache-tags';

/** Errors that only mean "this is not running inside a Next request" (seed, CLI). */
const outsideNext = (e: unknown) => /outside a request scope|static generation store missing/i.test(String((e as Error)?.message));

function expire(tag: string) {
  try {
    // Data cache: only the edited collection is read again from the database
    // ({ expire: 0 }: no stale-while-revalidate); the others stay cached.
    revalidateTag(tag, { expire: 0 });
    // Page cache: the prerendered pages do not all carry the tags (at build the
    // catalogue is read once per worker and reused, so only the first page each
    // worker renders records them). Every page shows catalogue data, so the
    // whole site is marked stale; regenerating a page then costs one DB read
    // for the edited collection only.
    revalidatePath('/', 'layout');
  } catch (e) {
    if (!outsideNext(e)) console.error(`[revalidate] ${tag}:`, e);
  }
}

/**
 * Content changed in /admin → expire the cache tag of that collection. The
 * catalogue reads (lib/data.ts) and every page or data route built from them
 * carry the tag, so Next regenerates them on their next visit.
 *
 * It runs in `after()`: Payload's afterChange/afterDelete hooks fire *before* the
 * transaction commits, and a regeneration that started before the commit could
 * read the old rows and cache them again. `after()` runs once the response has
 * been sent, i.e. after the commit. Outside a Next request (seed script, CLI)
 * there is nothing to revalidate and `after()` throws, which is ignored.
 */
function revalidateCollection(slug: string) {
  try {
    after(() => expire(catalogueTag(slug)));
  } catch (e) {
    if (!outsideNext(e)) console.error(`[revalidate] ${slug}:`, e);
  }
}

export const afterChangeRevalidate: CollectionAfterChangeHook = ({ doc, context, collection }) => {
  if (!context.skipRevalidate) revalidateCollection(collection.slug);
  return doc;
};
export const afterDeleteRevalidate: CollectionAfterDeleteHook = ({ doc, context, collection }) => {
  if (!context.skipRevalidate) revalidateCollection(collection.slug);
  return doc;
};
export const globalAfterChangeRevalidate: GlobalAfterChangeHook = ({ doc, context, global }) => {
  if (!context.skipRevalidate) revalidateCollection(global.slug);
  return doc;
};

export const revalidateHooks = {
  afterChange: [afterChangeRevalidate],
  afterDelete: [afterDeleteRevalidate],
};
