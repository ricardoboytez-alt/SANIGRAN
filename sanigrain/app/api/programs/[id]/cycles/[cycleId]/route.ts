import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';

// PATCH /api/programs/[id]/cycles/[cycleId] — registra la re-aplicación ejecutada.
// La ejecución operativa corresponde al personal técnico competente; aquí solo
// se cierra el ciclo comercial y se agenda la siguiente ventana.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; cycleId: string }> }) {
  try {
    await requireRole('ADMIN', 'VENDEDOR', 'OPERACIONES');
    const { id, cycleId } = await params;
    const { notes } = await req.json().catch(() => ({ notes: undefined }));
    const cycle = await db.programCycle.findUnique({ where: { id: cycleId }, select: { programId: true, status: true } });
    if (!cycle) throw new HttpError(404, 'Ciclo no encontrado');
    if (cycle.programId !== id) throw new HttpError(400, 'El ciclo no pertenece al programa');
    if (cycle.status === 'APLICADO') throw new HttpError(400, 'El ciclo ya estaba aplicado');
    await db.programCycle.update({
      where: { id: cycleId },
      data: { status: 'APLICADO', appliedAt: new Date(), notes: notes?.trim() || null },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
