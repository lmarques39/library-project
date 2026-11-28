'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { buildSuggester, type Suggestion } from '@/lib/suggest';
import { loadIndex } from './searchIndex';
import { useDebounced } from './hooks';
import styles from './SearchCombobox.module.css';

interface Props {
  id: string;
  name: string;
  defaultValue?: string;
  describedBy?: string;
  /** Suggestions off (e.g. home scope "Bibliotecas"): behaves as a plain search box. */
  suggestions?: boolean;
  /** Called with the chosen suggestion; the parent submits the search. */
  onChoose?: (value: string) => void;
  className?: string;
}

type Suggester = ReturnType<typeof buildSuggester>;
let suggesterPromise: Promise<Suggester | null> | null = null;
const getSuggester = () => (suggesterPromise ??= loadIndex().then((i) => (i ? buildSuggester(i) : null)));

/**
 * ARIA APG combobox, "list autocomplete with manual selection":
 * - typing shows matching titles/authors in a listbox (nothing is auto-selected);
 * - ↓/↑ move through options (aria-activedescendant; DOM focus stays in the input);
 * - Enter chooses the active option, or submits the typed text;
 * - Esc closes the list, a second Esc clears the input;
 * - the number of suggestions is announced in a polite live region.
 */
export function SearchCombobox({ id, name, defaultValue = '', describedBy, suggestions = true, onChoose, className }: Props) {
  const listId = useId();
  const statusId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggester, setSuggester] = useState<Suggester | null>(null);

  // Load the index lazily: on first focus, not on page load.
  const warm = () => {
    // Wrap in a function: a bare function passed to setState would be called as an updater.
    if (suggestions && !suggester) void getSuggester().then((fn) => setSuggester(() => fn));
  };

  const options: Suggestion[] = useMemo(
    () => (suggestions && suggester ? suggester(value) : []),
    [suggestions, suggester, value],
  );
  const expanded = open && options.length > 0;
  const activeOption = expanded && active >= 0 ? options[active] : undefined;

  const announcement = useDebounced(
    expanded
      ? `${options.length} ${options.length === 1 ? 'sugestão disponível' : 'sugestões disponíveis'}. Use as setas para navegar.`
      : '',
    600,
  );

  const choose = (s: Suggestion) => {
    setValue(s.value);
    setOpen(false);
    setActive(-1);
    // Keep the input's DOM value in sync before the parent reads the form.
    if (inputRef.current) inputRef.current.value = s.value;
    onChoose?.(s.value);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        if (!options.length) return;
        e.preventDefault();
        setOpen(true);
        if (!e.altKey) setActive((i) => (expanded ? (i + 1) % options.length : 0));
        break;
      case 'ArrowUp':
        if (!options.length) return;
        e.preventDefault();
        setOpen(true);
        setActive((i) => (expanded ? (i <= 0 ? options.length - 1 : i - 1) : options.length - 1));
        break;
      case 'Enter':
        if (activeOption) {
          e.preventDefault();
          choose(activeOption);
        } else {
          setOpen(false);
        }
        break;
      case 'Escape':
        if (expanded) {
          e.preventDefault();
          setOpen(false);
          setActive(-1);
        } else if (value) {
          e.preventDefault();
          setValue('');
        }
        break;
      case 'Home':
      case 'End':
        // Keys move the text caret, so leave the active option.
        setActive(-1);
        break;
    }
  };

  return (
    <div className={`${styles.wrap} ${className ?? ''}`}>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="search"
        className={`input ${styles.input}`}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={activeOption ? `${listId}-${active}` : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        onFocus={warm}
        onChange={(e) => {
          setValue(e.currentTarget.value);
          setOpen(true);
          setActive(-1);
          warm();
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      <div id={listId} role="listbox" aria-label="Sugestões" className={styles.list} hidden={!expanded}>
        {expanded &&
          options.map((s, i) => (
            <div
              key={s.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // Reached via aria-activedescendant, never a tab stop (APG).
              tabIndex={-1}
              className={styles.option}
              // mousedown (not click) so the input does not blur first
              onMouseDown={(e) => {
                e.preventDefault();
                choose(s);
              }}
              onMouseMove={() => setActive(i)}
            >
              <span className={styles.value} lang={s.lang}>
                {s.value}
              </span>
              <span className={styles.kind}>
                {s.kind}
                {s.detail ? ` · ${s.detail}` : ''}
              </span>
            </div>
          ))}
      </div>
      <p id={statusId} role="status" className="visually-hidden">
        {announcement}
      </p>
    </div>
  );
}
