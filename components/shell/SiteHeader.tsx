import Link from 'next/link';
import { MainNav } from './MainNav';
import { ThemeToggle } from './ThemeToggle';
import { DemoBanner } from './DemoBanner';
import styles from './SiteHeader.module.css';

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <DemoBanner />
      <div className={`container ${styles.bar}`}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            B
          </span>
          <span>
            Biblioteca Geral <span className={styles.brandTail}>da Tuga</span>
          </span>
        </Link>
        <MainNav />
        <ThemeToggle />
      </div>
    </header>
  );
}
