import { exportCatalogue } from '@/lib/data';

export const dynamic = 'force-static';

export async function GET() {
  return Response.json(
    { licenca: 'CC0-1.0', aviso: 'Dados fictícios de demonstração.', registos: await exportCatalogue() },
    { headers: { 'Content-Disposition': 'inline; filename="catalogo.json"' } },
  );
}
