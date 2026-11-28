'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Route-change accessibility (PLAN.md §6). After a client-side navigation to a
 * new path, move focus to the page's h1 so keyboard and screen-reader users
 * start at the new content. Next.js's built-in route announcer then announces
 * the new document title in a polite live region. Query-string changes (e.g.
 * search filters) never move focus.
 */
export function RouteFocus() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (window.location.hash) return; // in-page links manage their own target
    const target = document.querySelector<HTMLElement>('main h1') ?? document.getElementById('main');
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus();
  }, [pathname]);

  return null;
}
