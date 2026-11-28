import type { Metadata } from 'next';
import Link from 'next/link';
import { AdvancedSearchForm } from '@/components/search/AdvancedSearchForm';

export const metadata: Metadata = { title: 'Pesquisa avançada' };

export default function AdvancedSearchPage() {
  return (
    <div className="container">
      <h1>Pesquisa avançada</h1>
      <p className="prose page-intro">
        Preencha só os campos de que precisa. Todos os campos são opcionais e combinam-se entre si. Para uma pesquisa simples,
        use a <Link href="/pesquisa">pesquisa no catálogo</Link>.
      </p>
      <AdvancedSearchForm />
    </div>
  );
}
