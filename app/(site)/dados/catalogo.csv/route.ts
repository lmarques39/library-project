import { exportCatalogue } from '@/lib/data';

export const dynamic = 'force-static';

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export async function GET() {
  const rows = await exportCatalogue();
  const head = Object.keys(rows[0] ?? {});
  const csv = [head.join(','), ...rows.map((r) => head.map((h) => cell(r[h as keyof typeof r])).join(','))].join('\r\n');
  // BOM so spreadsheet apps read the accents as UTF-8.
  return new Response(`﻿${csv}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="catalogo-biblioteca-geral-da-tuga.csv"',
    },
  });
}
