import Link from 'next/link';
import styles from './SiteFooter.module.css';

// Layout inspired by untile.pt: closing call to action, labelled info columns,
// a full-width wordmark and a thin legal bar. Colours are our own tokens.
const WORDMARK = Array.from('Biblioteca Geral da Tuga');

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.cta}>
          <p className={styles.ctaTitle}>A sua biblioteca municipal tem livros em PDF?</p>
          <p className={styles.ctaText}>Junte o seu acervo ao catálogo comum. É gratuito e não exige mudar de sistema.</p>
          <Link className={styles.ctaLink} href="/sobre">
            Saiba como aderir <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className={styles.grid}>
          <div className={styles.block}>
            <h2 className={styles.label}>Sobre o projeto</h2>
            <p className={styles.text}>
              Catálogo único dos livros em PDF das bibliotecas municipais portuguesas. Demonstração com dados fictícios.
            </p>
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
                  {/* Dynamic, private page: no prefetch (it would run the session check for every visitor). */}
                  <Link href="/estante" prefetch={false}>
                    Área da família
                  </Link>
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
          Letters are inline-blocks sized in cqi so the word fills one line at any
          width; each rises into place as the footer scrolls into view.
        */}
        <div className={styles.wordmark} aria-hidden="true" data-wordmark>
          <span className={styles.wordmarkLine}>
            {WORDMARK.map((ch, i) =>
              ch === ' ' ? (
                <span key={i} className={styles.gap} />
              ) : (
                <span key={i} className={i >= 17 ? `${styles.ch} ${styles.italic}` : styles.ch}>
                  {ch}
                </span>
              ),
            )}
          </span>
        </div>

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
