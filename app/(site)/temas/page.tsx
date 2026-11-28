import type { Metadata } from 'next';
import Link from 'next/link';
import { listThemes } from '@/lib/data';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/home/Home.module.css';

export const metadata: Metadata = pageMeta({
  title: 'Temas',
  description: 'Coleções organizadas pela equipa do catálogo: um ponto de partida para descobrir autores e obras.',
  path: '/temas',
});

export default async function ThemesPage() {
  const themes = await listThemes();
  return (
    <div className="container">
      <h1>Temas</h1>
      <p className="prose page-intro-spaced">
        Coleções organizadas pela equipa do catálogo: um ponto de partida para descobrir autores e obras.
      </p>
      <ul role="list" className={styles.themes}>
        {themes.map((t) => (
          <li key={t.id} className={styles.theme}>
            <h2>
              <Link href={`/temas/${t.id}`} className={styles.themeLink}>
                {t.title}
              </Link>
            </h2>
            <p>{t.description}</p>
            <p className="muted">{t.count} obras</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
