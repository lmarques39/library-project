import Link from 'next/link';
import styles from './DemoBanner.module.css';

/** Always-visible notice; not dismissible (dismissal would need storage). */
export function DemoBanner() {
  return (
    <div className={styles.banner}>
      <p className="container">
        <strong>Demonstração – dados fictícios.</strong>
        <span className={styles.more}>
          {' '}
          Os registos, as bibliotecas e as existências não são reais. Os PDF têm o texto integral de fontes livres (Project
          Gutenberg e Wikisource). Veja <Link href="/sobre">Sobre</Link>.
        </span>
      </p>
    </div>
  );
}
