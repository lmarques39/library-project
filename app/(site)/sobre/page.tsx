import type { Metadata } from 'next';
import Link from 'next/link';
import { getStats } from '@/lib/data';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/shell/Prose.module.css';

export const metadata: Metadata = pageMeta({
  title: 'Sobre',
  description:
    'A Biblioteca Geral da Tuga é um catálogo único dos livros em PDF das bibliotecas municipais portuguesas (demonstração com dados fictícios).',
  path: '/sobre',
});

const fmt = new Intl.NumberFormat('pt-PT');

export default async function AboutPage() {
  const s = await getStats();
  return (
    <div className={`container ${styles.page}`}>
      <h1>Sobre a Biblioteca Geral da Tuga</h1>
      <p className={styles.lead}>Um catálogo único dos livros em PDF que as bibliotecas municipais portuguesas guardam.</p>
      <p>
        Hoje, quem procura um livro digitalizado tem de visitar o sítio de cada biblioteca, cada um com o seu desenho e o seu
        motor de pesquisa. A Biblioteca Geral da Tuga junta esses catálogos num só lugar, simples de usar em qualquer ecrã e
        acessível a todas as pessoas.
      </p>
      <p className={styles.callout}>
        <strong>Isto é uma demonstração.</strong> Os autores e os títulos são reais e estão em domínio público, mas as
        edições, as bibliotecas e as existências ({fmt.format(s.editions)} edições, {s.libraries} bibliotecas) são fictícias.
        {fmt.format(s.editionsWithPdf)} edições têm PDF para descarregar ({fmt.format(s.pdfs)} exemplares nas bibliotecas) e{' '}
        {s.fullTexts} obras têm o texto integral gratuito. Esses PDF têm o texto integral das obras, obtido de fontes
        livres: o Project Gutenberg e o Wikisource. Quando uma edição não é livre, mostramos a página da editora onde pode
        ser vista e comprada.
      </p>

      <h2>O que pode fazer</h2>
      <ul>
        <li>
          <Link href="/pesquisa">Pesquisar</Link> por título, autor, editor ou assunto, com filtros por língua, época,
          assunto, distrito e tipo de acesso.
        </li>
        <li>Ver em que bibliotecas existe cada edição e se pode ser descarregada ou só consultada no local.</li>
        <li>
          Descarregar em PDF as obras em domínio público, ou o «texto integral» gratuito (Project Gutenberg e Wikisource)
          quando a edição não pode ser descarregada.
        </li>
        <li>
          Ver as capas de algumas obras, sempre com o crédito e a licença. A imagem pode ser de outra edição da mesma
          obra, e a legenda di-lo. Saiba mais na <Link href="/ajuda#capas">ajuda</Link>.
        </li>
        <li>
          Explorar <Link href="/autores">autores</Link>, <Link href="/temas">temas</Link> e{' '}
          <Link href="/bibliotecas">bibliotecas</Link>.
        </li>
      </ul>

      <h2>Privacidade</h2>
      <p>
        Este sítio não usa cookies nem rastreadores e não recolhe dados pessoais de quem o visita. O mapa só contacta o
        serviço de mapas (OpenFreeMap, alojado na União Europeia) depois de carregar em «Mostrar o mapa». A preferência de
        modo escuro fica guardada apenas no seu navegador.
      </p>

      <h2>Para as bibliotecas</h2>
      <p>
        As equipas das bibliotecas gerem os exemplares e os PDF da sua biblioteca na área reservada. Um PDF só fica
        disponível para descarregar quando a obra está em domínio público e o ficheiro foi carregado.
      </p>
      <p>
        {/* /admin has its own root layout (Payload): a full page load is intended. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin">Entrar na área reservada</a>
      </p>

      <h2>Acessibilidade</h2>
      <p>
        O objetivo é cumprir as WCAG 2.1 nível AA. Consulte a{' '}
        <Link href="/acessibilidade">Declaração de Acessibilidade e Usabilidade</Link>.
      </p>
    </div>
  );
}
