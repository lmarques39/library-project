/* The ARIA roles keep the table semantics when the CSS stacks the rows on phones (display changes drop them in some browsers). */
/* eslint-disable jsx-a11y/no-interactive-element-to-noninteractive-role, jsx-a11y/no-redundant-roles */
import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/shell/Prose.module.css';

export const metadata: Metadata = pageMeta({
  title: 'Dados abertos',
  description: 'Os metadados do catálogo em CSV e JSON, com a descrição de cada campo, para reutilizar livremente (CC0).',
  path: '/dados-abertos',
});

export default function OpenDataPage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>Dados abertos</h1>
      <p className={styles.lead}>Os metadados do catálogo, para reutilizar livremente.</p>
      <p className={styles.callout}>
        Nesta demonstração os dados são fictícios. São disponibilizados com a licença{' '}
        <a href="https://creativecommons.org/publicdomain/zero/1.0/deed.pt">CC0 1.0</a> (domínio público).
      </p>

      <h2>Descarregar o catálogo</h2>
      <ul className={styles.downloads}>
        <li>
          <a className="btn" href="/dados/catalogo.csv" download>
            Catálogo em CSV
          </a>
        </li>
        <li>
          <a className="btn" href="/dados/catalogo.json">
            Catálogo em JSON
          </a>
        </li>
      </ul>
      <p>
        Cada linha ou registo é uma edição. O CSV usa a vírgula como separador, texto UTF-8 e aspas nos valores que
        contêm vírgulas; os valores múltiplos (autores, assuntos, bibliotecas) vêm separados por ponto e vírgula. O JSON
        tem a licença, um aviso e a lista de <code>registos</code>, com os mesmos campos.
      </p>

      <h2>Campos do catálogo</h2>
      <div className={styles.tableWrap}>
        <table className={styles.table} role="table">
          <caption>Campos de catalogo.csv e catalogo.json</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Campo</th>
              <th scope="col" role="columnheader">Tipo</th>
              <th scope="col" role="columnheader">Descrição</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr role="row">
              <th scope="row" role="rowheader"><code>id</code></th>
              <td role="cell">número</td>
              <td role="cell">Identificador da edição. Faz parte do endereço da página do livro.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>titulo</code></th>
              <td role="cell">texto</td>
              <td role="cell">Título da edição, na língua dessa edição (uma tradução tem o título traduzido).</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>subtitulo</code></th>
              <td role="cell">texto ou vazio</td>
              <td role="cell">Subtítulo ou menção de edição, por exemplo «edição anotada».</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>autores</code></th>
              <td role="cell">texto</td>
              <td role="cell">Nomes dos autores da obra, separados por ponto e vírgula.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>editor</code></th>
              <td role="cell">texto</td>
              <td role="cell">Nome da editora ou tipografia (fictício).</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>local</code></th>
              <td role="cell">texto</td>
              <td role="cell">Local de edição.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>ano</code></th>
              <td role="cell">número</td>
              <td role="cell">Ano desta edição (não o da primeira publicação da obra).</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>isbn</code></th>
              <td role="cell">texto ou vazio</td>
              <td role="cell">
                ISBN com hífenes: 10 algarismos de 1972 a 2006 e 13 a partir de 2007. As edições anteriores a 1972 não
                têm ISBN.
              </td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>lingua</code></th>
              <td role="cell">texto</td>
              <td role="cell">Código da língua da edição: <code>pt</code>, <code>en</code>, <code>es</code>, <code>fr</code>, <code>it</code> ou <code>la</code>.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>paginas</code></th>
              <td role="cell">número</td>
              <td role="cell">Número de páginas.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>assuntos</code></th>
              <td role="cell">texto</td>
              <td role="cell">Assuntos da obra (classificação CDU), separados por ponto e vírgula.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>bibliotecas</code></th>
              <td role="cell">texto</td>
              <td role="cell">Bibliotecas que têm um exemplar desta edição, separadas por ponto e vírgula.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>pdf_disponivel</code></th>
              <td role="cell">verdadeiro ou falso</td>
              <td role="cell">Se pelo menos um exemplar pode ser descarregado em PDF.</td>
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader"><code>url</code></th>
              <td role="cell">texto</td>
              <td role="cell">Caminho da página do livro neste sítio.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Índice de pesquisa</h2>
      <p>
        <a href="/dados/pesquisa.json">
          <code>/dados/pesquisa.json</code>
        </a>{' '}
        é o índice que o navegador descarrega para pesquisar sem recarregar a página. Tem uma lista <code>docs</code> (uma
        entrada por edição: título, subtítulo, língua, autores, ano, editor, local, assuntos, época, distritos e municípios,
        estados de acesso, a primeira biblioteca e o número das outras) e as listas de opções dos filtros em{' '}
        <code>labels</code>. É um formato de uso interno e pode mudar; para reutilizar os dados, prefira o catálogo.
      </p>

      <h2>API</h2>
      <p>
        Os registos também estão disponíveis em JSON, só para leitura, através da API do catálogo. Por exemplo:{' '}
        {/* A JSON API route, not a page. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/editions?limit=10&depth=0">
          <code>/api/editions?limit=10</code>
        </a>{' '}
        (edições), <code>/api/persons</code> (autores) e <code>/api/libraries</code> (bibliotecas). Os ficheiros PDF não estão
        na API: descarregam-se a partir da página de cada livro.
      </p>
    </div>
  );
}
