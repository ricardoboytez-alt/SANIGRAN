// SANIGRAIN MX — Detalle, foto y transiciones de estado de una pre-solicitud (idea #2)
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse } from '@/lib/auth';

// GET /api/pre-requests/[id] — detalle completo (incluye foto para el modal)
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const item = await db.preRequest.findUnique({
      where: { id },
      include: {
        quote: { select: { id: true, folio: true } },
        handledBy: { select: { name: true } },
      },
    });
    if (!item) return NextResponse.json({ error: 'Pre-solicitud no encontrada' }, { status: 404 });
    return NextResponse.json({ preRequest: item });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/pre-requests/[id] — { status: 'CONTACTADA' | 'NUEVA' | 'DESCARTADA', discardReason? }
// La conversión a cotización usa /convert y asigna CONVERTIDA por su cuenta.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES');
    const { id } = await params;
    const b = await req.json().catch(() => ({}));
    const status = String(b.status ?? '').toUpperCase();

    const current = await db.preRequest.findUnique({ where: { id }, select: { status: true } });
    if (!current) return NextResponse.json({ error: 'Pre-solicitud no encontrada' }, { status: 404 });
    if (current.status === 'CONVERTIDA') {
      return NextResponse.json({ error: 'La pre-solicitud ya fue convertida a cotización.' }, { status: 409 });
    }

    const data: Record<string, unknown> = {};
    if (status === 'CONTACTADA') {
      data.status = 'CONTACTADA';
      data.handledById = s.uid;
    } else if (status === 'NUEVA') {
      data.status = 'NUEVA';
      data.discardReason = null;
    } else if (status === 'DESCARTADA') {
      data.status = 'DESCARTADA';
      data.discardReason = typeof b.discardReason === 'string' && b.discardReason.trim()
        ? b.discardReason.trim().slice(0, 300)
        : 'Sin motivo registrado';
      if (!data.handledById) data.handledById = s.uid;
    } else {
      return NextResponse.json({ error: 'Estado no permitido. Usa CONTACTADA, NUEVA o DESCARTADA.' }, { status: 400 });
    }

    const updated = await db.preRequest.update({ where: { id }, data, select: { id: true, code: true, status: true } });
    return NextResponse.json({ preRequest: updated });
  } catch (e) {
    return errorResponse(e);
  }
}
