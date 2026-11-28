import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  FREE_SOURCES,
  getRecord,
  libraryHref,
  listRecordRefs,
  moreByAuthors,
  parseRecordRef,
  personHref,
  recordHref,
} from '@/lib/data';
import { LANGUAGE_LABELS } from '@/lib/labels';
import { citeAPA, citeNP405, formatBytes, formatDate } from '@/lib/format';
import type { Rights } from '@/lib/schemas';
import { AccessBadge } from '@/components/catalogue/AccessBadge';
import { BookGrid } from '@/components/catalogue/BookGrid';
import { CopyField } from '@/components/catalogue/CopyField';
import { CoverFigure } from '@/components/catalogue/CoverFigure';
import { pageMeta } from '@/lib/seo';
import { coverNote } from '@/lib/cover-edition';
import { Cover } from '@/components/catalogue/Cover';
import styles from './page.module.css';
import { siteUrl as resolveSiteUrl } from '@/lib/site-url';

// Prerendered at build; editions created later in /admin render on first visit.
export async function generateStaticParams() {
  return (await listRecordRefs()).map((ref) => ({ ref }));
}

type Props = { params: Promise<{ ref: string }> };

async function load(params: Props['params']) {
  const { ref } = await params;
  const id = parseRecordRef(ref);
  const record = id === null ? undefined : await getRecord(id);
  if (!record) notFound();
  // Permalinks survive title changes: /livro/12-old-slug → /livro/12-new-slug.
  const canonical = recordHref(record.edition);
  if (`/livro/${ref}` !== canonical) permanentRedirect(canonical);
  return record;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { edition, work, authors, holdings } = await load(params);
  const names = authors.map((a) => a.name).join(', ');
  const pdf = holdings.some((h) => h.downloadable);
  return pageMeta({
    title: `${edition.title} (${edition.year}), ${names}`,
    description: `${edition.title}, de ${names}. Edição de ${edition.publisher}, ${edition.place}, ${edition.year}. Veja em que bibliotecas municipais existe${pdf ? ' e descarregue o PDF' : ''}.`,
    path: recordHref(edition),
    type: 'book',
    image: work.cover ? { url: work.cover.src, alt: work.cover.alt } : undefined,
  });
}

const RIGHTS_NOTES: Record<Rights, { title: string; text: string }> = {
  public_domain: {
    title: 'Domínio público',
    text: 'Em Portugal, os direitos patrimoniais de autor caducam 70 anos após a morte do autor. O PDF desta edição pode ser descarregado, copiado e partilhado livremente.',
  },
  in_copyright: {
    title: 'Protegida por direitos de autor',
    text: 'Esta edição (por exemplo, uma tradução ou uma edição crítica recente) ainda está protegida. Pode ser consultada na biblioteca, mas o PDF não pode ser distribuído.',
  },
  orphan: {
    title: 'Obra órfã',
    text: 'Não foi possível identificar ou localizar os titulares de direitos. Por precaução, só pode ser consultada no local.',
  },
  unknown: {
    title: 'Direitos por confirmar',
    text: 'A situação de direitos desta edição ainda não foi verificada. Até lá, só pode ser consultada no local.',
  },
};

export default async function RecordPage({ params }: Props) {
  const record = await load(params);
  const { edition, work, authors, subjects, holdings } = record;
  const more = await moreByAuthors(record);
  const lang = edition.language === 'pt' ? undefined : edition.language;
  const authorNames = authors.map((a) => a.name);
  const siteUrl = resolveSiteUrl() ?? 'http://localhost:3000';
  const permalink = `${siteUrl}${recordHref(edition)}`;
  const downloadable = holdings.filter((h) => h.downloadable);
  // One source for the rights text and the download button: a PDF is offered
  // only for public-domain items, so any downloadable copy means public domain.
  const rights: Rights = downloadable.length > 0 ? 'public_domain' : (holdings[0]?.item.rights ?? 'unknown');
  const cover = work.cover;
  const coverCaveat = cover ? coverNote(cover, edition, work.originalLanguage) : null;
  const free = work.freeText;
  // Publisher pages: same language as this edition first.
  const buyLinks = [...work.buyLinks].sort(
    (a, b) => Number(b.language === edition.language) - Number(a.language === edition.language),
  );

  return (
    <article className={`container ${styles.record}`}>
      <p className={styles.back}>
        <Link href="/pesquisa">Voltar à pesquisa</Link>
      </p>

      {/* DOM order = reading order: title and author first, then the cover (grid areas place it beside the title on wide screens). */}
      <div className={styles.top}>
        <header className={styles.head}>
          <h1 lang={lang}>{edition.title}</h1>
          {edition.subtitle && <p className={styles.subtitle}>{edition.subtitle}</p>}
          <p className={styles.authors}>
            {authors.map((a, i) => (
              <span key={a.id}>
                {i > 0 && ', '}
                <Link href={personHref(a)}>{a.name}</Link>
              </span>
            ))}
          </p>
          <p className={styles.summary}>
            {edition.publisher}, {edition.place}, {edition.year} ·{' '}
            {downloadable.length > 0 ? (
              <a href="#existencias">
                PDF disponível em {downloadable.length === 1 ? '1 biblioteca' : `${downloadable.length} bibliotecas`}
              </a>
            ) : (
              <a href="#existencias">Ver onde existe</a>
            )}
          </p>
        </header>
        <div className={styles.coverArea}>
          {cover ? (
            <CoverFigure cover={cover} note={coverCaveat} priority />
          ) : (
            <div className={styles.fallbackCover}>
              <Cover title={edition.title} author={authorNames.join('; ')} seed={String(edition.id)} />
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="dados-titulo">
        <h2 id="dados-titulo" className={styles.h2}>
          Dados da edição
        </h2>
        <dl className={styles.meta}>
          <dt>Autor{authors.length > 1 ? 'es' : ''}</dt>
          <dd>{authorNames.join('; ')}</dd>
          <dt>Editor</dt>
          <dd>{edition.publisher}</dd>
          <dt>Local</dt>
          <dd>{edition.place}</dd>
          <dt>Ano</dt>
          <dd>{edition.year}</dd>
          <dt>Língua</dt>
          <dd>{LANGUAGE_LABELS[edition.language]}</dd>
          {edition.language !== work.originalLanguage && (
            <>
              <dt>Título original</dt>
              <dd lang={work.originalLanguage === 'pt' ? undefined : work.originalLanguage}>{work.title}</dd>
            </>
          )}
          <dt>Primeira publicação da obra</dt>
          <dd>{work.firstPublished}</dd>
          <dt>Páginas</dt>
          <dd>{edition.pages}</dd>
          {edition.isbn && (
            <>
              <dt>ISBN</dt>
              <dd>{edition.isbn}</dd>
            </>
          )}
          <dt>Assuntos</dt>
          <dd>
            <ul role="list" className={styles.subjects}>
              {subjects.map((s) => (
                <li key={s.id}>
                  <Link href={`/pesquisa?assunto=${s.id}`}>{s.label}</Link> <span className="muted">(CDU {s.code})</span>
                </li>
              ))}
            </ul>
          </dd>
        </dl>
      </section>

      <section aria-labelledby="existencias-titulo" id="existencias">
        <h2 id="existencias-titulo" className={styles.h2}>
          Existe em…
        </h2>
        <ul role="list" className={styles.holdings}>
          {holdings.map(({ item, library, municipality, district, downloadable: canDownload }) => (
            <li key={item.id} className={styles.holding}>
              <div className={styles.holdingInfo}>
                <p className={styles.libName}>
                  <Link href={libraryHref(municipality)}>{library.name}</Link>
                </p>
                <p className="muted">
                  {municipality.name}, {district.name} · verificado em {formatDate(item.checkedAt)}
                </p>
              </div>
              <AccessBadge access={canDownload ? 'pdf' : item.access === 'pdf' ? 'local' : item.access} />
              {canDownload && item.file && (
                <a
                  className="btn btn-primary"
                  href={`/descarregar/${item.id}`}
                  download
                  // Starts with the visible text (WCAG 2.5.3) and adds which library's copy it is.
                  aria-label={`Descarregar PDF (${formatBytes(item.file.filesize)}), exemplar da ${library.name}`}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                    <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {`Descarregar PDF (${formatBytes(item.file.filesize)})`}
                </a>
              )}
            </li>
          ))}
        </ul>
        {downloadable.length > 0 && free && (
          <p className={styles.note}>
            O PDF tem o texto integral da obra, obtido de{' '}
            {free.sourceUrl ? <a href={free.sourceUrl}>{FREE_SOURCES[free.source]}</a> : FREE_SOURCES[free.source]}
            {free.license ? ` (${free.license})` : ''}. É uma edição digital, não a digitalização desta edição.
          </p>
        )}
      </section>

      {downloadable.length === 0 && (
        <section aria-labelledby="ler-titulo" className={styles.readOrBuy}>
          <h2 id="ler-titulo" className={styles.h2}>
            {free?.file ? 'Ler gratuitamente' : buyLinks.length ? 'Ver e comprar' : 'Onde ler'}
          </h2>
          {free?.file && (
            <>
              <p>
                Esta edição não pode ser descarregada, mas o texto original da obra
                {work.originalLanguage !== 'pt' ? ` (${LANGUAGE_LABELS[work.originalLanguage].toLowerCase()})` : ''} está em
                domínio público.
              </p>
              <p>
                <a
                  className="btn btn-primary"
                  href={`/descarregar/obra/${work.id}`}
                  download
                  aria-label={`Descarregar o texto integral (PDF, ${formatBytes(free.file.filesize)}): ${work.title}`}
                >
                  {`Descarregar o texto integral (PDF, ${formatBytes(free.file.filesize)})`}
                </a>
              </p>
              <p className={styles.note}>
                Fonte:{' '}
                {free.sourceUrl ? <a href={free.sourceUrl}>{FREE_SOURCES[free.source]}</a> : FREE_SOURCES[free.source]}
                {free.license ? ` (${free.license})` : ''}.
              </p>
            </>
          )}
          {buyLinks.length > 0 && (
            <>
              {free?.file && (
                <h3 className={styles.h3}>Ver e comprar uma edição atual</h3>
              )}
              <p>
                {free?.file
                  ? 'Também pode ver e comprar uma edição atual no sítio da editora:'
                  : 'Esta edição está protegida ou não tem versão gratuita. Pode ver e comprar uma edição atual no sítio da editora:'}
              </p>
              <ul role="list" className={styles.buy}>
                {buyLinks.map((b) => (
                  <li key={b.url}>
                    <a href={b.url} lang={b.language === 'pt' ? undefined : b.language} rel="noopener">
                      <span>{b.title}</span>
                    </a>{' '}
                    <span className="muted">
                      {b.publisher} · {LANGUAGE_LABELS[b.language]}
                    </span>{' '}
                    <span aria-hidden="true">↗</span>
                    <span className="visually-hidden"> (sítio externo)</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!free?.file && buyLinks.length === 0 && (
            <p>Ainda não registámos uma versão gratuita nem uma edição à venda desta obra. Pode consultá-la nas bibliotecas acima.</p>
          )}
        </section>
      )}

      <section aria-labelledby="direitos-titulo" className={styles.rights}>
        <h2 id="direitos-titulo" className={styles.h2}>
          Direitos: {RIGHTS_NOTES[rights].title}
        </h2>
        <p>
          {rights === 'public_domain' && downloadable.length === 0
            ? 'Esta obra está em domínio público, mas nenhuma das bibliotecas disponibiliza ainda o PDF desta edição. Pode consultá-la no local.'
            : RIGHTS_NOTES[rights].text}
        </p>
        {free?.file && rights !== 'public_domain' && (
          <p>
            O texto integral gratuito é o da obra original, que está em domínio público. Esta edição, por ser uma tradução
            ou uma edição recente, mantém a situação indicada acima.
          </p>
        )}
      </section>

      <section aria-labelledby="citar-titulo">
        <h2 id="citar-titulo" className={styles.h2}>
          Citar e partilhar
        </h2>
        <div className={styles.cite}>
          <CopyField label="Ligação permanente" value={permalink} />
          <details className={styles.details}>
            <summary>Ver referências bibliográficas</summary>
            <div className={styles.detailsBody}>
              <CopyField
                label="Referência NP 405"
                multiline
                value={citeNP405(authorNames, edition.title, edition.place, edition.publisher, edition.year, edition.isbn)}
              />
              <CopyField label="Referência APA" multiline value={citeAPA(authorNames, edition.title, edition.publisher, edition.year)} />
            </div>
          </details>
        </div>
      </section>

      {more.length > 0 && (
        <section aria-labelledby="mais-titulo">
          <h2 id="mais-titulo" className={styles.h2}>
            Mais de {authors.length === 1 ? authors[0]!.name : 'os mesmos autores'}
          </h2>
          <BookGrid cards={more} headingLevel="h3" />
        </section>
      )}
    </article>
  );
}
