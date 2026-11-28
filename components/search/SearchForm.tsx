'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { SearchCombobox } from './SearchCombobox';
import styles from './Search.module.css';

interface Props {
  defaultValue?: string;
  /** Without a handler (no JS yet, or other pages) the form is a plain GET to /pesquisa. */
  onSearch?: (q: string) => void;
  showAdvanced?: boolean;
}

export function SearchForm({ defaultValue = '', onSearch, showAdvanced = true }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const submit = (q: string) => {
    if (onSearch) onSearch(q.trim());
    else formRef.current?.requestSubmit();
  };
  return (
    <form
      ref={formRef}
      role="search"
      aria-label="Catálogo"
      action="/pesquisa"
      method="get"
      className={styles.searchForm}
      onSubmit={(e) => {
        if (!onSearch) return;
        e.preventDefault();
        const q = new FormData(e.currentTarget).get('q');
        onSearch(typeof q === 'string' ? q.trim() : '');
      }}
    >
      <label htmlFor="pesquisa-q" className="field-label">
        Título, autor, editor ou assunto
      </label>
      <span id="pesquisa-q-dica" className="field-hint">
        Pode escrever sem acentos: «Eca» encontra «Eça». As sugestões aparecem enquanto escreve.
      </span>
      <div className={styles.searchRow}>
        <SearchCombobox id="pesquisa-q" name="q" defaultValue={defaultValue} describedBy="pesquisa-q-dica" onChoose={submit} />
        <button type="submit" className="btn btn-primary">
          Pesquisar
        </button>
      </div>
      {showAdvanced && (
        <p className={styles.advanced}>
          <Link href="/pesquisa/avancada">Pesquisa avançada</Link>
        </p>
      )}
    </form>
  );
}
