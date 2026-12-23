import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';

// GET /api/tariffs
export async function GET() {
  try {
    await requireSession();
    const tariffs = await db.tariff.findMany({ orderBy: [{ mode: 'asc' }, { scope: 'asc' }] });
    return NextResponse.json({ tariffs });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/tariffs
export async function POST(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const b = await req.json();
    const tariff = await db.tariff.create({
      data: {
        mode: String(b.mode || 'TONELADA'),
        scope: b.scope || null,
        label: String(b.label || 'Tarifa'),
        price: Number(b.price) || 0,
        minService: Number(b.minService) || 0,
      },
    });
    return NextResponse.json({ tariff });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/tariffs?id=
export async function PATCH(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Falta id');
    const b = await req.json();
    const tariff = await db.tariff.update({
      where: { id },
      data: {
        mode: b.mode ?? undefined,
        scope: b.scope ?? undefined,
        label: b.label ?? undefined,
        price: b.price != null ? Number(b.price) : undefined,
        minService: b.minService != null ? Number(b.minService) : undefined,
        active: b.active != null ? !!b.active : undefined,
      },
    });
    return NextResponse.json({ tariff });
  } catch (e) {
    return errorResponse(e);
  }
}

// DELETE /api/tariffs?id=
export async function DELETE(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Falta id');
    await db.tariff.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
