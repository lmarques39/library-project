import Link from 'next/link';

// For notFound() inside site pages (e.g. an edition that no longer exists).
export default function NotFound() {
  return (
    <div className="container prose">
      <h1>Página não encontrada</h1>
      <p>O registo pode ter sido removido do catálogo ou o endereço pode estar errado.</p>
      <p>
        <Link href="/pesquisa">Pesquisar no catálogo</Link> ou <Link href="/">voltar à página inicial</Link>.
      </p>
    </div>
  );
}
