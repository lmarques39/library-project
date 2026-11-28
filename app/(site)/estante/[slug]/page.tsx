import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Cover } from '@/components/catalogue/Cover';
import { CoverFigure } from '@/components/catalogue/CoverFigure';
import { formatBytes } from '@/lib/format';
import { LANGUAGE_LABELS } from '@/lib/labels';
import { getShelfBook } from '@/lib/shelf';
import { getShelfUser } from '@/lib/session';
// Same template (and stylesheet) as the public book page.
import styles from '../../livro/[ref]/page.module.css';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

// Anonymous or unknown: 404, so the address does not reveal that a book exists.
async function load(params: Props['params']) {
  const user = await getShelfUser();
  const book = user ? await getShelfBook(user, (await params).slug) : null;
  if (!book) notFound();
  return book;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = await load(params);
  return { title: `${book.title} (estante da família)`, robots: { index: false, follow: false } };
}

const search = (key: string, value: string) => `/estante?${new URLSearchParams({ [key]: value }).toString()}`;

export default async function ShelfBookPage({ params }: Props) {
  const book = await load(params);
  const lang = !book.language || book.language === 'pt' ? undefined : book.language;

  return (
    <article className={`container ${styles.record}`}>
      <p className={styles.back}>
        <Link href="/estante">Voltar à estante</Link>
      </p>

      {/* Title and author first, then the cover (grid areas put it beside the title on wide screens). */}
      <div className={styles.top}>
        <header className={styles.head}>
          <h1 lang={lang}>{book.title}</h1>
          {book.subtitle && <p className={styles.subtitle}>{book.subtitle}</p>}
          {book.authors.length > 0 && <p className={styles.authors}>{book.authors.join(', ')}</p>}
          <p className={styles.summary}>{[book.publisher, book.year].filter(Boolean).join(', ')}</p>
        </header>
        <div className={styles.coverArea}>
          {book.cover ? (
            <CoverFigure
              cover={{ src: `/estante/capa/${book.cover.id}`, alt: book.cover.alt, width: book.cover.width ?? 400, height: book.cover.height ?? 600 }}
              priority
            />
          ) : (
            <div className={styles.fallbackCover}>
              <Cover title={book.title} author={book.authors.join('; ')} seed={String(book.id)} />
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="dados-titulo">
        <h2 id="dados-titulo" className={styles.h2}>
          Dados do livro
        </h2>
        <dl className={styles.meta}>
          {book.authors.length > 0 && (
            <>
              <dt>Autor{book.authors.length > 1 ? 'es' : ''}</dt>
              <dd>
                <ul role="list" className={styles.subjects}>
                  {book.authors.map((a) => (
                    <li key={a}>
                      <Link href={search('autor', a)}>{a}</Link>
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          )}
          {book.publisher && (
            <>
              <dt>Editor</dt>
              <dd>{book.publisher}</dd>
            </>
          )}
          {book.year && (
            <>
              <dt>Ano</dt>
              <dd>{book.year}</dd>
            </>
          )}
          {book.language && (
            <>
              <dt>Língua</dt>
              <dd>{LANGUAGE_LABELS[book.language]}</dd>
            </>
          )}
          {book.subjects.length > 0 && (
            <>
              <dt>Assuntos</dt>
              <dd>
                <ul role="list" className={styles.subjects}>
                  {book.subjects.map((s) => (
                    <li key={s}>
                      <Link href={search('assunto', s)}>{s}</Link>
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          )}
        </dl>
      </section>

      {book.description && (
        <section aria-labelledby="descricao-titulo">
          <h2 id="descricao-titulo" className={styles.h2}>
            Descrição
          </h2>
          <p>{book.description}</p>
        </section>
      )}

      <section aria-labelledby="ficheiro-titulo">
        <h2 id="ficheiro-titulo" className={styles.h2}>
          Ficheiro
        </h2>
        {book.file ? (
          <p>
            <a className="btn btn-primary" href={`/estante/ficheiro/${book.file.id}`} download>
              {`Descarregar PDF (${formatBytes(book.file.size)})`}
            </a>
          </p>
        ) : (
          <p>Este livro ainda não tem PDF.</p>
        )}
      </section>
    </article>
  );
}
