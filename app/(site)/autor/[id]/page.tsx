import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAuthor, listAuthorIds, personHref } from '@/lib/data';
import { LANGUAGE_LABELS } from '@/lib/labels';
import { searchHref, emptyQuery } from '@/lib/search';
import { AccessBadge } from '@/components/catalogue/AccessBadge';
import { pageMeta } from '@/lib/seo';
import styles from './page.module.css';

export async function generateStaticParams() {
  return (await listAuthorIds()).map((id) => ({ id }));
}

type Props = { params: Promise<{ id: string }> };

async function load(params: Props['params']) {
  const { id } = await params;
  const author = await getAuthor(id);
  if (!author) notFound();
  return author;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { person, works } = await load(params);
  const life = person.birthYear && person.deathYear ? ` (${person.birthYear}–${person.deathYear})` : '';
  const editions = works.reduce((n, w) => n + w.editions.length, 0);
  return pageMeta({
    title: person.name,
    description: `${person.name}${life}, ${person.role.toLowerCase()}. ${person.bio} ${works.length} obras e ${editions} edições no catálogo.`,
    path: personHref(person),
    type: 'profile',
  });
}

const SHOWN = 4;

export default async function AuthorPage({ params }: Props) {
  const { person, works } = await load(params);
  const life =
    person.birthYear && person.deathYear
      ? `${person.birthYear}–${person.deathYear}`
      : person.deathYear
        ? `m. ${person.deathYear}`
        : null;
  const totalEditions = works.reduce((n, w) => n + w.editions.length, 0);

  return (
    <div className={`container ${styles.page}`}>
      <p className={styles.back}>
        <Link href="/autores">Todos os autores</Link>
      </p>
      <header className={styles.head}>
        <h1>{person.name}</h1>
        <p className={styles.dates}>{[life, person.role].filter(Boolean).join(' · ')}</p>
        <p className={styles.bio}>{person.bio}</p>
        <p className="muted">
          {works.length} {works.length === 1 ? 'obra' : 'obras'} e {totalEditions} {totalEditions === 1 ? 'edição' : 'edições'} no
          catálogo.
        </p>
      </header>

      <h2 className={styles.h2}>Obras</h2>
      <ol role="list" className={styles.works}>
        {works.map(({ work, subjects, coauthors, editions }) => {
          const all = searchHref({ ...emptyQuery(), fields: { titulo: work.title, autor: person.name, editor: '', local: '' } });
          const shown = [...editions].sort((a, b) => (a.best === 'pdf' ? 0 : 1) - (b.best === 'pdf' ? 0 : 1) || a.year - b.year).slice(0, SHOWN);
          return (
            <li key={work.id} className={styles.work}>
              <h3 lang={work.originalLanguage === 'pt' ? undefined : work.originalLanguage}>{work.title}</h3>
              <p className="muted">
                Obra de {work.firstPublished} · {subjects.join(', ')}
                {coauthors.length > 0 && (
                  <>
                    {' '}
                    · com{' '}
                    {coauthors.map((c, i) => (
                      <span key={c.id}>
                        {i > 0 && ', '}
                        <Link href={personHref(c)}>{c.name}</Link>
                      </span>
                    ))}
                  </>
                )}
              </p>
              <ul role="list" className={styles.editions} aria-label={`Edições de ${work.title}`}>
                {shown.map((e) => (
                  <li key={e.id} className={styles.edition}>
                    <Link href={e.href} lang={e.lang === 'pt' ? undefined : e.lang}>
                      {e.title} ({e.year})
                    </Link>
                    <span className="muted">{LANGUAGE_LABELS[e.lang]}</span>
                    <AccessBadge access={e.best} />
                  </li>
                ))}
              </ul>
              {editions.length > SHOWN && (
                <p className={styles.all}>
                  <Link href={all}>
                    Ver as {editions.length} edições<span className="visually-hidden"> de {work.title}</span>
                  </Link>
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
