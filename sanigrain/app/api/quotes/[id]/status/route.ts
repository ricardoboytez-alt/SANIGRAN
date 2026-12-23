import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { STATUS_FLOW } from '@/lib/constants';
import { logEvent } from '@/lib/expediente';
import { ensureProgramForQuote } from '@/lib/program-server';
import { audit } from '@/lib/security';

// Títulos de bitácora del expediente digital por transición (idea #4)
const STATUS_EVENT: Record<string, string> = {
  ESTIMACION_PRELIMINAR: 'Estimación preliminar generada',
  PENDIENTE_INSPECCION: 'Programada para inspección técnica',
  PENDIENTE_VALIDACION: 'Enviada a validación técnica',
  VALIDADA: 'Propuesta validada por el supervisor técnico',
  ENVIADA: 'Propuesta enviada al cliente',
  EN_SEGUIMIENTO: 'Seguimiento comercial en curso',
  ACEPTADA: 'Servicio aceptado por el cliente',
  RECHAZADA: 'Propuesta rechazada por el cliente',
  VENCIDA: 'Propuesta vencida',
};

// POST /api/quotes/[id]/status — transición de estado con reglas de flujo
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession();
    const { id } = await params;
    const { status, notes } = await req.json();
    const quote = await db.quote.findUnique({ where: { id }, include: { assessment: true } });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');

    const allowed = STATUS_FLOW[quote.status] ?? [];
    if (!allowed.includes(status)) {
      throw new HttpError(400, `Transición no permitida: ${quote.status} → ${status}`);
    }

    // La validación técnica solo la otorga el supervisor mediante el endpoint de validación
    if (status === 'VALIDADA') {
      throw new HttpError(403, 'La validación técnica se realiza en el módulo GRAIN TECHNICAL ASSESSMENT por un supervisor.');
    }

    // Borradores: solo vendedor o admin
    if (['ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION'].includes(status)) {
      await requireRole('ADMIN', 'VENDEDOR');
    }

    await db.quote.update({ where: { id }, data: { status } });

    // Bitácora del expediente digital (visible para el cliente vía QR)
    if (STATUS_EVENT[status]) {
      await logEvent(id, 'STATUS', STATUS_EVENT[status], notes ?? undefined, s.name);
    }

    if (status === 'RECHAZADA' && notes) {
      await db.followUp.create({
        data: {
          quoteId: id,
          rejectionReason: notes,
          responsible: s.name,
          negotiationState: 'Rechazada',
        },
      });
    }
    if (status === 'EN_SEGUIMIENTO') {
      await db.followUp.create({
        data: { quoteId: id, responsible: s.name, negotiationState: 'En seguimiento', notes: notes ?? null },
      });
    }

    // Idea #5: al aceptar se activa el programa anual de conservación (contrato marco)
    // con ciclos de re-aplicación y borrador automático de la siguiente cotización.
    // Un fallo de programación no debe revertir la aceptación comercial.
    let program: { code: string; id: string } | null = null;
    if (status === 'ACEPTADA') {
      try {
        const r = await ensureProgramForQuote(id, s.name);
        program = { code: r.program.code, id: r.program.id };
      } catch (err) {
        console.error('No se pudo generar el programa anual:', err);
      }
    }

    // Bitácora de seguridad del sistema: cambio de estado comercial
    await audit('QUOTE_STATUS', {
      req,
      description: `Cotización ${quote.folio}: ${quote.status} → ${status}`,
      detail: `folio:${quote.folio}`,
    });

    return NextResponse.json({ ok: true, status, program });
  } catch (e) {
    return errorResponse(e);
  }
}
