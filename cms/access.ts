import type { Access, FieldAccess, PayloadRequest, Where } from 'payload';

// Two staff roles, plus the family "reader" (private shelf only, no /admin, no
// writes). The public catalogue never logs in (PLAN.md §2): it reads through
// the Local API on the server.
export type Role = 'admin' | 'librarian' | 'reader';

interface StaffUser {
  id: number | string;
  role?: Role | null;
  library?: string | { id: string } | null;
}

export const staff = (req: PayloadRequest): StaffUser | null => (req.user as StaffUser | null) ?? null;
export const isAdmin = (req: PayloadRequest) => staff(req)?.role === 'admin';
export const isReader = (req: PayloadRequest) => staff(req)?.role === 'reader';
/** Admin or librarian: the people who run the catalogue. Readers are NOT staff. */
export const isStaff = (req: PayloadRequest) => {
  const role = staff(req)?.role;
  return role === 'admin' || role === 'librarian';
};
/** Who may open the private shelf: the owner and the family readers. */
export const isShelfUser = (req: PayloadRequest) => isAdmin(req) || isReader(req);
export const libraryOf = (req: PayloadRequest): string | null => {
  const lib = staff(req)?.library;
  return typeof lib === 'string' ? lib : (lib?.id ?? null);
};

export const anyone: Access = () => true;
export const adminOnly: Access = ({ req }) => isAdmin(req);
/**
 * Admin or librarian (the REST API is closed to anonymous visitors and to readers; the site reads
 * through the Local API). Never use a bare "is logged in" check: readers are logged in too.
 */
export const staffOnly: Access = ({ req }) => isStaff(req);
/** Private shelf: admin or family reader. */
export const adminOrReader: Access = ({ req }) => isShelfUser(req);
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
  return user && isStaff(req) ? ({ uploadedBy: { equals: user.id } } satisfies Where) : false;
};
