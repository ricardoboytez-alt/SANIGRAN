import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse } from '@/lib/auth';
import { cycleDisplay } from '@/lib/program';
import { ensureProgramForQuote } from '@/lib/program-server';

// GET /api/programs — lista de contratos marco con estados derivados
export async function GET() {
  try {
    await requireSession();
    const programs = await db.annualProgram.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        client: { select: { name: true, city: true, state: true } },
        user: { select: { name: true } },
        quote: { select: { folio: true, total: true } },
        cyclesList: {
          orderBy: { seq: 'asc' },
          include: { draftQuote: { select: { id: true, folio: true, status: true } } },
        },
      },
    });
    const now = new Date();
    const data = programs.map((p) => {
      const cycles = p.cyclesList.map((c) => ({
        id: c.id,
        seq: c.seq,
        dueDate: c.dueDate,
        status: c.status,
        draft: c.draftQuote ? { id: c.draftQuote.id, folio: c.draftQuote.folio, status: c.draftQuote.status } : null,
        display: cycleDisplay(c, now),
      }));
      const pending = cycles.filter((c) => c.display.key !== 'APLICADO');
      return {
        id: p.id,
        code: p.code,
        status: p.status,
        quoteId: p.quoteId,
        client: p.client,
        seller: p.user.name,
        originFolio: p.quote.folio,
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
        cycles,
        currentSeq: pending.length ? pending[0].seq : p.totalCycles,
        nextDue: pending.length ? pending[0].dueDate : null,
        openAlerts: cycles.filter((c) => c.display.alert).length,
        projectedAnnual: p.totalCycles * p.lockedTotal,
      };
    });
    return NextResponse.json({ programs: data });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/programs — genera el programa anual desde una cotización ACEPTADA
export async function POST(req: NextRequest) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR');
    const { quoteId } = await req.json();
    if (!quoteId) throw Object.assign(new Error('quoteId requerido'), { status: 400 });
    const { program, created } = await ensureProgramForQuote(quoteId, s.name);
    return NextResponse.json({ ok: true, programId: program.id, code: program.code, created });
  } catch (e) {
    return errorResponse(e);
  }
}
