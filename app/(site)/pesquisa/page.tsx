import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SearchApp } from '@/components/search/SearchApp';
import { SearchForm } from '@/components/search/SearchForm';
import styles from '@/components/search/Search.module.css';

// The client updates document.title per query ("Pesquisa: X – …").
export const metadata: Metadata = { title: 'Pesquisa no catálogo' };

export default function SearchPage() {
  return (
    <div className="container">
      <h1>Pesquisa no catálogo</h1>
      <Suspense fallback={<SearchFallback />}>
        <SearchApp />
      </Suspense>
    </div>
  );
}

/** Static HTML shown before JS runs: a working GET form and a clear notice. */
function SearchFallback() {
  return (
    <>
      <SearchForm />
      <p role="status" className={styles.loading}>
        A carregar o catálogo…
      </p>
      <noscript>
        <p>Nesta demonstração, os resultados da pesquisa precisam de JavaScript.</p>
      </noscript>
    </>
  );
}
