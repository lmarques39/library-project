import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LogoutButton } from '@/components/shelf/LogoutButton';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terminar sessão',
  robots: { index: false, follow: false },
};

/** A page, not an action: opening it (GET) changes nothing; the button POSTs to Payload's logout. */
export default async function SairPage() {
  if (!(await getSessionUser())) redirect('/');
  return (
    <div className="container">
      <h1>Terminar sessão</h1>
      <p className="page-intro-spaced">Quer terminar a sessão neste dispositivo?</p>
      <LogoutButton label="Sair" />
    </div>
  );
}
