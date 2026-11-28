import type { Metadata } from 'next';
import Link from 'next/link';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/shell/Prose.module.css';
import { ISSUES_URL } from '@/lib/links';

export const metadata: Metadata = pageMeta({
  title: 'Ajuda',
  description:
    'Como pesquisar, filtrar e descarregar livros no catálogo: o que significam os estados de acesso, o texto integral gratuito e as capas.',
  path: '/ajuda',
});

export default function HelpPage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>Ajuda</h1>
      <p className={styles.lead}>Como pesquisar, filtrar e descarregar livros.</p>

      <nav aria-label="Nesta página">
        <ul>
          <li>
            <a href="#pesquisar">Pesquisar</a>
          </li>
          <li>
            <a href="#filtros">Filtrar resultados</a>
          </li>
          <li>
            <a href="#pdf">Descarregar um PDF</a>
          </li>
          <li>
            <a href="#direitos">Porque é que alguns livros não se podem descarregar?</a>
          </li>
          <li>
            <a href="#texto-integral">«Descarregar o texto integral»</a>
          </li>
          <li>
            <a href="#capas">As capas e a sua licença</a>
          </li>
          <li>
            <a href="#teclado">Usar só o teclado</a>
          </li>
          <li>
            <a href="#contactos">Dúvidas e problemas</a>
          </li>
        </ul>
      </nav>

      <h2 id="pesquisar">Pesquisar</h2>
      <p>
        Escreva um título, um autor, um editor ou um assunto na caixa de pesquisa. Não precisa de acentos: «Eca» encontra
        «Eça». A grafia antiga também funciona: «acção» encontra «ação».
      </p>
      <p>
        Enquanto escreve aparecem sugestões. Use as setas <kbd>↑</kbd> <kbd>↓</kbd> para as percorrer e <kbd>Enter</kbd>{' '}
        para escolher. Para pesquisar campo a campo (título, autor, editor, local e intervalo de anos), use a{' '}
        <Link href="/pesquisa/avancada">pesquisa avançada</Link>.
      </p>

      <h2 id="filtros">Filtrar resultados</h2>
      <p>
        Os filtros estão ao lado dos resultados (ou no botão «Filtros», em ecrãs pequenos). Pode escolher vários valores no
        mesmo grupo: por exemplo, Inglês <em>ou</em> Francês. Grupos diferentes combinam-se: Inglês <em>e</em> Disponível em
        PDF.
      </p>
      <p>
        Os filtros ativos aparecem por cima dos resultados. Para remover um, carregue no seu botão. Os resultados atualizam-se
        sem mudar de página, e o número de resultados é anunciado pelos leitores de ecrã.
      </p>

      <h2 id="pdf">Descarregar um PDF</h2>
      <p>
        Na página de cada livro, a secção «Existe em…» mostra as bibliotecas que o têm. Quando aparece{' '}
        <strong>✓ Disponível em PDF</strong>, o botão «Descarregar PDF» indica o tamanho do ficheiro.
      </p>
      <p>Os outros estados são:</p>
      <ul>
        <li>
          <strong>◷ Só consulta no local</strong>: pode ler o livro na biblioteca.
        </li>
        <li>
          <strong>✕ Indisponível</strong>: o exemplar não está acessível de momento.
        </li>
      </ul>

      <h2 id="direitos">Porque é que alguns livros não se podem descarregar?</h2>
      <p>
        Só disponibilizamos o PDF de obras em domínio público. Em Portugal, os direitos patrimoniais caducam 70 anos depois da
        morte do autor. Traduções e edições críticas recentes podem estar protegidas mesmo quando a obra original já não
        está.
      </p>
      <p>
        Nesses casos, a página do livro mostra, quando existe, o texto original gratuito da obra e ligações para a página
        da editora, onde pode ver e comprar uma edição atual.
      </p>

      <h2 id="texto-integral">«Descarregar o texto integral»</h2>
      <p>
        Quando a edição que escolheu não pode ser descarregada, mas a obra já está em domínio público, a página do livro
        oferece a ligação «Descarregar o texto integral». É um PDF gratuito com o texto completo da obra, gerado a partir
        de duas fontes livres: o <a href="https://www.gutenberg.org/">Project Gutenberg</a> e o{' '}
        <a href="https://pt.wikisource.org/">Wikisource</a>. A página indica a fonte e a licença de cada texto.
      </p>
      <p>
        Este PDF é uma edição digital do texto, não a digitalização da edição que está a ver: a paginação e a grafia podem
        ser diferentes. Nas traduções, o texto é o da obra original.
      </p>

      <h2 id="capas">As capas e a sua licença</h2>
      <p>
        Algumas obras têm uma imagem de capa ou folha de rosto, vinda da Wikimedia Commons e só de imagens que podem ser
        reutilizadas livremente (domínio público ou licenças livres). Debaixo da imagem aparecem o crédito, a licença e a
        ligação «Fonte da imagem».
      </p>
      <p>
        A imagem mostra, em geral, a primeira edição da obra. Quando a edição que está a ver é outra, a legenda di-lo, por
        exemplo «Folha de rosto da 1.ª edição (1572), não desta edição», e nas listas usamos uma capa tipográfica (o nome
        do autor e o título), que é só decorativa.
      </p>

      <h2 id="teclado">Usar só o teclado</h2>
      <dl className={styles.keys}>
        <dt>
          <kbd>Tab</kbd>
        </dt>
        <dd>Avança para a ligação ou o botão seguinte. O primeiro é «Saltar para o conteúdo».</dd>
        <dt>
          <kbd>Shift</kbd> + <kbd>Tab</kbd>
        </dt>
        <dd>Recua.</dd>
        <dt>
          <kbd>Espaço</kbd>
        </dt>
        <dd>Marca ou desmarca um filtro.</dd>
        <dt>
          <kbd>Esc</kbd>
        </dt>
        <dd>Fecha as sugestões ou a janela de filtros.</dd>
        <dt>
          <kbd>←</kbd> <kbd>→</kbd>
        </dt>
        <dd>Num grupo de opções (por exemplo, «Esta semana» ou «Este mês»), muda a opção escolhida.</dd>
      </dl>
      <p>
        O modo escuro liga-se no botão «Modo escuro», no topo da página, e fica guardado neste navegador. Pode ampliar o
        texto até 400% sem perder conteúdo.
      </p>

      <h2 id="contactos">Dúvidas e problemas</h2>
      <p>
        Esta demonstração não tem endereço de e-mail. Dúvidas, sugestões e problemas (incluindo de acessibilidade)
        comunicam-se nas <a href={ISSUES_URL}>Issues do projeto no GitHub (sítio externo)</a>. É preciso uma conta GitHub e
        as mensagens são públicas: não escreva dados pessoais.
      </p>
    </div>
  );
}
