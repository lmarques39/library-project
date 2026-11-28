'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from './Shelf.module.css';

/**
 * Ends the session with Payload's logout endpoint (a POST, never a link: a GET must not have side
 * effects) and goes to the home page. Rendered inside a form so it works with Enter and the keyboard.
 */
export function LogoutButton({ label = 'Sair' }: { label?: string }) {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      const res = await fetch('/api/users/logout', { method: 'POST', credentials: 'same-origin' });
      // 400 means there was no session left: also fine.
      if (res.ok || res.status === 400) {
        router.push('/');
        router.refresh();
        return;
      }
    } catch {
      /* shown below */
    }
    setError(true);
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className={styles.logout}>
      <button type="submit" className="btn" disabled={busy}>
        {label}
      </button>
      {error && (
        <p role="alert" className={styles.error}>
          Não foi possível terminar a sessão. Tente de novo.
        </p>
      )}
    </form>
  );
}
