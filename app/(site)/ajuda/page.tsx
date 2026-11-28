import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/components/shell/Prose.module.css';

export const metadata: Metadata = { title: 'Ajuda' };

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
            <a href="#teclado">Usar só o teclado</a>
          </li>
          <li>
            <a href="#contactos">Contactos</a>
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

      <h2 id="contactos">Contactos</h2>
      <p>
        Dúvidas sobre o catálogo: <a href="mailto:geral@example.org">geral@example.org</a>. Problemas de acessibilidade:{' '}
        <a href="mailto:acessibilidade@example.org">acessibilidade@example.org</a>.
      </p>
    </div>
  );
}
