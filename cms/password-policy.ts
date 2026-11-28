// Staff password policy (OWASP ASVS 6.2: length over composition rules).
// Payload's own check only asks for 3 characters, so a beforeOperation hook
// enforces ours wherever a password is set: create (incl. the first-user
// registration), update (account page, admin edits) and reset-password.
import { APIError, type CollectionBeforeOperationHook } from 'payload';

/** 400 whose message is shown as is by the REST API and the admin UI. */
const invalid = (message: string) =>
  new APIError(`Password: ${message}`, 400, { errors: [{ message, path: 'password' }] }, true);

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export function passwordProblem(password: unknown, email?: unknown): string | null {
  if (typeof password !== 'string') return 'The password is required.';
  if ([...password].length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if ([...password].length > PASSWORD_MAX_LENGTH) return `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  if (new Set(password).size < 4) return 'The password is too repetitive.';
  const local = typeof email === 'string' ? email.split('@')[0]?.toLowerCase() : '';
  if (local && local.length >= 4 && password.toLowerCase().includes(local)) return 'Do not use your email address in the password.';
  return null;
}

export const enforcePasswordPolicy: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation !== 'create' && operation !== 'update' && operation !== 'resetPassword') return args;
  // beforeOperation runs before access control: leave anonymous create/update
  // calls to it (403) instead of answering with policy details. The seed and
  // first-user registration use overrideAccess, so they are still checked.
  if (operation !== 'resetPassword' && !req.user && !(args as { overrideAccess?: boolean }).overrideAccess) return args;
  const data = (args as { data?: { password?: unknown; email?: unknown } }).data;
  if (!data || data.password === undefined || data.password === null || data.password === '') {
    if (operation === 'resetPassword') {
      throw invalid('The password is required.');
    }
    return args; // create without a password fails Payload's own required check
  }
  const problem = passwordProblem(data.password, data.email);
  if (problem) throw invalid(problem);
  return args;
};
