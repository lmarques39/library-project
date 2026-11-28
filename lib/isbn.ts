// ISBN-10 (until 2006) or ISBN-13 (from 2007), hyphenated or not, with a valid
// check digit. Shared by the seed schema (lib/schemas.ts) and the CMS field.
export function isValidIsbn(value: string): boolean {
  if (!/^[\d-]+[\dX]$/.test(value) || /--|^-/.test(value)) return false;
  const s = value.replace(/-/g, '');
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((n, c, i) => n + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
    return sum % 11 === 0;
  }
  if (/^97[89]\d{10}$/.test(s)) {
    const sum = [...s].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  }
  return false;
}
