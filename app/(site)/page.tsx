import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSearch } from '@/components/home/HeroSearch';
import { MostViewed } from '@/components/home/MostViewed';
import { BookGrid } from '@/components/catalogue/BookGrid';
import { getMostViewed, getRecent, getStats, listDistrictStats, listThemes } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { SITE_NAME } from '@/lib/labels';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/home/Home.module.css';

export const metadata: Metadata = {
  ...pageMeta({
    title: SITE_NAME,
    description:
      'Pesquise obras de autores portugueses, descubra em que biblioteca municipal existem e descarregue as que estão em domínio público (demonstração com dados fictícios).',
    path: '/',
  }),
  title: { absolute: SITE_NAME },
};

const fmt = new Intl.NumberFormat('pt-PT');

export default async function HomePage() {
  const [semana, mes, recent, themes, districts, stats] = await Promise.all([
    getMostViewed('semana'),
    getMostViewed('mes'),
    getRecent(8),
    listThemes(),
    listDistrictStats(),
    getStats(),
  ]);
  const addedAt = new Map(recent.map((r) => [r.id, r.addedAt]));

  return (
    <div className="container">
      <section className={styles.intro} aria-labelledby="inicio-titulo">
        <h1 id="inicio-titulo">Os livros das bibliotecas municipais, num só catálogo</h1>
        <p className={styles.lead}>
          Pesquise obras de autores portugueses, descubra em que biblioteca existem e descarregue as que estão em domínio
          público.
        </p>
        <ul role="list" className={styles.stats} aria-label="O catálogo em números">
          <li>
            <strong>{fmt.format(stats.editions)}</strong> edições
          </li>
          <li>
            <strong>{fmt.format(stats.editionsWithPdf)}</strong> edições com PDF
          </li>
          <li>
            <strong>{fmt.format(stats.fullTexts)}</strong> textos integrais gratuitos
          </li>
          <li>
            <strong>{fmt.format(stats.libraries)}</strong> bibliotecas
          </li>
          <li>
            <strong>{fmt.format(stats.authors)}</strong> autores
          </li>
        </ul>
        <HeroSearch />
      </section>

      <MostViewed lists={{ semana, mes }} />

      <section className={styles.section} aria-labelledby="recentes-titulo">
        <div className={styles.sectionHead}>
          <h2 id="recentes-titulo">Acabados de chegar</h2>
          <Link href="/pesquisa?acesso=pdf">
            Ver todos os PDF<span className="visually-hidden"> disponíveis</span>
          </Link>
        </div>
        <BookGrid cards={recent} extra={(c) => ` · acrescentado a ${formatDate(addedAt.get(c.id) ?? '')}`} />
      </section>

      <section className={styles.section} aria-labelledby="temas-titulo">
        <div className={styles.sectionHead}>
          <h2 id="temas-titulo">Por tema</h2>
          <Link href="/temas">Todos os temas</Link>
        </div>
        <ul role="list" className={styles.themes}>
          {themes.map((t) => (
            <li key={t.id} className={styles.theme}>
              <h3>
                <Link href={`/temas/${t.id}`} className={styles.themeLink}>
                  {t.title}
                </Link>
              </h3>
              <p>{t.description}</p>
              <p className="muted">{t.count} obras</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="distritos-titulo">
        <div className={styles.sectionHead}>
          <h2 id="distritos-titulo">Por distrito</h2>
          <Link href="/bibliotecas">Todas as bibliotecas</Link>
        </div>
        <ul role="list" className={styles.districts}>
          {districts.map(({ district, libraries, pdfs }) => (
            <li key={district.code}>
              <Link href={`/bibliotecas#distrito-${district.code}`} className={styles.district}>
                <span className={styles.districtName}>{district.name}</span>
                <span className="muted">
                  {libraries} {libraries === 1 ? 'biblioteca' : 'bibliotecas'} · {fmt.format(pdfs)} PDF
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="como-titulo">
        <h2 id="como-titulo">Como funciona</h2>
        <ol role="list" className={styles.steps}>
          <li>
            <h3>Pesquise</h3>
            <p>Escreva um título, um autor ou um assunto. Use os filtros para escolher a língua, a época ou o distrito.</p>
          </li>
          <li>
            <h3>Veja onde existe</h3>
            <p>Cada livro mostra as bibliotecas municipais que o têm e se pode ser lido em PDF ou só no local.</p>
          </li>
          <li>
            <h3>Descarregue ou visite</h3>
            <p>
              As obras em domínio público descarregam-se em PDF. As outras podem ser consultadas na biblioteca.{' '}
              <Link href="/ajuda">Saiba mais na ajuda</Link>.
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}
