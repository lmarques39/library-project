import Link from 'next/link';
import type { SearchDoc } from '@/lib/schemas';
import { LANGUAGE_LABELS } from '@/lib/labels';
import { AccessBadge } from '@/components/catalogue/AccessBadge';
import { Cover } from '@/components/catalogue/Cover';
import styles from './Search.module.css';

export function ResultList({ hits, start }: { hits: SearchDoc[]; start: number }) {
  return (
    <ol className={styles.results} start={start} role="list">
      {hits.map((doc) => (
        <li key={doc.id} className={styles.card}>
          <Cover title={doc.title} author={doc.authors} seed={String(doc.id)} src={doc.cover} />
          <div className={styles.cardBody}>
            {/* One link per card, stretched over it with ::after; no nested interactives. */}
            <h3 className={styles.cardTitle}>
              <Link href={doc.href} className={styles.titleLink} lang={doc.lang === 'pt' ? undefined : doc.lang}>
                {doc.title}
                {/* Many editions share a title: the year and publisher make each link's name distinct. */}
                <span className="visually-hidden">
                  , {doc.year}, {doc.publisher}
                </span>
              </Link>
            </h3>
            {doc.subtitle && <p className={styles.subtitle}>{doc.subtitle}</p>}
            <p className={styles.authors}>{doc.authors.replaceAll(';', ',')}</p>
            <dl className={styles.facts}>
              <div>
                <dt>Ano</dt>
                <dd>{doc.year}</dd>
              </div>
              <div>
                <dt>Língua</dt>
                <dd>{LANGUAGE_LABELS[doc.lang]}</dd>
              </div>
              <div>
                <dt>Existe em</dt>
                <dd>
                  {doc.library}
                  {doc.otherLibraries > 0 &&
                    ` e mais ${doc.otherLibraries} ${doc.otherLibraries === 1 ? 'biblioteca' : 'bibliotecas'}`}
                </dd>
              </div>
            </dl>
            <AccessBadge access={doc.best} />
          </div>
        </li>
      ))}
    </ol>
  );
}
