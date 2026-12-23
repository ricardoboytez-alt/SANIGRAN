// Genera el PDF real de SG-2026-0042 con datos de la DB y verifica la nota de medición asistida
// Incluye el bloque de expediente digital (QR + URL) de la idea #4
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
import { generateQuotePdf, type PdfQuote, type PdfSettings } from '../lib/pdf';
import { parseScenariosSnapshot } from '../lib/scenarios';
import QRCode from 'qrcode';
import { writeFile } from 'node:fs/promises';

const expedienteUrl = (origin: string, token: string) => `${origin}/expediente/${token}`;
const qrDataUrl = (text: string) => QRCode.toDataURL(text, { width: 480, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#062654', light: '#FFFFFF' } });

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

const fmtDate = (d: Date | null) => d ? new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d) : '—';

async function main() {
  const q = await db.quote.findUnique({
    where: { folio: 'SG-2026-0042' },
    include: { client: true, user: true, lines: true, lots: true, pests: true },
  });
  if (!q) throw new Error('quote not found');
  const s = await db.companySettings.findUnique({ where: { id: '1' } });

  // Expediente digital (idea #4): QR + URL en la portada
  const ORIGIN = 'http://localhost:3000';
  const expediente = q.publicToken
    ? { url: expedienteUrl(ORIGIN, q.publicToken), qr: await qrDataUrl(expedienteUrl(ORIGIN, q.publicToken)) }
    : undefined;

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
    expediente,
  };
  const settings: PdfSettings = {
    nombreComercial: s?.nombreComercial ?? 'SANIGRAIN MX', razonSocial: s?.razonSocial, rfc: s?.rfc,
    domicilio: s?.domicilio, phone: s?.phone, email: s?.email, web: s?.web, bankData: s?.bankData,
    terms: s?.terms, pdfIntro: s?.pdfIntro, signatureName: s?.signatureName, signatureTitle: s?.signatureTitle,
    responsibleTechnical: s?.responsibleTechnical, validityDays: s?.validityDays,
  };

  const doc = generateQuotePdf(quote, settings);
  const buf = Buffer.from(doc.output('arraybuffer'));
  const out = '/home/z/my-project/download/SG-2026-0042.pdf';
  await writeFile(out, buf);
  console.log('PDF escrito:', out, Math.round(buf.length / 1024), 'KB');
  process.exit(0);
}
main();
