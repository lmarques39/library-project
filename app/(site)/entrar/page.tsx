import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/shelf/LoginForm';
import { LogoutButton } from '@/components/shelf/LogoutButton';
import { getSessionUser, isShelfRole, safeNext } from '@/lib/session';

// Reads the session cookie: always rendered per request, never cached.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Entrar na área da família',
  robots: { index: false, follow: false },
};

export default async function EntrarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Only same-site paths under /estante: anything else (another site, another path) becomes /estante.
  const next = safeNext((await searchParams).seguinte);
  const user = await getSessionUser();
  if (user && isShelfRole(user.role)) redirect(next);

  return (
    <div className="container">
      <h1>Entrar na área da família</h1>
      {user ? (
        <>
          <p className="page-intro">
            Já tem uma sessão iniciada com a conta <strong>{user.username || user.email}</strong>, mas essa conta não tem acesso à estante da família.
          </p>
          <p className="page-intro">Termine a sessão para entrar com outra conta.</p>
          <LogoutButton label="Terminar sessão" />
        </>
      ) : (
        <>
          <p className="page-intro-spaced">
            A estante da família é privada. Entre com o nome de utilizador (ou o email) e a palavra-passe que lhe foram dados.
          </p>
          <LoginForm next={next} />
        </>
      )}
    </div>
  );
}
