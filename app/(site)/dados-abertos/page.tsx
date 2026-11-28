import type { Metadata } from 'next';
import styles from '@/components/shell/Prose.module.css';

export const metadata: Metadata = { title: 'Dados abertos' };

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
      <p>Cada linha é uma edição: título, autores, editor, local, ano, ISBN, língua, assuntos, bibliotecas e se há PDF.</p>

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
