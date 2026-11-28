import type { CoverImage } from '@/lib/data';
import styles from './CoverFigure.module.css';

/**
 * The cover on a book page: meaningful alt text from the CMS, plus the credit
 * and licence the image's licence requires, with a link to its source.
 * `priority` marks the image as the page's main one (loaded first, not lazily).
 */
export function CoverFigure({ cover, priority = false }: { cover: CoverImage; priority?: boolean }) {
  return (
    <figure className={styles.figure}>
      {/* eslint-disable-next-line @next/next/no-img-element -- own-origin file with explicit width/height */}
      <img
        className={styles.image}
        src={cover.src}
        alt={cover.alt}
        width={cover.width}
        height={cover.height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
      />
      <figcaption className={styles.caption}>
        Capa: {cover.credit}.{' '}
        {cover.licenseUrl ? <a href={cover.licenseUrl} rel="noopener">{cover.license}</a> : cover.license}.{' '}
        <a href={cover.sourceUrl} rel="noopener">
          Fonte
          <span className="visually-hidden"> da imagem (sítio externo)</span>
        </a>
      </figcaption>
    </figure>
  );
}
