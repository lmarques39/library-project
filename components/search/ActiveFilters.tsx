'use client';

import { useRef } from 'react';
import {
  FACET_KEYS,
  FACET_LEGENDS,
  FIELD_KEYS,
  FIELD_LABELS,
  type FacetKey,
  type FieldKey,
  type SearchQuery,
  type SearchResult,
} from '@/lib/search';
import styles from './Search.module.css';

export type ChipTarget =
  | { key: FacetKey; value: string }
  | { key: 'municipio' }
  | { key: 'q' }
  | { key: 'field'; field: FieldKey }
  | { key: 'de' }
  | { key: 'ate' };

interface Props {
  query: SearchQuery;
  result: SearchResult;
  onRemove: (target: ChipTarget) => void;
  onClear: () => void;
  /** Where focus goes when the last chip disappears. */
  fallbackFocus: () => void;
}

export function ActiveFilters({ query, result, onRemove, onClear, fallbackFocus }: Props) {
  const listRef = useRef<HTMLUListElement>(null);

  const chips: { id: string; label: string; target: ChipTarget }[] = [];
  if (query.q) chips.push({ id: 'q', label: `Pesquisa: «${query.q}»`, target: { key: 'q' } });
  for (const field of FIELD_KEYS) {
    if (query.fields[field])
      chips.push({ id: `f-${field}`, label: `${FIELD_LABELS[field]}: «${query.fields[field]}»`, target: { key: 'field', field } });
  }
  if (query.yearFrom !== null) chips.push({ id: 'de', label: `${FIELD_LABELS.de} ${query.yearFrom}`, target: { key: 'de' } });
  if (query.yearTo !== null) chips.push({ id: 'ate', label: `${FIELD_LABELS.ate} ${query.yearTo}`, target: { key: 'ate' } });
  for (const key of FACET_KEYS) {
    for (const value of query.filters[key]) {
      const label = result.facets[key].find((o) => o.value === value)?.label ?? value;
      chips.push({ id: `${key}-${value}`, label: `${FACET_LEGENDS[key]}: ${label}`, target: { key, value } });
    }
  }
  if (query.municipio) {
    const label = result.municipalities.find((m) => m.value === query.municipio)?.label ?? query.municipio;
    chips.push({ id: 'municipio', label: `${FACET_LEGENDS.municipio}: ${label}`, target: { key: 'municipio' } });
  }
  if (chips.length === 0) return null;

  // Keep keyboard focus in place: move it to the neighbouring chip, or to the
  // results heading when none remain.
  const removeAt = (index: number, target: ChipTarget) => {
    const remaining = chips.length - 1;
    onRemove(target);
    requestAnimationFrame(() => {
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-chip]');
      const next = buttons?.[Math.min(index, remaining - 1)];
      if (remaining > 0 && next) next.focus();
      else fallbackFocus();
    });
  };

  return (
    <div className={styles.chipsBar}>
      <ul role="list" className={styles.chips} aria-label="Filtros ativos" ref={listRef}>
        {chips.map((chip, i) => (
          <li key={chip.id}>
            <button type="button" data-chip className={styles.chip} onClick={() => removeAt(i, chip.target)}>
              <span className="visually-hidden">Remover filtro: </span>
              {chip.label}
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      {chips.filter((c) => c.target.key !== 'q').length > 1 && (
        <button
          type="button"
          className="btn btn-link"
          onClick={() => {
            onClear();
            requestAnimationFrame(fallbackFocus);
          }}
        >
          Limpar todos os filtros
        </button>
      )}
    </div>
  );
}
