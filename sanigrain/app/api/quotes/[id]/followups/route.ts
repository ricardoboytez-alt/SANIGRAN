import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';

// GET /api/quotes/[id]/followups
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const items = await db.followUp.findMany({ where: { quoteId: id }, orderBy: { date: 'desc' } });
    return NextResponse.json({ followUps: items });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/quotes/[id]/followups
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;
    const b = await req.json();
    const quote = await db.quote.findUnique({ where: { id }, select: { id: true } });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');
    const fu = await db.followUp.create({
      data: {
        quoteId: id,
        nextCall: b.nextCall || null,
        responsible: b.responsible || s.name,
        notes: b.notes || null,
        rejectionReason: b.rejectionReason || null,
        closeProbability: b.closeProbability != null ? Number(b.closeProbability) : null,
        potentialAmount: b.potentialAmount != null ? Number(b.potentialAmount) : null,
        negotiationState: b.negotiationState || null,
      },
    });
    return NextResponse.json({ followUp: fu });
  } catch (e) {
    return errorResponse(e);
  }
}
