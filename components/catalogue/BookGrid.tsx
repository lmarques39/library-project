import Link from 'next/link';
import type { Card } from '@/lib/data';
import { AccessBadge } from './AccessBadge';
import { Cover } from './Cover';
import styles from './BookGrid.module.css';

type HeadingLevel = 'h2' | 'h3' | 'h4';

/** Responsive grid of book cards: one stretched link per card, cover hidden from AT. */
export function BookGrid({
  cards,
  headingLevel = 'h3',
  label,
  extra,
  showAccess = () => true,
}: {
  cards: Card[];
  headingLevel?: HeadingLevel;
  label?: string;
  extra?: (card: Card) => React.ReactNode;
  /** The private shelf shows the badge only for books that have a PDF. */
  showAccess?: (card: Card) => boolean;
}) {
  const H = headingLevel;
  return (
    <ul role="list" className={styles.grid} aria-label={label}>
      {cards.map((c) => (
        <li key={c.id} className={styles.card}>
          <Cover title={c.title} author={c.authors} seed={String(c.id)} src={c.cover} />
          <H className={styles.title}>
            <Link href={c.href} className={styles.link} lang={c.lang === 'pt' ? undefined : c.lang}>
              {c.title}
            </Link>
          </H>
          <p className={styles.author}>{c.authors}</p>
          <p className={styles.meta}>
            {c.yearLabel}
            {extra?.(c)}
          </p>
          {showAccess(c) && <AccessBadge access={c.best} />}
        </li>
      ))}
    </ul>
  );
}
