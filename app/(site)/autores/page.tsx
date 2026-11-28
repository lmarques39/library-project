import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { listAuthors, personHref, type AuthorSummary } from '@/lib/data';
import { splitName } from '@/lib/format';
import {
  DirectoryList,
  FilterableDirectory,
  type DirectoryEntry,
  type DirectoryGroup,
} from '@/components/directory/FilterableDirectory';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/directory/Directory.module.css';

export const metadata: Metadata = pageMeta({
  title: 'Autores',
  description: 'Os autores do catálogo, por ordem alfabética do apelido, com as suas obras e edições.',
  path: '/autores',
});


function lifespan(a: AuthorSummary) {
  if (a.birthYear && a.deathYear) return `${a.birthYear}–${a.deathYear}`;
  return a.deathYear ? `m. ${a.deathYear}` : '';
}

function renderAuthor(a: AuthorSummary) {
  const { surname, given } = splitName(a.name);
  return (
    <div className={styles.entry}>
      <Link href={personHref(a)} className={styles.entryLink}>
        {surname}
        {given && `, ${given}`}
      </Link>
      <span className={styles.entryMeta}>
        {[lifespan(a), a.role].filter(Boolean).join(' · ')}
        <br />
        {a.works} {a.works === 1 ? 'obra' : 'obras'} · {a.downloadable} {a.downloadable === 1 ? 'edição' : 'edições'} em PDF
      </span>
    </div>
  );
}

export default async function AuthorsPage() {
  const authors = await listAuthors();
  const byLetter = new Map<string, DirectoryEntry[]>();
  for (const a of authors) {
    const letter = a.sortKey.normalize('NFD')[0]!.toUpperCase();
    const list = byLetter.get(letter) ?? [];
    list.push({ id: a.id, text: `${a.name} ${a.role}`, node: renderAuthor(a) });
    byLetter.set(letter, list);
  }
  const groups: DirectoryGroup[] = [...byLetter.entries()].map(([letter, entries]) => ({
    id: `letra-${letter}`,
    heading: letter,
    entries,
  }));

  return (
    <div className="container">
      <h1>Autores</h1>
      <p className="prose page-intro">
        {authors.length} autores portugueses, por ordem alfabética do apelido.
      </p>
      <Suspense fallback={<DirectoryList groups={groups} indexLabel="Índice alfabético" />}>
        <FilterableDirectory
          label="Filtrar autores"
          hint="Escreva parte do nome, sem acentos se preferir."
          noun={['autor', 'autores']}
          groups={groups}
         
          indexLabel="Índice alfabético"
        />
      </Suspense>
    </div>
  );
}
