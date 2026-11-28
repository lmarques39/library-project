import type { Metadata } from 'next';
import Link from 'next/link';
import { BookGrid } from '@/components/catalogue/BookGrid';
import { LogoutButton } from '@/components/shelf/LogoutButton';
import type { Card } from '@/lib/data';
import { LANGUAGE_LABELS } from '@/lib/labels';
import {
  activeFilters,
  filterShelfBooks,
  listShelfBooks,
  parseShelfQuery,
  shelfFacets,
  type ShelfBook,
} from '@/lib/shelf';
import { requireShelfUser } from '@/lib/session';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Estante da família',
  robots: { index: false, follow: false },
};

const toCard = (b: ShelfBook): Card => ({
  id: b.id,
  href: `/estante/${b.slug}`,
  title: b.title,
  lang: b.language ?? 'pt',
  authors: b.authors.join(', '),
  year: b.year ?? 0,
  yearLabel: b.year ? String(b.year) : '',
  best: b.file ? 'pdf' : 'unavailable',
  cover: b.cover ? `/estante/capa/${b.cover.id}?tamanho=card` : null,
});

export default async function ShelfPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireShelfUser('/estante');
  const query = parseShelfQuery(await searchParams);
  const all = await listShelfBooks(user);
  const facets = shelfFacets(all);
  const shown = filterShelfBooks(all, query);
  const filtered = activeFilters(query) > 0;
  const count = shown.length === 1 ? '1 livro' : `${shown.length} livros`;

  return (
    <div className="container">
      <header className={styles.head}>
        <h1>Estante da família</h1>
        <div className={styles.who}>
          <p>
            Sessão iniciada como <strong>{user.name || user.username || user.email}</strong>.
          </p>
          <LogoutButton />
        </div>
      </header>

      {all.length === 0 ? (
        <p className="page-intro-spaced">Ainda não há livros na estante.</p>
      ) : (
        <>
          <form role="search" aria-label="Pesquisar na estante" action="/estante" method="get" className={styles.filters}>
            <div className={styles.wide}>
              <label htmlFor="estante-q" className="field-label">
                Título, autor ou assunto
              </label>
              <input id="estante-q" name="q" type="search" className="input" defaultValue={query.q} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="estante-autor" className="field-label">
                Autor
              </label>
              <select id="estante-autor" name="autor" className="select" defaultValue={query.autor}>
                <option value="">Todos</option>
                {facets.autores.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="estante-lingua" className="field-label">
                Língua
              </label>
              <select id="estante-lingua" name="lingua" className="select" defaultValue={query.lingua}>
                <option value="">Todas</option>
                {facets.linguas.map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGE_LABELS[l]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="estante-assunto" className="field-label">
                Assunto
              </label>
              <select id="estante-assunto" name="assunto" className="select" defaultValue={query.assunto}>
                <option value="">Todos</option>
                {facets.assuntos.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="estante-decada" className="field-label">
                Década
              </label>
              <select id="estante-decada" name="decada" className="select" defaultValue={query.decada}>
                <option value="">Todas</option>
                {facets.decadas.map((d) => (
                  <option key={d} value={d}>
                    {`${d}–${Number(d) + 9}`}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.actions}>
              <button type="submit" className="btn btn-primary">
                Pesquisar
              </button>
              {filtered && <Link href="/estante">Limpar pesquisa</Link>}
            </div>
          </form>

          <section aria-labelledby="resultados-titulo">
            <h2 id="resultados-titulo" className={styles.count}>
              {shown.length === 0 ? 'Nenhum livro encontrado' : filtered ? `${count} encontrados` : `${count} na estante`}
            </h2>
            {shown.length === 0 ? (
              <p>Nenhum livro corresponde à pesquisa. Experimente menos filtros.</p>
            ) : (
              <BookGrid
                cards={shown.map(toCard)}
                headingLevel="h3"
                showAccess={(c) => c.best === 'pdf'}
                label="Livros da estante"
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
