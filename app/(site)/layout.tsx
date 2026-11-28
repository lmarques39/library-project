import type { Metadata, Viewport } from 'next';
import './fonts.css';
import './globals.css';
import { SITE_NAME } from '@/lib/labels';
import { baseUrl } from '@/lib/seo';
import { SiteDocument } from '@/components/shell/SiteDocument';

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl()),
  title: { default: SITE_NAME, template: `%s – ${SITE_NAME}` },
  description: 'Catálogo único dos livros em PDF das bibliotecas municipais portuguesas (demonstração com dados fictícios).',
  applicationName: SITE_NAME,
  robots: { index: false, follow: false }, // demo with fictional data
};

// No maximum-scale / user-scalable: zoom must never be blocked (PLAN.md §3).
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark' };

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteDocument>{children}</SiteDocument>;
}
