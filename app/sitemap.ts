import type { MetadataRoute } from 'next';
import { listAuthorIds, listMunicipalitySlugs, listRecordRefs, listThemes } from '@/lib/data';
import { absoluteUrl } from '@/lib/seo';

// Lists every public page. While the site is a noindex demo, robots.txt does
// not advertise it; it is ready for the day the noindex is lifted.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [refs, authors, themes, municipalities] = await Promise.all([
    listRecordRefs(),
    listAuthorIds(),
    listThemes(),
    listMunicipalitySlugs(),
  ]);
  const paths = [
    '/',
    '/pesquisa',
    '/pesquisa/avancada',
    '/autores',
    '/temas',
    '/bibliotecas',
    '/sobre',
    '/ajuda',
    '/acessibilidade',
    '/dados-abertos',
    ...authors.map((id) => `/autor/${id}`),
    ...themes.map((t) => `/temas/${t.id}`),
    ...municipalities.map((m) => `/bibliotecas/${m}`),
    ...refs.map((r) => `/livro/${r}`),
  ];
  return paths.map((path) => ({ url: absoluteUrl(path) }));
}
