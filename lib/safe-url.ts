// URLs typed into the CMS end up in `href`/`src` attributes. Only https
// addresses are allowed (no javascript:, data:, http:). Used by the CMS field
// validators (cms/collections.ts) and, as defence in depth, by the data layer
// (lib/data.ts) before anything reaches a page. No server-only import: it is
// pure and also usable from the Payload CLI.

/** The normalised https URL, or null if the value is not a valid https address. */
export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v || /\s/.test(v)) return null;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && url.hostname ? url.href : null;
  } catch {
    return null;
  }
}

/** Payload field validator: empty or a valid https URL. */
export function httpsOrEmpty(value: unknown): true | string {
  if (value === undefined || value === null || value === '') return true;
  return safeHttpsUrl(value) ? true : 'Use a full https:// address.';
}
