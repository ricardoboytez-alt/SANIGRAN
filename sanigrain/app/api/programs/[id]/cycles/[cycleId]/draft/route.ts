import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';
import { generateCycleDraft } from '@/lib/program-server';

// POST /api/programs/[id]/cycles/[cycleId]/draft — genera el borrador de la
// cotización del ciclo a precio bloqueado (idempotente)
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string; cycleId: string }> }) {
  try {
    await requireRole('ADMIN', 'VENDEDOR');
    const { id, cycleId } = await params;
    const cycle = await db.programCycle.findUnique({ where: { id: cycleId }, select: { programId: true } });
    if (!cycle) throw new HttpError(404, 'Ciclo no encontrado');
    if (cycle.programId !== id) throw new HttpError(400, 'El ciclo no pertenece al programa');
    const result = await generateCycleDraft(id, cycleId);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return errorResponse(e);
  }
}
