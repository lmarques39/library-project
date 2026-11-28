// Suggestions for the search combobox: titles and author names that match
// every typed word (prefix match, accent- and case-insensitive).
import type { SearchIndex } from './schemas';
import { normalize } from './search';

export interface Suggestion {
  id: string;
  value: string;
  kind: 'Título' | 'Autor';
  detail?: string;
  lang?: string;
}

interface Entry extends Suggestion {
  tokens: string[];
  norm: string;
}

const tokens = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);

export function buildSuggester(index: SearchIndex) {
  const entries: Entry[] = [];
  const seen = new Set<string>();
  for (const d of index.docs) {
    const key = `t:${normalize(d.title)}`;
    if (!seen.has(key)) {
      seen.add(key);
      entries.push({
        id: key,
        value: d.title,
        kind: 'Título',
        detail: d.authors.split(';')[0],
        lang: d.lang === 'pt' ? undefined : d.lang,
        tokens: tokens(d.title),
        norm: normalize(d.title),
      });
    }
    for (const a of d.authors.split(';').map((x) => x.trim())) {
      const akey = `a:${normalize(a)}`;
      if (a && !seen.has(akey)) {
        seen.add(akey);
        entries.push({ id: akey, value: a, kind: 'Autor', tokens: tokens(a), norm: normalize(a) });
      }
    }
  }

  return function suggest(query: string, limit = 8): Suggestion[] {
    const q = tokens(query);
    if (q.length === 0 || normalize(query).trim().length < 2) return [];
    const qText = normalize(query).trim();
    return entries
      .filter((e) => q.every((t) => e.tokens.some((et) => et.startsWith(t))))
      .map((e) => ({ e, rank: (e.norm.startsWith(qText) ? 0 : 1) + (e.kind === 'Autor' ? 0 : 0.5) }))
      .sort((a, b) => a.rank - b.rank || a.e.value.length - b.e.value.length)
      .slice(0, limit)
      .map(({ e }) => ({ id: e.id, value: e.value, kind: e.kind, detail: e.detail, lang: e.lang }));
  };
}
