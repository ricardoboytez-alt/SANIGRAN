// SANIGRAIN MX — Pre-solicitudes generadas por el triage visual del bot (idea #2)
// Pipeline de demanda: NUEVA → CONTACTADA → CONVERTIDA (o DESCARTADA).
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';

// GET /api/pre-requests?status= — lista para el pipeline (sin foto para no saturar la respuesta)
export async function GET(req: NextRequest) {
  try {
    await requireSession();
    const status = req.nextUrl.searchParams.get('status') ?? undefined;
    const items = await db.preRequest.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, code: true, source: true, pestGroup: true, pestLabel: true, urgency: true, confidence: true,
        context: true, summary: true, notes: true, location: true, lat: true, lng: true,
        contactName: true, contactPhone: true, status: true, discardReason: true,
        quoteId: true, quote: { select: { folio: true } },
        handledBy: { select: { name: true } },
        createdAt: true, hasPhoto: true,
      },
    });
    return NextResponse.json({ preRequests: items });
  } catch (e) {
    return errorResponse(e);
  }
}

const GROUPS = ['COLEOPTERA', 'LEPIDOPTERA', 'HONGOS', 'ACAROS', 'ROEDOR', 'SIN_EVIDENCIA', 'INDETERMINADO'];
const LEVELS = ['ALTA', 'MEDIA', 'BAJA'];
const MAX_PHOTO_CHARS = 3_200_000;

// POST /api/pre-requests — crea pre-solicitud (desde el bot tras un triage, o manual)
export async function POST(req: NextRequest) {
  try {
    const s = await requireSession();
    const b = await req.json().catch(() => ({}));

    const group = String(b.pestGroup ?? 'INDETERMINADO').toUpperCase().trim();
    const urgency = String(b.urgency ?? 'MEDIA').toUpperCase().trim();
    const confidence = String(b.confidence ?? 'MEDIA').toUpperCase().trim();

    const year = new Date().getFullYear();
    const count = await db.preRequest.count();
    const code = `PS-${year}-${String(count + 1).padStart(4, '0')}`;

    const hasPhoto = typeof b.photo === 'string' && b.photo.startsWith('data:image/') && b.photo.length <= MAX_PHOTO_CHARS;

    const created = await db.preRequest.create({
      data: {
        code,
        source: String(b.source ?? 'BOT').toUpperCase() === 'MANUAL' ? 'MANUAL' : 'BOT',
        pestGroup: (GROUPS.includes(group) ? group : 'INDETERMINADO'),
        pestLabel: String(b.pestLabel ?? 'Situación por evaluar en sitio').slice(0, 120),
        urgency: (LEVELS.includes(urgency) ? urgency : 'MEDIA'),
        confidence: (LEVELS.includes(confidence) ? confidence : 'MEDIA'),
        context: typeof b.context === 'string' ? b.context.slice(0, 300) : null,
        summary: typeof b.summary === 'string' ? b.summary.slice(0, 600) : null,
        notes: typeof b.notes === 'string' ? b.notes.slice(0, 500) : null,
        photo: hasPhoto ? b.photo : null,
        hasPhoto,
        location: typeof b.location === 'string' ? b.location.slice(0, 250) : null,
        lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : null,
        lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : null,
        contactName: typeof b.contactName === 'string' ? b.contactName.slice(0, 120) : null,
        contactPhone: typeof b.contactPhone === 'string' ? b.contactPhone.slice(0, 40) : null,
      },
    });
    return NextResponse.json({ preRequest: { id: created.id, code: created.code } }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
