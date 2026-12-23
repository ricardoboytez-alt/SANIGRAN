import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';

// PATCH /api/clients/[id]
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;
    const b = await req.json();
    const client = await db.client.update({
      where: { id },
      data: {
        name: b.name ?? undefined,
        razonSocial: b.razonSocial ?? undefined,
        rfc: b.rfc ?? undefined,
        phone: b.phone ?? undefined,
        email: b.email ?? undefined,
        contact: b.contact ?? undefined,
        address: b.address ?? undefined,
        city: b.city ?? undefined,
        state: b.state ?? undefined,
        zip: b.zip ?? undefined,
      },
    });
    return NextResponse.json({ client });
  } catch (e) {
    return errorResponse(e);
  }
}

// DELETE /api/clients/[id]
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole('ADMIN');
    const { id } = await params;
    const inUse = await db.quote.count({ where: { clientId: id } });
    if (inUse > 0) throw new HttpError(400, 'El cliente tiene cotizaciones registradas; no se puede eliminar.');
    await db.client.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
