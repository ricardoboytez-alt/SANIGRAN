import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse } from '@/lib/auth';

// GET /api/clients?q= — autocompletar clientes
export async function GET(req: NextRequest) {
  try {
    await requireSession();
    const q = req.nextUrl.searchParams.get('q') ?? '';
    const clients = await db.client.findMany({
      where: q
        ? { OR: [{ name: { contains: q } }, { razonSocial: { contains: q } }, { rfc: { contains: q } }] }
        : {},
      orderBy: { name: 'asc' },
      take: 50,
    });
    return NextResponse.json({ clients });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/clients — crear cliente sin salir del cotizador
export async function POST(req: NextRequest) {
  try {
    await requireRole('ADMIN', 'VENDEDOR');
    const b = await req.json();
    if (!b.name) return NextResponse.json({ error: 'El nombre del cliente es requerido' }, { status: 400 });
    const client = await db.client.create({
      data: {
        name: b.name,
        razonSocial: b.razonSocial || null,
        rfc: b.rfc || null,
        phone: b.phone || null,
        email: b.email || null,
        contact: b.contact || null,
        address: b.address || null,
        city: b.city || null,
        state: b.state || null,
        zip: b.zip || null,
      },
    });
    return NextResponse.json({ client });
  } catch (e) {
    return errorResponse(e);
  }
}
