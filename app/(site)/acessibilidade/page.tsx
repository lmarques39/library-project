import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/components/shell/Prose.module.css';

export const metadata: Metadata = { title: 'Declaração de Acessibilidade e Usabilidade' };

// Structure follows the AMA model statement (Decreto-Lei n.º 83/2018).
export default function AccessibilityPage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>Declaração de Acessibilidade e Usabilidade</h1>
      <p className={styles.updated}>Atualizada a 27 de novembro de 2026.</p>
      <p>
        A Biblioteca Geral da Tuga compromete-se a tornar o seu sítio web acessível, em conformidade com o Decreto-Lei n.º
        83/2018, de 19 de outubro, que transpõe para a ordem jurídica nacional a Diretiva (UE) 2016/2102 do Parlamento
        Europeu e do Conselho.
      </p>
      <p>
        Esta declaração aplica-se ao sítio público da Biblioteca Geral da Tuga (demonstração). Não se aplica à área
        reservada das bibliotecas (<span lang="en">/admin</span>), que é uma ferramenta de gestão de terceiros.
      </p>

      <h2>Estado de conformidade</h2>
      <p>
        Este sítio está <strong>parcialmente conforme</strong> com as Diretrizes de Acessibilidade para Conteúdo Web (WCAG)
        2.1, nível AA. A avaliação automática não encontrou incumprimentos; a avaliação manual com tecnologias de apoio
        ainda não foi concluída.
      </p>

      <h2>Conteúdos não acessíveis</h2>
      <ul>
        <li>
          <strong>Mapa das bibliotecas:</strong> o mapa é um complemento. A mesma informação está na{' '}
          <Link href="/bibliotecas">lista de bibliotecas</Link>, que é o conteúdo principal.
        </li>
        <li>
          <strong>PDF:</strong> os PDF com o texto integral são gerados a partir de texto (não de imagens digitalizadas) e
          incluem etiquetas de estrutura (<span lang="en">tagged PDF</span>) e índice. A sua estrutura depende da fonte
          (Project Gutenberg ou Wikisource) e ainda não foi verificada manualmente. Os PDF carregados pelas bibliotecas
          podem não ser acessíveis.
        </li>
        <li>
          <strong>Sítios das editoras:</strong> as ligações para ver e comprar edições levam a sítios externos, que não
          estão abrangidos por esta declaração.
        </li>
      </ul>

      <h2>Elaboração desta declaração</h2>
      <ul>
        <li>Data: 27 de novembro de 2026.</li>
        <li>
          Avaliação automática: axe-core (via Playwright) em todos os modelos de página, nos modos claro e escuro, com
          visualização a 320 px e com espaçamento de texto aumentado (WCAG 1.4.12).
        </li>
        <li>Testes funcionais de teclado, foco, regiões dinâmicas e reflow, automatizados.</li>
        <li>Em falta: testes manuais com NVDA, VoiceOver, TalkBack, alto contraste do Windows e utilizadores.</li>
      </ul>

      <h2>Selo de Usabilidade e Acessibilidade</h2>
      <p>O objetivo é obter o selo de nível Bronze no lançamento.</p>

      <h2>Contactos e mecanismo de comentários</h2>
      <p>
        Se encontrar um problema de acessibilidade ou precisar de um conteúdo num formato alternativo, escreva para{' '}
        <a href="mailto:acessibilidade@example.org">acessibilidade@example.org</a>. Respondemos no prazo de 10 dias úteis.
      </p>
    </div>
  );
}
