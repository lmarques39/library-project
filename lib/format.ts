const bytes = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });

export function formatBytes(n: number): string {
  if (Math.round(n / 1024) < 1024) return `${bytes.format(Math.max(1, Math.round(n / 1024)))} KB`;
  return `${bytes.format(n / (1024 * 1024))} MB`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso.slice(0, 10)}T00:00:00Z`),
  );
}

/** Sort key for A–Z author lists: surname (last word). */
export function surnameKey(name: string): string {
  return splitName(name).surname;
}

/** "Luís Vaz de Camões" → { surname: "Camões", given: "Luís Vaz de" } */
export function splitName(name: string) {
  const parts = name.split(' ');
  return { surname: parts.at(-1) ?? name, given: parts.slice(0, -1).join(' ') };
}

/** NP 405-1 style reference. */
export function citeNP405(authors: string[], title: string, place: string, publisher: string, year: number, isbn?: string | null) {
  const names = authors
    .map((a) => {
      const { surname, given } = splitName(a);
      return given ? `${surname.toLocaleUpperCase('pt-PT')}, ${given}` : surname.toLocaleUpperCase('pt-PT');
    })
    .join('; ');
  return `${names} – ${title}. ${place}: ${publisher}, ${year}.${isbn ? ` ISBN ${isbn}.` : ''}`;
}

/** APA 7 style reference. */
export function citeAPA(authors: string[], title: string, publisher: string, year: number) {
  const names = authors
    .map((a) => {
      const { surname, given } = splitName(a);
      const initials = given
        .split(' ')
        .filter((g) => g && g[0] === g[0]!.toLocaleUpperCase('pt-PT'))
        .map((g) => `${g[0]}.`)
        .join(' ');
      return initials ? `${surname}, ${initials}` : surname;
    })
    .join(', & ');
  return `${names} (${year}). ${title}. ${publisher}.`;
}
