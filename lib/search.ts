// Search contract (PLAN.md §6). Phase 1 ships an in-memory engine over the
// static JSON index; Milestone 2 adds a Pagefind engine behind the same
// `SearchEngine` interface. Client-safe: no server-only imports here.
import type { SearchDoc, SearchIndex } from './schemas';

export const FACET_KEYS = ['lingua', 'periodo', 'assunto', 'distrito', 'acesso'] as const;
export type FacetKey = (typeof FACET_KEYS)[number];

export const FACET_LEGENDS: Record<FacetKey | 'municipio', string> = {
  lingua: 'Língua',
  periodo: 'Data da edição',
  assunto: 'Assunto',
  distrito: 'Distrito ou região',
  acesso: 'Acesso',
  municipio: 'Município',
};

export const SORTS = [
  { value: 'relevancia', label: 'Relevância' },
  { value: 'titulo', label: 'Título (A–Z)' },
  { value: 'autor', label: 'Autor (A–Z)' },
  { value: 'recentes', label: 'Ano (mais recentes primeiro)' },
  { value: 'antigos', label: 'Ano (mais antigos primeiro)' },
] as const;
export type SortKey = (typeof SORTS)[number]['value'];

export const PAGE_SIZE = 20;

/** Field search from /pesquisa/avancada (all optional, combined with AND). */
export const FIELD_KEYS = ['titulo', 'autor', 'editor', 'local'] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];
export const FIELD_LABELS: Record<FieldKey | 'de' | 'ate', string> = {
  titulo: 'Título',
  autor: 'Autor',
  editor: 'Editor',
  local: 'Local de edição',
  de: 'Desde o ano',
  ate: 'Até ao ano',
};

export interface SearchQuery {
  q: string;
  fields: Record<FieldKey, string>;
  /** Edition year range; null = open. */
  yearFrom: number | null;
  yearTo: number | null;
  filters: Record<FacetKey, string[]>;
  municipio: string;
  /** null = default (relevance with a query, title without). */
  sort: SortKey | null;
  page: number;
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
  selected: boolean;
}

export interface MunicipalityOption extends FacetValue {
  district: string;
  districtLabel: string;
}

export interface SearchResult {
  total: number;
  page: number;
  pageCount: number;
  sort: SortKey;
  hits: SearchDoc[];
  facets: Record<FacetKey, FacetValue[]>;
  municipalities: MunicipalityOption[];
}

export interface SearchEngine {
  search(query: SearchQuery): SearchResult;
}

// ---------- URL <-> query ----------

export function emptyQuery(): SearchQuery {
  return {
    q: '',
    fields: { titulo: '', autor: '', editor: '', local: '' },
    yearFrom: null,
    yearTo: null,
    filters: { lingua: [], periodo: [], assunto: [], distrito: [], acesso: [] },
    municipio: '',
    sort: null,
    page: 1,
  };
}

export function parseQuery(params: URLSearchParams): SearchQuery {
  const query = emptyQuery();
  query.q = (params.get('q') ?? '').trim().slice(0, 200);
  for (const key of FIELD_KEYS) query.fields[key] = (params.get(key) ?? '').trim().slice(0, 200);
  query.yearFrom = parseYear(params.get('de'));
  query.yearTo = parseYear(params.get('ate'));
  for (const key of FACET_KEYS) {
    query.filters[key] = [...new Set(params.getAll(key).filter(Boolean))];
  }
  query.municipio = params.get('municipio') ?? '';
  const sort = params.get('ordem');
  query.sort = SORTS.some((s) => s.value === sort) ? (sort as SortKey) : null;
  const page = Number.parseInt(params.get('pagina') ?? '1', 10);
  query.page = Number.isFinite(page) && page > 0 ? page : 1;
  return query;
}

/** Accepts 1–4 digit years; anything else is ignored (validated on the form). */
export function parseYear(v: string | null): number | null {
  if (!v || !/^\d{1,4}$/.test(v.trim())) return null;
  return Number(v);
}

export function toSearchParams(query: SearchQuery): URLSearchParams {
  const p = new URLSearchParams();
  if (query.q) p.set('q', query.q);
  for (const key of FIELD_KEYS) if (query.fields[key]) p.set(key, query.fields[key]);
  if (query.yearFrom !== null) p.set('de', String(query.yearFrom));
  if (query.yearTo !== null) p.set('ate', String(query.yearTo));
  for (const key of FACET_KEYS) for (const v of query.filters[key]) p.append(key, v);
  if (query.municipio) p.set('municipio', query.municipio);
  if (query.sort) p.set('ordem', query.sort);
  if (query.page > 1) p.set('pagina', String(query.page));
  return p;
}

export function searchHref(query: SearchQuery): string {
  const qs = toSearchParams(query).toString();
  return qs ? `/pesquisa?${qs}` : '/pesquisa';
}

export function activeFilterCount(query: SearchQuery): number {
  return (
    FACET_KEYS.reduce((n, k) => n + query.filters[k].length, 0) +
    (query.municipio ? 1 : 0) +
    FIELD_KEYS.filter((k) => query.fields[k]).length +
    (query.yearFrom !== null ? 1 : 0) +
    (query.yearTo !== null ? 1 : 0)
  );
}

export function hasTextCriteria(query: SearchQuery): boolean {
  return Boolean(query.q) || FIELD_KEYS.some((k) => query.fields[k]);
}

// ---------- text normalisation ----------

/**
 * Case- and diacritic-insensitive form, also folding pre-1990 spellings
 * ("acção" → "ação", "óptimo" → "ótimo"). Applied to both the index and the
 * query, so any over-folding is symmetric and only widens matches.
 */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/c(?=[ct])|p(?=[ct])/g, '');
}

function tokenize(s: string): string[] {
  return normalize(s).split(/[^a-z0-9]+/).filter(Boolean);
}

// ---------- in-memory engine ----------

interface Prepared {
  doc: SearchDoc;
  fieldTokens: Record<FieldKey, string[]>;
  title: string[];
  titleText: string;
  authors: string[];
  other: string[];
}

function matchToken(tokens: string[], q: string): 0 | 1 | 2 {
  let best: 0 | 1 | 2 = 0;
  for (const t of tokens) {
    if (t === q) return 2;
    if (t.startsWith(q)) best = 1;
  }
  return best;
}

const facetField: Record<FacetKey, (d: SearchDoc) => readonly string[]> = {
  lingua: (d) => [d.lang],
  periodo: (d) => [d.period],
  assunto: (d) => d.subjects,
  distrito: (d) => d.districts,
  acesso: (d) => d.access,
};

export function createMemoryEngine(index: SearchIndex): SearchEngine {
  const subjectLabel = new Map(index.labels.assunto.map((o) => [o.value, o.label]));
  const districtLabel = new Map(index.labels.distrito.map((o) => [o.value, o.label]));
  const prepared: Prepared[] = index.docs.map((doc) => ({
    doc,
    fieldTokens: {
      titulo: tokenize(`${doc.title} ${doc.subtitle ?? ''}`),
      autor: tokenize(doc.authors),
      editor: tokenize(doc.publisher),
      local: tokenize(doc.place),
    },
    title: tokenize(doc.title),
    titleText: normalize(doc.title),
    authors: tokenize(doc.authors),
    other: tokenize(
      [doc.subtitle ?? '', doc.publisher, doc.place, doc.library, ...doc.subjects.map((s) => subjectLabel.get(s) ?? '')].join(' '),
    ),
  }));
  const collator = new Intl.Collator('pt', { sensitivity: 'base', numeric: true });

  function score(p: Prepared, qTokens: string[], qText: string): number {
    let total = 0;
    for (const qt of qTokens) {
      const t = matchToken(p.title, qt);
      const a = matchToken(p.authors, qt);
      const o = t || a ? 0 : matchToken(p.other, qt);
      if (!t && !a && !o) return 0;
      total += t * 6 + a * 3 + o;
    }
    if (p.titleText === qText) total += 30;
    else if (p.titleText.startsWith(qText)) total += 12;
    return total;
  }

  return {
    search(query) {
      const qTokens = tokenize(query.q);
      const qText = normalize(query.q).trim();
      const fieldQueries = FIELD_KEYS.map((k) => [k, tokenize(query.fields[k])] as const).filter(([, t]) => t.length);
      const hasText = qTokens.length > 0 || fieldQueries.length > 0;
      const sort: SortKey = query.sort ?? (hasText ? 'relevancia' : 'titulo');

      const selected = Object.fromEntries(FACET_KEYS.map((k) => [k, new Set(query.filters[k])])) as Record<
        FacetKey,
        Set<string>
      >;

      const counts = Object.fromEntries(FACET_KEYS.map((k) => [k, new Map<string, number>()])) as Record<
        FacetKey,
        Map<string, number>
      >;
      const muniCounts = new Map<string, number>();
      const hits: { doc: SearchDoc; score: number }[] = [];

      for (const p of prepared) {
        let s = qTokens.length ? score(p, qTokens, qText) : 1;
        if (!s) continue;
        const d = p.doc;
        // Field search: every word must prefix-match a word of that field.
        if (fieldQueries.some(([k, toks]) => !toks.every((t) => matchToken(p.fieldTokens[k], t)))) continue;
        if (fieldQueries.length) s += fieldQueries.length * 5;
        if (query.yearFrom !== null && d.year < query.yearFrom) continue;
        if (query.yearTo !== null && d.year > query.yearTo) continue;
        const passes = {} as Record<FacetKey, boolean>;
        let failed = 0;
        for (const k of FACET_KEYS) {
          const sel = selected[k];
          passes[k] = sel.size === 0 || facetField[k](d).some((v) => sel.has(v));
          if (!passes[k]) failed++;
        }
        const passesMuni = !query.municipio || d.municipalities.includes(query.municipio);
        if (!passesMuni) failed++;

        // Disjunctive facet counts: a value's count ignores its own facet.
        for (const k of FACET_KEYS) {
          if (failed - (passes[k] ? 0 : 1) > 0) continue;
          for (const v of facetField[k](d)) counts[k].set(v, (counts[k].get(v) ?? 0) + 1);
        }
        if (failed - (passesMuni ? 0 : 1) === 0) {
          for (const m of d.municipalities) muniCounts.set(m, (muniCounts.get(m) ?? 0) + 1);
        }
        if (failed === 0) hits.push({ doc: d, score: s });
      }

      const byTitle = (a: SearchDoc, b: SearchDoc) => collator.compare(a.title, b.title) || a.year - b.year;
      const comparators: Record<SortKey, (a: (typeof hits)[number], b: (typeof hits)[number]) => number> = {
        relevancia: (a, b) => b.score - a.score || byTitle(a.doc, b.doc),
        titulo: (a, b) => byTitle(a.doc, b.doc),
        autor: (a, b) => collator.compare(a.doc.authors, b.doc.authors) || byTitle(a.doc, b.doc),
        recentes: (a, b) => b.doc.year - a.doc.year || byTitle(a.doc, b.doc),
        antigos: (a, b) => a.doc.year - b.doc.year || byTitle(a.doc, b.doc),
      };
      hits.sort(comparators[sort]);

      const total = hits.length;
      const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const page = Math.min(Math.max(1, query.page), pageCount);

      const facets = Object.fromEntries(
        FACET_KEYS.map((k) => [
          k,
          index.labels[k].map((o) => ({
            value: o.value,
            label: o.label,
            count: counts[k].get(o.value) ?? 0,
            selected: selected[k].has(o.value),
          })),
        ]),
      ) as Record<FacetKey, FacetValue[]>;

      const districtFilter = selected.distrito;
      const municipalities = index.labels.municipio
        .filter((m) => districtFilter.size === 0 || districtFilter.has(m.district) || m.value === query.municipio)
        .map((m) => ({
          value: m.value,
          label: m.label,
          district: m.district,
          districtLabel: districtLabel.get(m.district) ?? '',
          count: muniCounts.get(m.value) ?? 0,
          selected: m.value === query.municipio,
        }));

      return {
        total,
        page,
        pageCount,
        sort,
        hits: hits.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((h) => h.doc),
        facets,
        municipalities,
      };
    },
  };
}
