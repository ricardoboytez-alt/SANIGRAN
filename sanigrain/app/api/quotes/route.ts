import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { ensureExpediente } from '@/lib/expediente';
import { audit } from '@/lib/security';
import { cstr, cnum, oneOf } from '@/lib/validate';
import { PRODUCT_CATEGORIES, QUOTE_UNITS } from '@/lib/constants';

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

    // Validación de entrada (defensa en profundidad): cliente requerido y existente
    const clientId = cstr(body.clientId, 64);
    if (!clientId) throw new HttpError(400, 'Cliente requerido');
    const client = await db.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!client) throw new HttpError(400, 'Cliente no encontrado');

    const quote = await db.quote.create({
      data: {
        folio,
        status: 'BORRADOR',
        clientId,
        userId: s.uid,
        productCategory: oneOf(body.productCategory, PRODUCT_CATEGORIES) ?? 'GRANO',
        quoteUnit: oneOf(body.quoteUnit, QUOTE_UNITS) ?? 'TONELADA',
        serviceType: cstr(body.serviceType, 200),
        frequency: cstr(body.frequency, 120) ?? 'Servicio único',
        ivaRate: cnum(body.ivaRate, 0, 30, 16),
        distanceKm: cnum(body.distanceKm, 0, 5000, 0) || null,
        validUntil: new Date(Date.now() + 15 * 86400000),
      },
    });
    // Expediente digital (idea #4): token público + evento de creación
    await ensureExpediente(quote.id);
    // Bitácora: la creación entra al pipeline y queda atribuida
    await audit('QUOTE_CREATE', {
      req,
      description: `Borrador ${folio} creado`,
      detail: `folio:${folio}`,
      actor: { uid: s.uid, name: s.name, role: s.role },
    });
    return NextResponse.json({ quote });
  } catch (e) {
    return errorResponse(e);
  }
}
