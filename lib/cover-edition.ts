// A cover image belongs to a work, but it usually shows ONE edition (often the
// first, centuries old). The CMS stores no "depicted edition", so it is read
// from the image's alt text ("…primeira edição de Os Lusíadas, Lisboa, 1572").
// Pure functions: safe to import from server and client code.

export interface CoverDepicts {
  /** Year of the edition the image shows, when the alt text says so. */
  year: number | null;
  /** "1.ª", "2.ª"… when the alt text names the edition. */
  ordinal: string | null;
  /** What kind of item is pictured: "Folha de rosto", "Capa"… */
  kind: string;
  manuscript: boolean;
}

const ORDINALS: Record<string, string> = { primeira: '1.ª', segunda: '2.ª', terceira: '3.ª' };

export function coverDepicts(alt: string): CoverDepicts {
  const years = [...alt.matchAll(/\b(1[4-9]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
  const ordinal = /\b(primeira|segunda|terceira)\s+edição/i.exec(alt)?.[1]?.toLowerCase();
  const kind = /^(Folha de rosto|Capa|Frontispício|Primeira página)/i.exec(alt)?.[1] ?? 'Imagem';
  return {
    // The last year in the alt text is the edition's; earlier ones can be an author's dates.
    year: years.at(-1) ?? null,
    ordinal: ordinal ? (ORDINALS[ordinal] ?? null) : null,
    kind: kind.charAt(0).toUpperCase() + kind.slice(1),
    manuscript: /manuscrit/i.test(alt),
  };
}

interface CoverLike {
  alt: string;
}
interface EditionLike {
  year: number;
  language: string;
}

/** True only when the image shows this very edition (same year, same language as the work). */
export function coverIsOfEdition(cover: CoverLike, edition: EditionLike, originalLanguage: string): boolean {
  const d = coverDepicts(cover.alt);
  return d.year !== null && d.year === edition.year && edition.language === originalLanguage;
}

/** Caption sentence for a cover that shows another edition, or null when it is this one. */
export function coverNote(cover: CoverLike, edition: EditionLike, originalLanguage: string): string | null {
  if (coverIsOfEdition(cover, edition, originalLanguage)) return null;
  const d = coverDepicts(cover.alt);
  let what: string;
  if (d.manuscript) what = `${d.kind} de um manuscrito`;
  else if (d.ordinal && d.year) what = `${d.kind} da ${d.ordinal} edição (${d.year})`;
  else if (d.year) what = `${d.kind} da edição de ${d.year}`;
  else what = `${d.kind} de uma edição antiga`;
  return `${what}, não desta edição.`;
}
