import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLibraryPage, listMunicipalitySlugs } from '@/lib/data';
import { BookGrid } from '@/components/catalogue/BookGrid';
import { LibraryMap } from '@/components/map/LibraryMap';
import { pageMeta } from '@/lib/seo';
import styles from './page.module.css';

export async function generateStaticParams() {
  return (await listMunicipalitySlugs()).map((municipio) => ({ municipio }));
}

type Props = { params: Promise<{ municipio: string }> };

async function load(params: Props['params']) {
  const { municipio } = await params;
  const page = await getLibraryPage(municipio);
  if (!page) notFound();
  return page;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { library, municipality, district, holdings, pdfs } = await load(params);
  return pageMeta({
    title: library.name,
    description: `${library.name}, em ${municipality.name} (${district.name}): morada, horário e ${holdings} exemplares no catálogo, ${pdfs} em PDF para descarregar.`,
    path: `/bibliotecas/${municipality.slug}`,
  });
}

const fmt = new Intl.NumberFormat('pt-PT');

export default async function LibraryPage({ params }: Props) {
  const { library, municipality, district, holdings, pdfs, highlights, href } = await load(params);
  const catalogue = `/pesquisa?municipio=${municipality.code}`;

  return (
    <div className={`container ${styles.page}`}>
      <p className={styles.back}>
        <Link href={`/bibliotecas#distrito-${district.code}`}>Bibliotecas de {district.name}</Link>
      </p>
      <h1>{library.name}</h1>
      <p className={styles.lead}>
        {municipality.name}, {district.name}
      </p>

      <div className={styles.columns}>
        <section aria-labelledby="contactos-titulo">
          <h2 id="contactos-titulo" className={styles.h2}>
            Morada e contactos
          </h2>
          <dl className={styles.meta}>
            <dt>Morada</dt>
            <dd>{library.address}</dd>
            <dt>Horário</dt>
            <dd>{library.hours}</dd>
            {library.phone && (
              <>
                <dt>Telefone</dt>
                <dd>
                  <a href={`tel:${library.phone.replace(/\s/g, '')}`}>{library.phone}</a>
                </dd>
              </>
            )}
            {library.email && (
              <>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${library.email}`}>{library.email}</a>
                </dd>
              </>
            )}
            {library.website && (
              <>
                <dt>Sítio web</dt>
                <dd>
                  <a href={library.website}>{library.website.replace(/^https?:\/\//, '')}</a>
                </dd>
              </>
            )}
          </dl>
          <p className={styles.demo}>Morada e contactos fictícios (demonstração).</p>
        </section>

        <section aria-labelledby="acervo-titulo" className={styles.stats}>
          <h2 id="acervo-titulo" className={styles.h2}>
            No catálogo
          </h2>
          <p>
            <strong>{fmt.format(holdings)}</strong> exemplares, dos quais <strong>{fmt.format(pdfs)}</strong> em PDF para
            descarregar.
          </p>
          <p>
            <Link href={catalogue} className="btn btn-primary">
              Ver os livros desta biblioteca
            </Link>
          </p>
        </section>
      </div>

      <LibraryMap
        single
        label={`Mapa com a localização da ${library.name}`}
        markers={[{ id: library.id, name: library.name, href, lat: library.lat, lon: library.lon, detail: `${pdfs} PDF` }]}
      />

      {highlights.length > 0 && (
        <section aria-labelledby="destaques-titulo">
          <h2 id="destaques-titulo" className={styles.h2}>
            Em destaque
          </h2>
          <BookGrid cards={highlights} headingLevel="h3" />
        </section>
      )}
    </div>
  );
}
