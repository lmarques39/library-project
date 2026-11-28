import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTheme, listThemes } from '@/lib/data';
import { pageMeta } from '@/lib/seo';
import { BookGrid } from '@/components/catalogue/BookGrid';

export async function generateStaticParams() {
  return (await listThemes()).map((t) => ({ slug: t.id }));
}

type Props = { params: Promise<{ slug: string }> };

async function load(params: Props['params']) {
  const { slug } = await params;
  const theme = await getTheme(slug);
  if (!theme) notFound();
  return theme;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { theme } = await load(params);
  return pageMeta({
    title: `Tema: ${theme.title}`,
    description: `${theme.description} ${theme.workIds.length} obras para descobrir no catálogo.`,
    path: `/temas/${theme.id}`,
  });
}

export default async function ThemePage({ params }: Props) {
  const { theme, works } = await load(params);
  const spans = new Map(works.map((w) => [w.card.id, w.span]));
  return (
    <div className="container">
      <p className="back-link-row">
        <Link href="/temas" className="back-link">
          Todos os temas
        </Link>
      </p>
      <h1>{theme.title}</h1>
      <p className="prose page-intro-spaced">
        {theme.description}
      </p>
      <h2 className="visually-hidden">Obras deste tema</h2>
      <BookGrid
        cards={works.map((w) => w.card)}
        headingLevel="h3"
        extra={(c) => ` · ${spans.get(c.id) ?? ''}`}
      />
    </div>
  );
}
