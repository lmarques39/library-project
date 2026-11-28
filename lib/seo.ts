// Shared <head> metadata for the public site: absolute canonical, Open Graph
// and Twitter card in one place so every route gets the same set.
import type { Metadata } from 'next';
import { SITE_NAME } from './labels';
import { siteUrl } from './site-url';

/** Absolute origin of the site (SITE_URL, the Vercel production domain, or localhost in development). */
export const baseUrl = (): string => (siteUrl() ?? 'http://localhost:3000').replace(/\/$/, '');

/** Absolute URL for a site path such as "/livro/12-os-lusiadas". */
export const absoluteUrl = (path: string): string => `${baseUrl()}${path}`;

/** Keeps a meta description to a sensible length, cut at a word boundary. */
export function clip(text: string, max = 158): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

interface PageMeta {
  /** Page title without the site name (the layout's template appends it). */
  title: string;
  description: string;
  path: string;
  image?: { url: string; alt: string };
  type?: 'website' | 'article' | 'book' | 'profile';
}

export function pageMeta({ title, description, path, image, type = 'website' }: PageMeta): Metadata {
  const url = absoluteUrl(path);
  const desc = clip(description);
  return {
    title,
    description: desc,
    alternates: { canonical: url },
    openGraph: {
      title: `${title} – ${SITE_NAME}`,
      description: desc,
      url,
      siteName: SITE_NAME,
      locale: 'pt_PT',
      type,
      ...(image ? { images: [{ url: image.url, alt: image.alt }] } : {}),
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: `${title} – ${SITE_NAME}`, description: desc },
  };
}
