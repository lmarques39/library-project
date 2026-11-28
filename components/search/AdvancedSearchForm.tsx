'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { emptyQuery, FIELD_LABELS, searchHref, type FieldKey } from '@/lib/search';
import { pageTitle } from '@/lib/labels';
import styles from './AdvancedSearch.module.css';

type Key = FieldKey | 'de' | 'ate';

const FIELDS: { key: Key; hint: string; inputMode?: 'numeric'; autoComplete?: string }[] = [
  { key: 'titulo', hint: 'Uma ou mais palavras do título. Ex.: lusíadas' },
  { key: 'autor', hint: 'Nome ou apelido. Ex.: Florbela' },
  { key: 'editor', hint: 'Ex.: Tipografia Lusitana' },
  { key: 'local', hint: 'Cidade de edição. Ex.: Coimbra' },
  { key: 'de', hint: 'Ano com 4 algarismos. Ex.: 1850', inputMode: 'numeric' },
  { key: 'ate', hint: 'Ano com 4 algarismos. Ex.: 1950', inputMode: 'numeric' },
];

const THIS_YEAR = new Date().getFullYear();

function validate(v: Record<Key, string>): Partial<Record<Key | 'form', string>> {
  const errors: Partial<Record<Key | 'form', string>> = {};
  for (const k of ['de', 'ate'] as const) {
    if (v[k] && !/^\d{4}$/.test(v[k])) errors[k] = `${FIELD_LABELS[k]}: escreva um ano com 4 algarismos, por exemplo 1900.`;
    else if (v[k] && Number(v[k]) > THIS_YEAR) errors[k] = `${FIELD_LABELS[k]}: o ano não pode ser posterior a ${THIS_YEAR}.`;
  }
  if (!errors.de && !errors.ate && v.de && v.ate && Number(v.de) > Number(v.ate)) {
    errors.ate = 'Até ao ano: tem de ser igual ou posterior ao ano inicial.';
  }
  if (Object.values(v).every((x) => !x.trim())) errors.form = 'Preencha pelo menos um campo.';
  return errors;
}

/** Labelled field search (PLAN.md §4) with an error summary and inline errors. */
export function AdvancedSearchForm() {
  const router = useRouter();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Partial<Record<Key | 'form', string>>>({});

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = Object.fromEntries(FIELDS.map((f) => [f.key, String(fd.get(f.key) ?? '').trim()])) as Record<Key, string>;
    const found = validate(v);
    setErrors(found);
    if (Object.keys(found).length) {
      document.title = pageTitle('Erro: Pesquisa avançada');
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    const q = emptyQuery();
    q.fields = { titulo: v.titulo, autor: v.autor, editor: v.editor, local: v.local };
    q.yearFrom = v.de ? Number(v.de) : null;
    q.yearTo = v.ate ? Number(v.ate) : null;
    router.push(searchHref(q));
  };

  const list = Object.entries(errors) as [Key | 'form', string][];

  return (
    <form action="/pesquisa" method="get" noValidate onSubmit={onSubmit} className={styles.form}>
      {list.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" aria-labelledby="erros-titulo" className={styles.summary}>
          <h2 id="erros-titulo">Há {list.length === 1 ? 'um problema' : `${list.length} problemas`} no formulário</h2>
          <ul>
            {list.map(([k, msg]) => (
              <li key={k}>
                <a href={`#avancada-${k === 'form' ? 'titulo' : k}`}>{msg}</a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset className={styles.group}>
        <legend>Palavras</legend>
        {FIELDS.slice(0, 4).map((f) => (
          <Field key={f.key} field={f} error={errors[f.key]} />
        ))}
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Ano da edição</legend>
        <div className={styles.years}>
          {FIELDS.slice(4).map((f) => (
            <Field key={f.key} field={f} error={errors[f.key]} />
          ))}
        </div>
      </fieldset>

      <div className={styles.actions}>
        <button type="submit" className="btn btn-primary">
          Pesquisar
        </button>
        <button type="reset" className="btn btn-link" onClick={() => setErrors({})}>
          Limpar o formulário
        </button>
      </div>
    </form>
  );
}

function Field({ field, error }: { field: (typeof FIELDS)[number]; error?: string }) {
  const id = `avancada-${field.key}`;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className="field-label">
        {FIELD_LABELS[field.key]}
      </label>
      <span id={`${id}-dica`} className="field-hint">
        {field.hint}
      </span>
      {error && (
        <p id={`${id}-erro`} className={styles.error}>
          <span className="visually-hidden">Erro: </span>
          {error}
        </p>
      )}
      <input
        id={id}
        name={field.key}
        type="text"
        className={`input ${field.inputMode ? styles.year : ''}`}
        inputMode={field.inputMode}
        maxLength={field.inputMode ? 4 : 200}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-dica${error ? ` ${id}-erro` : ''}`}
      />
    </div>
  );
}
