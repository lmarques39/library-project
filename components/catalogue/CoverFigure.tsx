import type { CoverImage } from '@/lib/data';
import styles from './CoverFigure.module.css';

/**
 * The cover on a book page: meaningful alt text from the CMS, plus the credit
 * and licence the image's licence requires, with a link to its source.
 * `priority` marks the image as the page's main one (loaded first, not lazily).
 */
export function CoverFigure({
  cover,
  note = null,
  priority = false,
}: {
  /** Without a credit (the private shelf's covers) only the image is shown, no caption. */
  cover: Pick<CoverImage, 'src' | 'alt' | 'width' | 'height'> & Partial<Pick<CoverImage, 'credit' | 'license' | 'licenseUrl' | 'sourceUrl'>>;
  /** Set when the image shows another edition than the one on the page, e.g. "Folha de rosto da 1.ª edição (1572), não desta edição." */
  note?: string | null;
  priority?: boolean;
}) {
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
      {cover.credit && cover.sourceUrl && (
        <figcaption className={styles.caption}>
          {note && <strong className={styles.note}>{note} </strong>}
          Capa: {cover.credit}.{' '}
          {cover.licenseUrl ? <a href={cover.licenseUrl} rel="noopener">{cover.license}</a> : cover.license}.{' '}
          <a href={cover.sourceUrl} rel="noopener" className={styles.source}>
            Fonte
            <span className="visually-hidden"> da imagem (sítio externo)</span>
          </a>
        </figcaption>
      )}
    </figure>
  );
}
