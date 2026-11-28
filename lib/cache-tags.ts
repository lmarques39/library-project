// Cache tags of the catalogue (lib/data.ts reads, cms/revalidate.ts invalidates).
// One tag per CMS collection or global: editing a holding only refetches the
// holdings, not all twelve collections.
export const catalogueTag = (slug: string) => `catalogue:${slug}`;
