'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShelfItem } from '@/lib/data';
import type { PopularityPeriod } from '@/lib/schemas';
import { AccessBadge } from '@/components/catalogue/AccessBadge';
import { Cover } from '@/components/catalogue/Cover';
import { Segmented } from '@/components/ui/Segmented';
import styles from './MostViewed.module.css';

const PERIODS: { value: PopularityPeriod; label: string; listLabel: string }[] = [
  { value: 'semana', label: 'Esta semana', listLabel: 'Os 10 livros mais vistos esta semana' },
  { value: 'mes', label: 'Este mês', listLabel: 'Os 10 livros mais vistos este mês' },
];

const fmt = new Intl.NumberFormat('pt-PT');

/**
 * "Mais vistos" shelf: a manual carousel (PLAN.md §3 forbids auto-rotation).
 * - Ranked <ol>: it is a top 10, so order is meaning.
 * - Never moves by itself; prev/next buttons scroll one "page".
 * - Buttons use aria-disabled at the ends so focus is never lost.
 * - Every card link is in the tab order; focusing one scrolls it into view.
 * - Without JS the track is a normal horizontally scrollable list.
 */
export function MostViewed({ lists }: { lists: Record<PopularityPeriod, ShelfItem[]> }) {
  const [period, setPeriod] = useState<PopularityPeriod>('semana');
  const [edges, setEdges] = useState({ start: true, end: false });
  const trackRef = useRef<HTMLOListElement>(null);

  const measure = useCallback(() => {
    const t = trackRef.current;
    if (!t) return;
    setEdges({ start: t.scrollLeft <= 1, end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 1 });
  }, []);

  useEffect(() => {
    const t = trackRef.current;
    if (!t) return;
    measure();
    t.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(t);
    return () => {
      t.removeEventListener('scroll', measure);
      ro.disconnect();
    };
  }, [measure]);

  const scroll = (dir: -1 | 1) => {
    const t = trackRef.current;
    if (!t) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    t.scrollBy({ left: dir * t.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
  };

  const choose = (p: PopularityPeriod) => {
    setPeriod(p);
    trackRef.current?.scrollTo({ left: 0 });
  };

  const current = PERIODS.find((p) => p.value === period)!;
  const items = lists[period];

  return (
    <section className={styles.shelf} aria-labelledby="mais-vistos-titulo">
      <div className={styles.head}>
        <div>
          <h2 id="mais-vistos-titulo">Os mais vistos</h2>
          <p className={styles.note}>Contagem de consultas fictícia (demonstração).</p>
        </div>

        <Segmented
          name="mais-vistos-periodo"
          legend="Período"
          hideLegend
          options={PERIODS}
          value={period}
          onChange={choose}
        />

        <div className={styles.controls}>
          <button
            type="button"
            className={`btn ${styles.arrow}`}
            aria-controls="mais-vistos-lista"
            aria-disabled={edges.start}
            onClick={() => !edges.start && scroll(-1)}
          >
            <span aria-hidden="true">←</span>
            <span className="visually-hidden">Anteriores</span>
          </button>
          <button
            type="button"
            className={`btn ${styles.arrow}`}
            aria-controls="mais-vistos-lista"
            aria-disabled={edges.end}
            onClick={() => !edges.end && scroll(1)}
          >
            <span className="visually-hidden">Seguintes</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <ol id="mais-vistos-lista" ref={trackRef} className={styles.track} aria-label={current.listLabel}>
        {items.map((item, i) => (
          <li key={`${period}-${item.id}`} className={styles.card}>
            <span className={styles.rank} aria-hidden="true">
              {i + 1}
            </span>
            <Cover title={item.title} author={item.authors} seed={String(item.id)} src={item.cover} />
            <h3 className={styles.title}>
              <Link href={item.href} className={styles.link} lang={item.lang === 'pt' ? undefined : item.lang}>
                {item.title}
              </Link>
            </h3>
            <p className={styles.author}>{item.authors}</p>
            <p className={styles.meta}>
              {item.yearLabel} · {fmt.format(item.views)} consultas
            </p>
            <AccessBadge access={item.best} />
          </li>
        ))}
      </ol>
    </section>
  );
}
