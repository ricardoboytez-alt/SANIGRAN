// PDF público del expediente (idea #4) — SIN autenticación, vía token
// Genera el PDF ejecutivo con el bloque de expediente digital (QR + URL).
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { qrDataUrl, expedienteUrl } from '@/lib/expediente';
import { audit } from '@/lib/security';
import { generateQuotePdf, type PdfQuote, type PdfSettings } from '@/lib/pdf';
import { parseScenariosSnapshot } from '@/lib/scenarios';

const fmtDate = (d: Date | null) => (d ? new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d) : '—');

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'localhost:3000';
  const proto = req.headers.get('x-forwarded-proto') ?? 'http';
  const origin = `${proto}://${host}`;

  const q = await db.quote.findUnique({
    where: { publicToken: token },
    include: { client: true, user: true, lines: true, lots: true, pests: true },
  });
  if (!q) return new Response('Expediente no encontrado', { status: 404 });

  // Trazabilidad: cada consulta del PDF público del expediente queda en la bitácora
  await audit('QUOTE_PDF', {
    req,
    description: 'PDF público del expediente digital consultado',
    detail: `folio:${q.folio}`,
  });

  const s = await db.companySettings.findUnique({ where: { id: '1' } });
  const url = expedienteUrl(origin, token);
  const qr = await qrDataUrl(url);

  const quote: PdfQuote = {
    folio: q.folio, status: q.status, createdAt: fmtDate(q.createdAt), validUntil: fmtDate(q.validUntil),
    client: { name: q.client.name, razonSocial: q.client.razonSocial, rfc: q.client.rfc, address: q.client.address, city: q.client.city, state: q.client.state, contact: q.client.contact, phone: q.client.phone, email: q.client.email },
    serviceType: q.serviceType, frequency: q.frequency, productCategory: q.productCategory, quoteUnit: q.quoteUnit,
    tons: q.tons, m3: q.m3, measurementMethod: q.measurementMethod, measurementConfidence: q.measurementConfidence,
    scenarios: parseScenariosSnapshot(q.scenarios), scenarioApplied: q.scenarioApplied,
    facilityType: q.facilityType, facilityCount: q.facilityCount,
    observations: q.observations, technicalNotes: q.technicalNotes, hermeticity: q.hermeticity, distanceKm: q.distanceKm,
    lines: q.lines.map((l) => ({ concept: l.concept, quantity: l.quantity, unit: l.unit, unitPrice: l.unitPrice, amount: l.amount })),
    subtotal: q.subtotal, discount: q.discount, ivaRate: q.ivaRate, ivaAmount: q.ivaAmount, total: q.total,
    pests: q.pests.map((p) => ({ commonName: p.commonName, idLevel: p.idLevel })),
    lots: q.lots.map((l) => ({ productName: l.productName, tons: l.tons, presentation: l.presentation, lotCode: l.lotCode })),
    sellerName: q.user.name,
    sellerTitle: q.user.title,
    sellerPhone: q.user.phone,
    sellerEmail: q.user.email,
    sellerZone: q.user.zone,
    sellerCertification: q.user.certification,
    expediente: { url, qr },
  };
  const settings: PdfSettings = {
    nombreComercial: s?.nombreComercial ?? 'SANIGRAIN MX', razonSocial: s?.razonSocial, rfc: s?.rfc,
    domicilio: s?.domicilio, phone: s?.phone, email: s?.email, web: s?.web, bankData: s?.bankData,
    terms: s?.terms, pdfIntro: s?.pdfIntro, signatureName: s?.signatureName, signatureTitle: s?.signatureTitle,
    responsibleTechnical: s?.responsibleTechnical, validityDays: s?.validityDays,
  };

  const doc = generateQuotePdf(quote, settings);
  const buf = Buffer.from(doc.output('arraybuffer'));
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${q.folio}-SANIGRAIN.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
