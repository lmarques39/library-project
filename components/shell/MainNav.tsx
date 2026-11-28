'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import styles from './MainNav.module.css';

const ITEMS = [
  { href: '/pesquisa', label: 'Catálogo', match: ['/pesquisa', '/livro'] },
  { href: '/temas', label: 'Temas', match: ['/temas'] },
  { href: '/autores', label: 'Autores', match: ['/autores', '/autor'] },
  { href: '/bibliotecas', label: 'Bibliotecas', match: ['/bibliotecas'] },
  { href: '/sobre', label: 'Sobre/Ajuda', match: ['/sobre', '/ajuda'] },
] as const;

const NAV_ID = 'menu-principal';
const noop = () => () => {};

/**
 * Main navigation. Below 64em it becomes a disclosure: a "Menu" button
 * (aria-expanded / aria-controls) that shows the links right after it in the DOM.
 * Progressive enhancement: until hydration (and without JS) the button is hidden
 * and the links are simply visible, so the navigation is always reachable.
 */
export function MainNav() {
  const pathname = usePathname();
  // false on the server and until hydration, true afterwards (no setState in an effect).
  const enhanced = useSyncExternalStore(noop, () => true, () => false);
  // The menu is open for one pathname only: navigating closes it.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const setOpen = (next: boolean | ((o: boolean) => boolean)) =>
    setOpenFor((cur) => ((typeof next === 'function' ? next(cur === pathname) : next) ? pathname : null));
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpenFor(null);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`btn ${styles.menuButton}`}
        aria-expanded={open}
        aria-controls={NAV_ID}
        hidden={!enhanced}
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <path
            d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <span>Menu</span>
      </button>
      <nav id={NAV_ID} aria-label="Principal" className={styles.nav} data-collapsed={enhanced ? !open : undefined}>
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
    </>
  );
}
