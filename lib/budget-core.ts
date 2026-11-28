// Pure logic of the monthly download budget (no I/O, so it can be unit-tested).

export interface Usage {
  /** `YYYY-MM` (UTC) the counters belong to. */
  month: string;
  bytes: number;
  downloads: number;
}

export const DEFAULT_BUDGET_MB = 6144;

/** `YYYY-MM` in UTC. */
export const monthOf = (date = new Date()) => date.toISOString().slice(0, 7);

/** Budget in bytes from DOWNLOAD_BUDGET_MB (falls back to the default on a missing or invalid value). */
export function budgetBytes(env: Record<string, string | undefined> = process.env): number {
  const mb = Number(env.DOWNLOAD_BUDGET_MB);
  return (Number.isFinite(mb) && mb >= 0 && env.DOWNLOAD_BUDGET_MB?.trim() ? mb : DEFAULT_BUDGET_MB) * 1024 * 1024;
}

/**
 * Applies one download of `bytes` to the stored counters: a new month starts from zero;
 * over the limit nothing is counted and `allowed` is false.
 */
export function applyDownload(
  stored: { month?: string | null; bytes?: number | null; downloads?: number | null } | null | undefined,
  bytes: number,
  limit: number,
  month = monthOf(),
): { allowed: boolean; next: Usage } {
  const current: Usage =
    stored?.month === month
      ? { month, bytes: Number(stored.bytes) || 0, downloads: Number(stored.downloads) || 0 }
      : { month, bytes: 0, downloads: 0 };
  if (current.bytes + bytes > limit) return { allowed: false, next: current };
  return { allowed: true, next: { month, bytes: current.bytes + bytes, downloads: current.downloads + 1 } };
}

/** Seconds until the first instant of the next UTC month (for Retry-After). */
export function secondsUntilNextMonth(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  return Math.max(60, Math.ceil((next - now.getTime()) / 1000));
}
