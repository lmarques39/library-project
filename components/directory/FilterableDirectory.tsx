'use client';

import { useSearchParams } from 'next/navigation';
import { useId, useMemo, useState } from 'react';
import { normalize } from '@/lib/search';
import { useDebounced } from '@/components/search/hooks';
import styles from './Directory.module.css';

export interface DirectoryEntry {
  id: string;
  /** Text matched by the filter. */
  text: string;
  /** Server-rendered content of the list item. */
  node: React.ReactNode;
}

export interface DirectoryGroup<T extends DirectoryEntry = DirectoryEntry> {
  id: string;
  heading: string;
  entries: T[];
}

interface Props<T extends DirectoryEntry> {
  label: string;
  hint: string;
  noun: [singular: string, plural: string];
  groups: DirectoryGroup<T>[];
  /** Optional A–Z / district index above the list. */
  indexLabel?: string;
}

/**
 * A grouped list (A–Z or by district) with a live filter. The full list is
 * the server-rendered fallback, so it also works without JavaScript; the
 * filter reads ?q= so the home search scopes can link here.
 */
export function FilterableDirectory<T extends DirectoryEntry>({ label, hint, noun, groups, indexLabel }: Props<T>) {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const inputId = useId();
  const hintId = useId();
  const needle = normalize(q).trim();
  const filtered = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, entries: needle ? g.entries.filter((e) => normalize(e.text).includes(needle)) : g.entries }))
        .filter((g) => g.entries.length > 0),
    [groups, needle],
  );
  const total = filtered.reduce((n, g) => n + g.entries.length, 0);
  const status = useDebounced(
    total === 0 ? `Nenhum resultado para «${q}»` : `${total} ${total === 1 ? noun[0] : noun[1]}${needle ? ` para «${q}»` : ''}`,
    400,
  );

  return (
    <>
      <div className={styles.filter}>
        <label htmlFor={inputId} className="field-label">
          {label}
        </label>
        <span id={hintId} className="field-hint">
          {hint}
        </span>
        <input
          id={inputId}
          type="search"
          className="input"
          value={q}
          aria-describedby={hintId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => {
            setQ(e.currentTarget.value);
            const url = new URL(window.location.href);
            if (e.currentTarget.value) url.searchParams.set('q', e.currentTarget.value);
            else url.searchParams.delete('q');
            window.history.replaceState(null, '', url);
          }}
        />
        <p role="status" className={styles.count}>
          {status}
        </p>
      </div>
      <DirectoryList groups={filtered} indexLabel={indexLabel} />
    </>
  );
}

export function DirectoryList<T extends DirectoryEntry>({ groups, indexLabel }: Pick<Props<T>, 'groups' | 'indexLabel'>) {
  return (
    <>
      {indexLabel && groups.length > 1 && (
        <nav aria-label={indexLabel} className={styles.index}>
          <ul role="list">
            {groups.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`}>{g.heading}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className={styles.groups}>
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`${g.id}-titulo`} id={g.id} className={styles.group} tabIndex={-1}>
            <h2 id={`${g.id}-titulo`} className={styles.groupHeading}>
              {g.heading}
            </h2>
            <ul role="list" className={styles.entries}>
              {g.entries.map((e) => (
                <li key={e.id}>{e.node}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
