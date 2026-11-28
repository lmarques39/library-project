import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getPayload, type TypedUser } from 'payload';
import config from '@payload-config';

// Session helpers for the private shelf (/entrar, /estante). The public catalogue never logs in
// (it reads through the Local API); only these pages and routes look at the auth cookie, which
// makes them dynamic. Payload checks the cookie (HttpOnly, SameSite=Strict) and loads the user.

/** Roles that may open the shelf: the owner and the family readers (librarians have no business there). */
export const isShelfRole = (role: unknown): role is 'admin' | 'reader' => role === 'admin' || role === 'reader';

/** Where /entrar may send a visitor after login: a same-site path under /estante, nothing else. */
export function safeNext(value: string | string[] | null | undefined): string {
  const v = Array.isArray(value) ? value[0] : value;
  if (typeof v !== 'string' || !v.startsWith('/estante')) return '/estante';
  // "/estante" or "/estante/..." only: no "//host", no backslashes, no control characters, no "/estante.evil" tricks.
  if (!/^\/estante(?:\/[A-Za-z0-9._~%-]+)*(?:\?[^\\\s]*)?$/.test(v)) return '/estante';
  return v;
}

/** The logged-in user of this request (any role), or null. One lookup per request. */
export const getSessionUser = cache(async (): Promise<TypedUser | null> => {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  return user;
});

/** The logged-in user if they may use the shelf (admin or reader), else null. For route handlers, which answer 404. */
export async function getShelfUser(): Promise<TypedUser | null> {
  const user = await getSessionUser();
  return user && isShelfRole(user.role) ? user : null;
}

/** For shelf pages: redirects to /entrar (remembering where to come back to) unless the visitor may use the shelf. */
export async function requireShelfUser(next = '/estante'): Promise<TypedUser> {
  const user = await getShelfUser();
  if (!user) redirect(`/entrar?seguinte=${encodeURIComponent(safeNext(next)).replaceAll('%2F', '/')}`);
  return user;
}
