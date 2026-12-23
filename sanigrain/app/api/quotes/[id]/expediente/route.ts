// Expediente digital de una cotización (idea #4) — panel del equipo interno
// GET  → token, URL, QR y bitácora de eventos
// POST → publica una nota comercial en la bitácora (visible para el cliente)
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, errorResponse, HttpError } from '@/lib/auth';
import { ensureExpediente, logEvent, expedienteUrl, qrDataUrl } from '@/lib/expediente';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const token = await ensureExpediente(id);
    if (!token) throw new HttpError(404, 'Cotización no encontrada');

    const origin = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'localhost:3000';
    const proto = req.headers.get('x-forwarded-proto') ?? 'http';
    const url = expedienteUrl(`${proto}://${origin}`, token);
    const qr = await qrDataUrl(url);

    const events = await db.expedienteEvent.findMany({
      where: { quoteId: id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return NextResponse.json({ token, url, qr, events });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const detail = String(body.detail ?? '').trim();
    if (detail.length < 3) throw new HttpError(400, 'La nota debe tener al menos 3 caracteres.');
    if (detail.length > 500) throw new HttpError(400, 'La nota no puede exceder 500 caracteres.');

    const quote = await db.quote.findUnique({ where: { id }, select: { id: true } });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');

    // Guardrail: la bitácora es comercial — bloquea contenido operativo/dosis
    if (/\b(dosis|ppm|g\/|ml\/|gramos por|litros por|mezcl)\b/i.test(detail)) {
      throw new HttpError(400, 'La bitácora del expediente es comercial: no se permiten indicaciones de dosis ni mezclas.');
    }

    await logEvent(id, 'NOTE', 'Nota del equipo comercial', detail, s.name);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
