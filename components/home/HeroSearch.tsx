'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { SearchCombobox } from '@/components/search/SearchCombobox';
import { Segmented } from '@/components/ui/Segmented';
import styles from './Home.module.css';

const SCOPES = [
  { value: 'livros', label: 'Livros', action: '/pesquisa', field: 'Título, autor ou assunto', hint: 'Ex.: Os Maias, Florbela, poesia. Pode escrever sem acentos.' },
  { value: 'autores', label: 'Autores', action: '/autores', field: 'Nome do autor', hint: 'Ex.: Camões, Eça, Sá-Carneiro.' },
  { value: 'bibliotecas', label: 'Bibliotecas', action: '/bibliotecas', field: 'Município ou biblioteca', hint: 'Ex.: Braga, Funchal, Évora.' },
] as const;
type Scope = (typeof SCOPES)[number]['value'];

/** Home search with a scope (PLAN.md §4). Without JS it searches books. */
export function HeroSearch() {
  const [scope, setScope] = useState<Scope>('livros');
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const current = SCOPES.find((s) => s.value === scope)!;

  // With JS, go straight to the chosen page with a clean URL (?q= only).
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim();
    router.push(q ? `${current.action}?q=${encodeURIComponent(q).replace(/%20/g, '+')}` : current.action);
  };

  return (
    <form ref={formRef} role="search" aria-label="Pesquisa principal" action={current.action} method="get" className={styles.hero} onSubmit={onSubmit}>
      <Segmented name="ambito" legend="Pesquisar em" options={SCOPES} value={scope} onChange={setScope} />
      <div className={styles.heroField}>
        <label htmlFor="inicio-q" className="field-label">
          {current.field}
        </label>
        <span id="inicio-q-dica" className="field-hint">
          {current.hint}
        </span>
        <div className={styles.heroRow}>
          <SearchCombobox
            id="inicio-q"
            name="q"
            describedBy="inicio-q-dica"
            suggestions={scope === 'livros'}
            onChoose={() => formRef.current?.requestSubmit()}
          />
          <button type="submit" className={`btn btn-primary ${styles.heroSubmit}`}>
            Pesquisar
          </button>
        </div>
      </div>
    </form>
  );
}
