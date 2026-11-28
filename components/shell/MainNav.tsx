'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './MainNav.module.css';

const ITEMS = [
  { href: '/pesquisa', label: 'Catálogo', match: ['/pesquisa', '/livro'] },
  { href: '/temas', label: 'Temas', match: ['/temas'] },
  { href: '/autores', label: 'Autores', match: ['/autores', '/autor'] },
  { href: '/bibliotecas', label: 'Bibliotecas', match: ['/bibliotecas'] },
  { href: '/sobre', label: 'Sobre/Ajuda', match: ['/sobre', '/ajuda'] },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className={styles.nav}>
      <ul role="list" className={styles.list}>
        {ITEMS.map((item) => {
          const exact = pathname === item.href;
          const section = item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={styles.link}
                aria-current={exact ? 'page' : section ? 'true' : undefined}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
