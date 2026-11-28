// Human-readable labels shared by server and client code.
import type { Access, LanguageCode } from './schemas';

export const SITE_NAME = 'Biblioteca Geral da Tuga';

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  pt: 'Português',
  en: 'Inglês',
  es: 'Castelhano',
  fr: 'Francês',
  it: 'Italiano',
  la: 'Latim',
};

export const ACCESS_LABELS: Record<Access, string> = {
  pdf: 'Disponível em PDF',
  local: 'Só consulta no local',
  unavailable: 'Indisponível',
};

/** Ranking used to pick a record's "best" access status. */
export const ACCESS_RANK: Record<Access, number> = { pdf: 0, local: 1, unavailable: 2 };

export const PERIODS = [
  { value: 'ate-1799', label: 'Antes de 1800', from: -Infinity, to: 1799 },
  { value: '1800-1849', label: '1800–1849', from: 1800, to: 1849 },
  { value: '1850-1899', label: '1850–1899', from: 1850, to: 1899 },
  { value: '1900-1949', label: '1900–1949', from: 1900, to: 1949 },
  { value: '1950-1999', label: '1950–1999', from: 1950, to: 1999 },
  { value: '2000', label: '2000 ou posterior', from: 2000, to: Infinity },
] as const;

export function periodOf(year: number): string {
  return PERIODS.find((p) => year >= p.from && year <= p.to)!.value;
}

export function pageTitle(title: string): string {
  return `${title} – ${SITE_NAME}`;
}
