'use client';

import type { SearchIndex } from '@/lib/schemas';

export const INDEX_URL = '/dados/pesquisa.json';

let loading: Promise<SearchIndex | null> | null = null;

/** Fetches the search index once per page load (shared by results and suggestions). */
export function loadIndex(): Promise<SearchIndex | null> {
  loading ??= fetch(INDEX_URL)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<SearchIndex>; // typed, not parsed: the server builds it from typed data (lib/data.ts)
    })
    .catch(() => {
      loading = null; // allow a retry later
      return null;
    });
  return loading;
}
