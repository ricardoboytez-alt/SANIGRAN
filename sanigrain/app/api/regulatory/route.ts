import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';

// GET /api/regulatory
export async function GET() {
  try {
    await requireRole('ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES');
    const docs = await db.regulatoryDoc.findMany({ orderBy: { order: 'asc' } });
    return NextResponse.json({ docs });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/regulatory?id= — actualizar estado de revisión (admin)
export async function PATCH(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Falta id');
    const b = await req.json();
    const doc = await db.regulatoryDoc.update({
      where: { id },
      data: {
        status: b.status ?? undefined,
        lastReview: b.lastReview ?? undefined,
        notes: b.notes ?? undefined,
      },
    });
    return NextResponse.json({ doc });
  } catch (e) {
    return errorResponse(e);
  }
}
