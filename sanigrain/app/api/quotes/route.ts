import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse } from '@/lib/auth';
import { ensureExpediente } from '@/lib/expediente';

// GET /api/quotes?status=&q=&mine=1 — historial
export async function GET(req: NextRequest) {
  try {
    const s = await requireSession();
    const sp = req.nextUrl.searchParams;
    const status = sp.get('status') ?? undefined;
    const q = sp.get('q') ?? undefined;
    const mine = sp.get('mine') === '1';

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (mine) where.userId = s.uid;
    if (q) {
      where.OR = [
        { folio: { contains: q } },
        { client: { name: { contains: q } } },
        { client: { razonSocial: { contains: q } } },
      ];
    }
    const quotes = await db.quote.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, folio: true, status: true, productCategory: true, quoteUnit: true, serviceType: true,
        tons: true, m3: true, total: true, facilityType: true, facilityCount: true, createdAt: true, updatedAt: true, validUntil: true,
        client: { select: { name: true, city: true, state: true } },
        user: { select: { name: true } },
        pests: { select: { commonName: true } },
        lots: { select: { productName: true }, take: 1 },
        followUps: { select: { id: true }, take: 1 },
      },
    });
    return NextResponse.json({ quotes });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/quotes — crea borrador
export async function POST(req: NextRequest) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR');
    const body = await req.json().catch(() => ({}));
    const year = new Date().getFullYear();
    const count = await db.quote.count();
    const folio = `SG-${year}-${String(count + 1).padStart(4, '0')}`;

    const quote = await db.quote.create({
      data: {
        folio,
        status: 'BORRADOR',
        clientId: body.clientId || undefined,
        userId: s.uid,
        productCategory: body.productCategory || 'GRANO',
        quoteUnit: body.quoteUnit || 'TONELADA',
        serviceType: body.serviceType || null,
        frequency: body.frequency || 'Servicio único',
        ivaRate: body.ivaRate ?? 16,
        distanceKm: body.distanceKm ?? null,
        validUntil: new Date(Date.now() + 15 * 86400000),
      },
    });
    // Expediente digital (idea #4): token público + evento de creación
    await ensureExpediente(quote.id);
    return NextResponse.json({ quote });
  } catch (e) {
    return errorResponse(e);
  }
}
