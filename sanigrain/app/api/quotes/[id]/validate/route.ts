import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { canValidate } from '@/lib/safety';
import { logEvent } from '@/lib/expediente';
import { audit } from '@/lib/security';

// POST /api/quotes/[id]/validate — aprobación técnica del supervisor
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'SUPERVISOR');
    const { id } = await params;
    const b = await req.json().catch(() => ({}));
    const quote = await db.quote.findUnique({ where: { id }, include: { assessment: true } });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');
    if (!quote.assessment) throw new HttpError(400, 'No existe evaluación técnica registrada.');

    const flags = JSON.parse(quote.assessment.checklist) as Record<string, boolean>;
    const gate = canValidate(quote.assessment.status as never, flags as never);

    if (!b.approve) {
      await db.technicalAssessment.update({ where: { quoteId: id }, data: { status: 'NO_AUTORIZADA', validatedById: s.uid, validatedAt: new Date(), updatedAt: new Date(), riskNotes: b.notes ?? quote.assessment.riskNotes } });
      await db.quoteValidation.create({ data: { quoteId: id, approved: false, userId: s.uid, notes: b.notes ?? 'Rechazo técnico documentado.' } });
      await db.quote.updateMany({ where: { id, status: { in: ['PENDIENTE_VALIDACION'] } }, data: { status: 'ESTIMACION_PRELIMINAR' } });
      await logEvent(id, 'NOTE', 'Observaciones de validación técnica', b.notes || 'La validación técnica no fue aprobada; la propuesta regresa a estimación preliminar para ajustes.', s.name);
      await audit('QUOTE_VALIDATE', {
        req,
        description: `Validación técnica NO aprobada para ${quote.folio}`,
        detail: `folio:${quote.folio}`,
      });
      return NextResponse.json({ ok: true, approved: false });
    }

    if (!gate.ok) {
      throw new HttpError(400, `No se puede validar técnicamente: ${gate.reasons.join(' ')}`);
    }

    await db.technicalAssessment.update({
      where: { quoteId: id },
      data: { status: 'COMPLETA', validatedById: s.uid, validatedAt: new Date(), updatedAt: new Date(), riskNotes: b.notes ?? quote.assessment.riskNotes },
    });
    await db.quoteValidation.create({ data: { quoteId: id, approved: true, userId: s.uid, notes: b.notes ?? 'Validación técnica aprobada.' } });
    await db.quote.updateMany({ where: { id, status: { in: ['PENDIENTE_VALIDACION', 'ESTIMACION_PRELIMINAR', 'BORRADOR', 'PENDIENTE_INSPECCION'] } }, data: { status: 'VALIDADA' } });
    await logEvent(id, 'STATUS', 'Propuesta validada por el supervisor técnico', b.notes ?? undefined, s.name);
    await audit('QUOTE_VALIDATE', {
      req,
      description: `Validación técnica aprobada para ${quote.folio}`,
      detail: `folio:${quote.folio}`,
    });

    return NextResponse.json({ ok: true, approved: true });
  } catch (e) {
    return errorResponse(e);
  }
}
