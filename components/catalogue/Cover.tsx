import styles from './Cover.module.css';

const TONES = ['green', 'oxblood', 'gold', 'ink'] as const;

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Cover shown on cards. With `src` it is the real image (the work's cover from
 * the CMS); without it, a typographic placeholder. Either way it is purely
 * decorative (the title is right next to it), so the image has alt="" and the
 * placeholder is hidden from assistive technology. The book page shows the
 * meaningful alt text and the licence instead (see CoverFigure).
 */
export function Cover({ title, author, seed, src }: { title: string; author: string; seed: string; src?: string | null }) {
  if (src) {
    return (
      <div className={styles.photo}>
        {/* Own-origin file already resized by the CMS; the 2:3 box reserves the space (no layout shift). */}
        {/* eslint-disable-next-line @next/next/no-img-element -- own-origin file, already resized by the CMS */}
        <img src={src} alt="" width={200} height={300} loading="lazy" decoding="async" />
      </div>
    );
  }
  const tone = TONES[hash(seed) % TONES.length]!;
  const surname = author.split(';')[0]?.trim().split(' ').at(-1) ?? '';
  return (
    <div className={`${styles.cover} ${styles[tone]}`} aria-hidden="true">
      <span className={styles.author}>{surname}</span>
      <span className={styles.rule} />
      <span className={styles.title}>{title}</span>
    </div>
  );
}
