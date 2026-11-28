import Link from 'next/link';
import styles from './SiteFooter.module.css';

// Layout inspired by untile.pt: closing call to action, labelled info columns,
// a full-width wordmark and a thin legal bar. Colours are our own tokens.
// Contacts use the reserved example.org domain (demo).
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.cta}>
          <p className={styles.ctaTitle}>A sua biblioteca municipal tem livros em PDF?</p>
          <p className={styles.ctaText}>Junte o seu acervo ao catálogo comum. É gratuito e não exige mudar de sistema.</p>
          <a className={styles.ctaLink} href="mailto:bibliotecas@example.org">
            Fale connosco <span aria-hidden="true">→</span>
          </a>
        </div>

        <div className={styles.grid}>
          <div className={styles.block}>
            <h2 className={styles.label}>Sobre o projeto</h2>
            <p className={styles.text}>
              Catálogo único dos livros em PDF das bibliotecas municipais portuguesas. Demonstração com dados fictícios.
            </p>
          </div>

          <div className={styles.block}>
            <h2 className={styles.label}>Contactos</h2>
            <dl className={styles.contacts}>
              <div>
                <dt>Questões gerais</dt>
                <dd>
                  <a href="mailto:geral@example.org">geral@example.org</a>
                </dd>
              </div>
              <div>
                <dt>Acessibilidade</dt>
                <dd>
                  <a href="mailto:acessibilidade@example.org">acessibilidade@example.org</a>
                </dd>
              </div>
            </dl>
          </div>

          <nav aria-label="Rodapé" className={styles.navs}>
            <div className={styles.block}>
              <h2 className={styles.label}>Menu</h2>
              <ul role="list" className={styles.links}>
                <li>
                  <Link href="/pesquisa">Catálogo</Link>
                </li>
                <li>
                  <Link href="/temas">Temas</Link>
                </li>
                <li>
                  <Link href="/autores">Autores</Link>
                </li>
                <li>
                  <Link href="/bibliotecas">Bibliotecas</Link>
                </li>
              </ul>
            </div>
            <div className={styles.block}>
              <h2 className={styles.label}>Informação</h2>
              <ul role="list" className={styles.links}>
                <li>
                  <Link href="/sobre">Sobre</Link>
                </li>
                <li>
                  <Link href="/ajuda">Ajuda</Link>
                </li>
                <li>
                  <Link href="/acessibilidade">Declaração de Acessibilidade</Link>
                </li>
                <li>
                  <Link href="/dados-abertos">Dados abertos</Link>
                </li>
                <li>
                  {/* /admin has its own root layout (Payload): a full page load is intended. */}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a href="/admin">Área reservada</a>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        {/*
          Decorative repeat of the site name (the header carries the real one).
          An SVG whose viewBox was measured from the real fonts, so the wordmark
          always fills exactly one line, at any width.
        */}
        <svg className={styles.wordmark} viewBox="-4 126 1128 106" aria-hidden="true" focusable="false">
          <text x="0" y="200" className={styles.wordmarkText}>
            <tspan>Biblioteca Geral </tspan>
            <tspan className={styles.wordmarkItalic}>da Tuga</tspan>
          </text>
        </svg>

        <div className={styles.bottom}>
          <p>© 2026 Biblioteca Geral da Tuga</p>
          <ul role="list" className={styles.facts} aria-label="Compromissos">
            <li>Sem cookies</li>
            <li>Sem rastreadores</li>
            <li>Alojamento na UE</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
