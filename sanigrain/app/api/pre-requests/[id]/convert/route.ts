// SANIGRAIN MX — Conversión de pre-solicitud a cotización borrador (idea #2)
// Crea cliente (si hace falta), cotización BORRADOR con el triage anotado y una plaga
// preliminar (idLevel SOSPECHA). El triage del bot nunca queda como diagnóstico confirmado.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse } from '@/lib/auth';
import { ensureExpediente } from '@/lib/expediente';

// POST /api/pre-requests/[id]/convert
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;

    const pr = await db.preRequest.findUnique({ where: { id } });
    if (!pr) return NextResponse.json({ error: 'Pre-solicitud no encontrada' }, { status: 404 });
    if (pr.status === 'CONVERTIDA' && pr.quoteId) {
      return NextResponse.json({ error: 'Ya convertida', quoteId: pr.quoteId }, { status: 409 });
    }

    // Cliente: reutiliza por nombre exacto si existe; si no, crea prospecto
    const contactName = pr.contactName?.trim() || `Prospecto ${pr.code}`;
    let client = await db.client.findFirst({ where: { name: contactName } });
    if (!client) {
      client = await db.client.create({
        data: {
          name: contactName.slice(0, 120),
          phone: pr.contactPhone?.slice(0, 40) ?? null,
          address: pr.location?.slice(0, 250) ?? null,
        },
      });
    }

    // Categoría de producto: madera si el contexto/triage lo indica; grano por defecto
    const ctx = `${pr.pestLabel} ${pr.context ?? ''}`.toLowerCase();
    const isWood = /madera|astilla|tabl|tablero|tarima|vig|carcoma/.test(ctx);
    const productCategory = isWood ? 'MADERA' : 'GRANO';

    const year = new Date().getFullYear();
    const count = await db.quote.count();
    const folio = `SG-${year}-${String(count + 1).padStart(4, '0')}`;

    const quote = await db.quote.create({
      data: {
        folio,
        status: 'BORRADOR',
        clientId: client.id,
        userId: s.uid,
        productCategory,
        quoteUnit: 'TONELADA',
        serviceType: 'Fumigación',
        frequency: 'Servicio único',
        observations: [
          `Pre-solicitud ${pr.code} generada por triage visual de SANIGRAIN BOT.`,
          `Triage: ${pr.pestLabel} — urgencia ${pr.urgency}, confianza ${pr.confidence}.`,
          pr.context ? `Contexto aparente: ${pr.context}.` : '',
          pr.location ? `Ubicación declarada: ${pr.location}.` : '',
        ].filter(Boolean).join(' '),
        technicalNotes: [
          pr.summary ?? '',
          'Triage preliminar del bot, SIN garantía de identificación: confirmar en la inspección técnica (GRAIN TECHNICAL ASSESSMENT).',
        ].filter(Boolean).join(' '),
        distanceKm: null,
        validUntil: new Date(Date.now() + 15 * 86400000),
      },
    });

    // Expediente digital (idea #4): token público + evento de creación
    await ensureExpediente(quote.id);

    await db.quotePest.create({
      data: {
        quoteId: quote.id,
        commonName: pr.pestLabel.slice(0, 120),
        idLevel: 'SOSPECHA',
        evidence: pr.hasPhoto ? 'Foto analizada por SANIGRAIN BOT (triage preliminar)' : 'Descripción del cliente vía bot',
        notes: pr.context ?? null,
        distribution: pr.location ? `Sitio declarado: ${pr.location}` : null,
      },
    });

    await db.preRequest.update({
      where: { id },
      data: {
        status: 'CONVERTIDA',
        quoteId: quote.id,
        handledById: pr.handledById ?? s.uid,
      },
    });

    return NextResponse.json({ quote: { id: quote.id, folio: quote.folio }, preRequest: { id, code: pr.code } }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
