'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './Shelf.module.css';

const MESSAGES = {
  invalid: 'Nome de utilizador, email ou palavra-passe incorretos. Verifique os dados e tente de novo.',
  locked: 'Conta bloqueada temporariamente por demasiadas tentativas falhadas. Tente dentro de 15 minutos.',
  tooMany: 'Demasiados pedidos. Aguarde um momento e tente de novo.',
  network: 'Não foi possível ligar ao servidor. Verifique a ligação à internet e tente de novo.',
  other: 'Não foi possível iniciar sessão. Tente de novo dentro de instantes.',
} as const;

/**
 * Login form. It posts to Payload's own endpoint (HttpOnly, SameSite=Strict cookie, 5-attempt
 * lockout) from the same origin, then loads `next` (already validated on the server) so the
 * server reads the new cookie. An error is announced (role="alert") and receives focus.
 */
export function LoginForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/users/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        // Payload matches `username` against both the username and the email (allowEmailLogin).
        body: JSON.stringify({ username: String(form.get('username') ?? '').trim(), password: String(form.get('password') ?? '') }),
      });
      if (res.ok) {
        window.location.assign(next);
        return;
      }
      const body = (await res.json().catch(() => null)) as { errors?: { message?: string }[] } | null;
      const text = body?.errors?.map((e) => e.message).join(' ') ?? '';
      if (/locked/i.test(text)) setError(MESSAGES.locked);
      else if (res.status === 401 || res.status === 400) setError(MESSAGES.invalid);
      else if (res.status === 429) setError(MESSAGES.tooMany);
      else setError(MESSAGES.other);
    } catch {
      setError(MESSAGES.network);
    }
    setBusy(false);
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} aria-label="Entrar na área da família">
      {error && (
        <div id="entrar-erro" ref={errorRef} role="alert" tabIndex={-1} className={styles.error}>
          {error}
        </div>
      )}
      <div>
        <label htmlFor="entrar-utilizador" className="field-label">
          Nome de utilizador ou email
        </label>
        <input
          id="entrar-utilizador"
          name="username"
          type="text"
          className="input"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          aria-describedby={error ? 'entrar-erro' : undefined}
        />
      </div>
      <div>
        <label htmlFor="entrar-palavra-passe" className="field-label">
          Palavra-passe
        </label>
        <input
          id="entrar-palavra-passe"
          name="password"
          type="password"
          className="input"
          autoComplete="current-password"
          required
          aria-describedby={error ? 'entrar-erro' : undefined}
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'A entrar…' : 'Entrar'}
      </button>
    </form>
  );
}
