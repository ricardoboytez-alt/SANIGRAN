import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { cycleDisplay, PROGRAM_STATUS_META } from '@/lib/program';

// GET /api/programs/[id] — detalle del contrato marco con timeline de ciclos
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const p = await db.annualProgram.findUnique({
      where: { id },
      include: {
        client: { select: { name: true, razonSocial: true, city: true, state: true, contact: true, phone: true, email: true } },
        user: { select: { name: true } },
        quote: { select: { id: true, folio: true, total: true, serviceType: true, tons: true, m3: true } },
        cyclesList: {
          orderBy: { seq: 'asc' },
          include: { draftQuote: { select: { id: true, folio: true, status: true } } },
        },
      },
    });
    if (!p) throw new HttpError(404, 'Programa no encontrado');
    const now = new Date();
    const cycles = p.cyclesList.map((c) => ({
      id: c.id,
      seq: c.seq,
      dueDate: c.dueDate,
      status: c.status,
      notes: c.notes,
      appliedAt: c.appliedAt,
      draft: c.draftQuote ? { id: c.draftQuote.id, folio: c.draftQuote.folio, status: c.draftQuote.status } : null,
      display: cycleDisplay(c, now),
    }));
    const pending = cycles.filter((c) => c.display.key !== 'APLICADO');
    return NextResponse.json({
      program: {
        id: p.id,
        code: p.code,
        status: p.status,
        client: p.client,
        seller: p.user.name,
        cycleDays: p.cycleDays,
        cycleRule: p.cycleRule,
        totalCycles: p.totalCycles,
        lockedSubtotal: p.lockedSubtotal,
        lockedTotal: p.lockedTotal,
        startDate: p.startDate,
        endDate: p.endDate,
        productLabel: p.productLabel,
        pestLabel: p.pestLabel,
        facilityLabel: p.facilityLabel,
        tons: p.tons,
        volumeM3: p.volumeM3,
        origin: { id: p.quote.id, folio: p.quote.folio, total: p.quote.total, serviceType: p.quote.serviceType },
        cycles,
        currentSeq: pending.length ? pending[0].seq : p.totalCycles,
        nextDue: pending.length ? pending[0].dueDate : null,
        openAlerts: cycles.filter((c) => c.display.alert).length,
        projectedAnnual: p.totalCycles * p.lockedTotal,
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/programs/[id] — pausar / reactivar / finalizar el contrato marco
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;
    const { status } = await req.json();
    if (!PROGRAM_STATUS_META[status]) throw new HttpError(400, 'Estado de programa inválido');
    await db.annualProgram.update({ where: { id }, data: { status } });
    return NextResponse.json({ ok: true, status });
  } catch (e) {
    return errorResponse(e);
  }
}
