'use client';

import Link from 'next/link';
import './(site)/fonts.css';
import './(site)/globals.css';

// Last-resort error page (replaces the root layout). Next's built-in one uses
// inline styles, which the site's Content-Security-Policy does not allow.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-PT">
      <body>
        <main id="main" className="container prose">
          <h1>Ocorreu um erro</h1>
          <p>Não foi possível mostrar esta página. Tente novamente dentro de momentos.</p>
          <p>
            <button type="button" className="btn btn-primary" onClick={() => reset()}>
              Tentar novamente
            </button>{' '}
            <Link href="/">Voltar à página inicial</Link>
          </p>
        </main>
      </body>
    </html>
  );
}
