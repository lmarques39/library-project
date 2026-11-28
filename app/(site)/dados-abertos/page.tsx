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
        <table className={styles.table}>
          <caption>Campos de catalogo.csv e catalogo.json</caption>
          <thead>
            <tr>
              <th scope="col">Campo</th>
              <th scope="col">Tipo</th>
              <th scope="col">Descrição</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row"><code>id</code></th>
              <td>número</td>
              <td>Identificador da edição. Faz parte do endereço da página do livro.</td>
            </tr>
            <tr>
              <th scope="row"><code>titulo</code></th>
              <td>texto</td>
              <td>Título da edição, na língua dessa edição (uma tradução tem o título traduzido).</td>
            </tr>
            <tr>
              <th scope="row"><code>subtitulo</code></th>
              <td>texto ou vazio</td>
              <td>Subtítulo ou menção de edição, por exemplo «edição anotada».</td>
            </tr>
            <tr>
              <th scope="row"><code>autores</code></th>
              <td>texto</td>
              <td>Nomes dos autores da obra, separados por ponto e vírgula.</td>
            </tr>
            <tr>
              <th scope="row"><code>editor</code></th>
              <td>texto</td>
              <td>Nome da editora ou tipografia (fictício).</td>
            </tr>
            <tr>
              <th scope="row"><code>local</code></th>
              <td>texto</td>
              <td>Local de edição.</td>
            </tr>
            <tr>
              <th scope="row"><code>ano</code></th>
              <td>número</td>
              <td>Ano desta edição (não o da primeira publicação da obra).</td>
            </tr>
            <tr>
              <th scope="row"><code>isbn</code></th>
              <td>texto ou vazio</td>
              <td>
                ISBN com hífenes: 10 algarismos de 1972 a 2006 e 13 a partir de 2007. As edições anteriores a 1972 não
                têm ISBN.
              </td>
            </tr>
            <tr>
              <th scope="row"><code>lingua</code></th>
              <td>texto</td>
              <td>Código da língua da edição: <code>pt</code>, <code>en</code>, <code>es</code>, <code>fr</code>, <code>it</code> ou <code>la</code>.</td>
            </tr>
            <tr>
              <th scope="row"><code>paginas</code></th>
              <td>número</td>
              <td>Número de páginas.</td>
            </tr>
            <tr>
              <th scope="row"><code>assuntos</code></th>
              <td>texto</td>
              <td>Assuntos da obra (classificação CDU), separados por ponto e vírgula.</td>
            </tr>
            <tr>
              <th scope="row"><code>bibliotecas</code></th>
              <td>texto</td>
              <td>Bibliotecas que têm um exemplar desta edição, separadas por ponto e vírgula.</td>
            </tr>
            <tr>
              <th scope="row"><code>pdf_disponivel</code></th>
              <td>verdadeiro ou falso</td>
              <td>Se pelo menos um exemplar pode ser descarregado em PDF.</td>
            </tr>
            <tr>
              <th scope="row"><code>url</code></th>
              <td>texto</td>
              <td>Caminho da página do livro neste sítio.</td>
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
