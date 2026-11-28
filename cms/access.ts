import type { Access, FieldAccess, PayloadRequest, Where } from 'payload';

// Two staff roles. The public site never logs in (PLAN.md §2): it reads
// through the Local API on the server.
export type Role = 'admin' | 'librarian';

interface StaffUser {
  id: number | string;
  role?: Role | null;
  library?: string | { id: string } | null;
}

export const staff = (req: PayloadRequest): StaffUser | null => (req.user as StaffUser | null) ?? null;
export const isAdmin = (req: PayloadRequest) => staff(req)?.role === 'admin';
export const libraryOf = (req: PayloadRequest): string | null => {
  const lib = staff(req)?.library;
  return typeof lib === 'string' ? lib : (lib?.id ?? null);
};

export const anyone: Access = () => true;
export const adminOnly: Access = ({ req }) => isAdmin(req);
export const loggedIn: Access = ({ req }) => Boolean(req.user);
/** Field nobody can change through the API (set once by a hook). */
export const immutableField: FieldAccess = () => false;

/** Admins: everything. Librarians: only rows of their own library (via `field`). */
export const adminOrOwnLibrary =
  (field: string): Access =>
  ({ req }) => {
    if (isAdmin(req)) return true;
    const lib = libraryOf(req);
    if (!lib) return false;
    return { [field]: { equals: lib } } satisfies Where;
  };

/** Admins: everything. Librarians: files they uploaded. */
export const adminOrUploader: Access = ({ req }) => {
  if (isAdmin(req)) return true;
  const user = staff(req);
  return user ? ({ uploadedBy: { equals: user.id } } satisfies Where) : false;
};
