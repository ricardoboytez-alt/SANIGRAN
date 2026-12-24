// Evento de auditoría QUOTE_PDF — marca la generación de la propuesta PDF
// desde el detalle de cotización (fire-and-forget desde el cliente).
// Con sesión: cualquier rol autenticado que genera la propuesta queda registrado.
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, HttpError, errorResponse } from '@/lib/auth';
import { audit } from '@/lib/security';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession();
    const { id } = await params;
    const q = await db.quote.findUnique({ where: { id }, select: { folio: true } });
    if (!q) throw new HttpError(404, 'Cotización no encontrada');
    await audit('QUOTE_PDF', {
      req,
      description: 'Propuesta PDF generada desde el detalle de cotización',
      detail: `folio:${q.folio}`,
      actor: { uid: s.uid, name: s.name, role: s.role },
    });
    return new Response(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}
