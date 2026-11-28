import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './(site)/fonts.css';
import './(site)/globals.css';
import { SITE_NAME } from '@/lib/labels';
import { SiteDocument } from '@/components/shell/SiteDocument';

// Unmatched URLs anywhere in the app (the site and /admin have separate root layouts).
export const metadata: Metadata = { title: `Página não encontrada – ${SITE_NAME}`, robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, colorScheme: 'light dark' };

export default function GlobalNotFound() {
  return (
    <SiteDocument>
      <div className="container prose">
        <h1>Página não encontrada</h1>
        <p>O endereço pode estar errado ou a página pode ter mudado de lugar.</p>
        <p>
          <Link href="/pesquisa">Pesquisar no catálogo</Link> ou <Link href="/">voltar à página inicial</Link>.
        </p>
      </div>
    </SiteDocument>
  );
}
