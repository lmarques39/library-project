'use client';

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { pageTitle } from '@/lib/labels';
import {
  activeFilterCount,
  hasTextCriteria,
  createMemoryEngine,
  emptyQuery,
  PAGE_SIZE,
  parseQuery,
  searchHref,
  SORTS,
  type FacetKey,
  type SearchEngine,
  type SearchQuery,
} from '@/lib/search';
import { SearchForm } from './SearchForm';
import { Facets } from './Facets';
import { ActiveFilters, type ChipTarget } from './ActiveFilters';
import { ResultList } from './ResultList';
import { Pagination } from './Pagination';
import { FiltersDrawer } from './FiltersDrawer';
import { loadIndex } from './searchIndex';
import { useDebounced, useMediaQuery } from './hooks';
import styles from './Search.module.css';

type Loaded = { engine: SearchEngine } | { error: true };
let enginePromise: Promise<Loaded> | null = null;

function loadEngine(): Promise<Loaded> {
  enginePromise ??= loadIndex().then((index) => {
    if (!index) {
      enginePromise = null; // retry on next render
      return { error: true } as const;
    }
    return { engine: createMemoryEngine(index) };
  });
  return enginePromise;
}

const fmt = new Intl.NumberFormat('pt-PT');

function countText(total: number): string {
  if (total === 0) return 'Nenhum resultado';
  return `${fmt.format(total)} ${total === 1 ? 'resultado' : 'resultados'}`;
}

function writeUrl(query: SearchQuery, mode: 'push' | 'replace') {
  // Next.js syncs useSearchParams with the native History API (in a transition).
  const url = searchHref(query);
  if (mode === 'push') window.history.pushState(null, '', url);
  else window.history.replaceState(null, '', url);
}

export function SearchApp() {
  // Must come first: during the static prerender this suspends to the fallback.
  const params = useSearchParams();
  const loaded = use(loadEngine());
  const urlQuery = useMemo(() => parseQuery(new URLSearchParams(params.toString())), [params]);

  // The query lives in local state so controls update synchronously in the
  // event that changed them (Next's URL sync is deferred). The URL is still
  // the source of truth: when it changes from outside (Back/Forward, links),
  // adopt it. Same-content updates are ignored.
  const [query, setQuery] = useState(urlQuery);
  const [seenUrl, setSeenUrl] = useState(() => searchHref(urlQuery));
  const urlKey = searchHref(urlQuery);
  if (urlKey !== seenUrl) {
    setSeenUrl(urlKey);
    if (urlKey !== searchHref(query)) setQuery(urlQuery);
  }

  const navigate = useCallback((next: SearchQuery, mode: 'push' | 'replace') => {
    setQuery(next);
    writeUrl(next, mode);
  }, []);

  if ('error' in loaded) {
    return (
      <div role="alert" className={styles.error}>
        <h2>Não foi possível carregar o catálogo</h2>
        <p>Verifique a ligação e recarregue a página.</p>
      </div>
    );
  }
  return <SearchView engine={loaded.engine} query={query} navigate={navigate} />;
}

function SearchView({
  engine,
  query,
  navigate,
}: {
  engine: SearchEngine;
  query: SearchQuery;
  navigate: (q: SearchQuery, mode: 'push' | 'replace') => void;
}) {
  const result = useMemo(() => engine.search(query), [engine, query]);
  const isWide = useMediaQuery('(min-width: 64em)');
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  const focusResults = useCallback(() => resultsHeading.current?.focus(), []);

  // Unique, descriptive <title> per state (WCAG 2.4.2).
  useEffect(() => {
    const base = query.q ? `Pesquisa: ${query.q}` : 'Pesquisa no catálogo';
    document.title = pageTitle(result.page > 1 ? `${base} (página ${result.page})` : base);
  }, [query.q, result.page]);

  const update = (change: (q: SearchQuery) => void, mode: 'push' | 'replace' = 'replace') => {
    const next: SearchQuery = structuredClone(query);
    change(next);
    next.page = 1;
    navigate(next, mode);
  };

  const toggle = (key: FacetKey, value: string, checked: boolean) =>
    update((q) => {
      q.filters[key] = checked ? [...q.filters[key], value] : q.filters[key].filter((v) => v !== value);
      // Drop a municipality that no longer belongs to the chosen districts.
      if (key === 'distrito' && q.municipio && q.filters.distrito.length) {
        const muni = result.municipalities.find((m) => m.value === q.municipio);
        if (muni && !q.filters.distrito.includes(muni.district)) q.municipio = '';
      }
    });

  const remove = (target: ChipTarget) =>
    update((q) => {
      if (target.key === 'q') q.q = '';
      else if (target.key === 'municipio') q.municipio = '';
      else if (target.key === 'field') q.fields[target.field] = '';
      else if (target.key === 'de') q.yearFrom = null;
      else if (target.key === 'ate') q.yearTo = null;
      else q.filters[target.key] = q.filters[target.key].filter((v) => v !== target.value);
    });

  // Clears facets and field criteria; the text query stays (it has its own chip).
  const clearAll = () => update((q) => Object.assign(q, { ...emptyQuery(), q: q.q, sort: q.sort }));

  const total = countText(result.total);
  // One polite status string (count + page), updated only once the user
  // pauses, so rapid toggling stays quiet and the parts never disagree.
  const pageInfo = result.pageCount > 1 ? ` · página ${result.page} de ${result.pageCount}` : '';
  const announced = useDebounced(`${total}${query.q ? ` para «${query.q}»` : ''}${pageInfo}`, 400);
  const activeCount = activeFilterCount(query);

  const facets = (
    <Facets
      result={result}
      municipio={query.municipio}
      idPrefix={isWide ? 'f' : 'fd'}
      onToggle={toggle}
      onMunicipio={(value) => update((q) => void (q.municipio = value))}
    />
  );

  const start = (result.page - 1) * PAGE_SIZE + 1;

  return (
    <>
      {/* key: re-mount the uncontrolled input when q changes via history (Back). */}
      <SearchForm key={query.q} defaultValue={query.q} onSearch={(q) => update((n) => void (n.q = q), 'push')} />

      <div className={styles.layout}>
        {isWide && (
          <section className={styles.sidebar} aria-labelledby="filtros-titulo">
            <h2 id="filtros-titulo" className={styles.sidebarTitle}>
              Filtrar resultados
            </h2>
            {facets}
          </section>
        )}

        <section className={styles.main} aria-labelledby="resultados-titulo">
          <h2 id="resultados-titulo" ref={resultsHeading} tabIndex={-1} className={styles.resultsTitle}>
            {query.q ? (
              <>
                Resultados para «<span>{query.q}</span>»
              </>
            ) : (
              'Todos os livros'
            )}
          </h2>

          <div className={styles.toolbar}>
            <p id="resultados-contagem" role="status" aria-atomic="true" className={styles.resultCount}>
              {announced}
            </p>
            <div className={styles.toolbarControls}>
              {!isWide && (
                <FiltersDrawer activeCount={activeCount} total={total.toLowerCase()}>
                  {facets}
                </FiltersDrawer>
              )}
              <div className={styles.sort}>
                <label htmlFor="ordem" className={styles.sortLabel}>
                  Ordenar por
                </label>
                <select
                  id="ordem"
                  className="select"
                  value={result.sort}
                  onChange={(e) => update((q) => void (q.sort = e.currentTarget.value as SearchQuery['sort']))}
                >
                  {SORTS.filter((s) => s.value !== 'relevancia' || hasTextCriteria(query)).map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <ActiveFilters query={query} result={result} onRemove={remove} onClear={clearAll} fallbackFocus={focusResults} />

          {result.total === 0 ? (
            <NoResults query={query} onClear={clearAll} focusResults={focusResults} />
          ) : (
            <>
              <ResultList hits={result.hits} start={start} />
              <Pagination
                page={result.page}
                pageCount={result.pageCount}
                hrefFor={(page) => searchHref({ ...query, page })}
                onNavigate={(page) => {
                  navigate({ ...query, page }, 'push');
                  requestAnimationFrame(focusResults);
                }}
              />
            </>
          )}
        </section>
      </div>
    </>
  );
}

function NoResults({ query, onClear, focusResults }: { query: SearchQuery; onClear: () => void; focusResults: () => void }) {
  const hasFilters = activeFilterCount(query) > 0;
  return (
    <div className={styles.empty}>
      <p className={styles.emptyLead}>
        {query.q ? (
          <>
            Não encontrámos livros para «{query.q}»{hasFilters && ' com os filtros escolhidos'}.
          </>
        ) : (
          'Nenhum livro corresponde aos filtros escolhidos.'
        )}
      </p>
      <p>Sugestões:</p>
      <ul>
        <li>verifique a ortografia ou experimente outra palavra;</li>
        <li>use menos palavras, por exemplo só o apelido do autor;</li>
        {hasFilters && (
          <li>
            <button
              type="button"
              className="btn btn-link"
              onClick={() => {
                onClear();
                requestAnimationFrame(focusResults);
              }}
            >
              remova todos os filtros
            </button>
          </li>
        )}
        <li>
          <a href="/pesquisa">veja todo o catálogo</a>.
        </li>
      </ul>
    </div>
  );
}
