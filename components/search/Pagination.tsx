'use client';

import { isModifiedClick } from './hooks';
import styles from './Search.module.css';

interface Props {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
  onNavigate: (page: number) => void;
}

/** 1 … 4 5 6 … 20 */
function pageList(page: number, count: number): (number | 'gap')[] {
  const pages = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev > 1) out.push(p - prev === 2 ? p - 1 : 'gap');
    out.push(p);
  });
  return out;
}

export function Pagination({ page, pageCount, hrefFor, onNavigate }: Props) {
  if (pageCount <= 1) return null;

  const link = (target: number, children: React.ReactNode, extra: Record<string, string> = {}) => (
    <a
      href={hrefFor(target)}
      className={styles.pageLink}
      onClick={(e) => {
        if (isModifiedClick(e)) return;
        e.preventDefault();
        onNavigate(target);
      }}
      {...extra}
    >
      {children}
    </a>
  );

  return (
    <nav aria-label="Paginação" className={styles.pagination}>
      <ol role="list" className={styles.pageList}>
        {page > 1 && (
          <li>
            {link(
              page - 1,
              <>
                <span aria-hidden="true">←</span> Anterior<span className="visually-hidden"> página</span>
              </>,
            )}
          </li>
        )}
        {pageList(page, pageCount).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} className={styles.pageGap} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              {link(
                p,
                <>
                  <span className="visually-hidden">Página </span>
                  {p}
                </>,
                p === page ? { 'aria-current': 'page' } : {},
              )}
            </li>
          ),
        )}
        {page < pageCount && (
          <li>
            {link(
              page + 1,
              <>
                Seguinte<span className="visually-hidden"> página</span> <span aria-hidden="true">→</span>
              </>,
            )}
          </li>
        )}
      </ol>
    </nav>
  );
}
