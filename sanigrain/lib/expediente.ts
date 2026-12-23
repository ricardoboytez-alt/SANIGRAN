// SANIGRAIN MX — Expediente digital con QR (idea #4)
// Enlace público + código QR por cotización: convierte el documento impreso en la
// puerta de entrada a una bitácora viva de avance comercial.
// Reglas: NUNCA expone dosis, protocolos operativos, costos internos ni rentabilidad.
import 'server-only';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { db } from '@/lib/db';

export function newToken(): string {
  return randomBytes(16).toString('hex');
}

export function expedienteUrl(origin: string, token: string): string {
  return `${origin}/expediente/${token}`;
}

export async function qrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 480,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#062654', light: '#FFFFFF' },
  });
}

// Evento de bitácora (timeline público del expediente)
export async function logEvent(quoteId: string, type: string, title: string, detail?: string, by?: string) {
  await db.expedienteEvent.create({
    data: { quoteId, type, title, detail: detail?.trim() || null, by: by?.trim() || null },
  });
}

// Garantiza un token público por cotización (generación diferida) + evento de creación
export async function ensureExpediente(quoteId: string): Promise<string | null> {
  const q = await db.quote.findUnique({ where: { id: quoteId }, select: { id: true, publicToken: true } });
  if (!q) return null;
  if (q.publicToken) return q.publicToken;

  let token = newToken();
  for (let i = 0; i < 3; i++) {
    const clash = await db.quote.findUnique({ where: { publicToken: token }, select: { id: true } });
    if (!clash) break;
    token = newToken();
  }
  await db.quote.update({ where: { id: quoteId }, data: { publicToken: token, tokenAt: new Date() } });
  await logEvent(quoteId, 'CREATED', 'Expediente digital creado', 'Se generó el enlace y el código QR de seguimiento para el cliente.', 'Sistema');
  return token;
}

// Payload público del expediente — solo información comercial apta para el cliente
export async function publicExpediente(token: string, origin: string) {
  const q = await db.quote.findUnique({
    where: { publicToken: token },
    select: {
      id: true,
      folio: true,
      status: true,
      productCategory: true,
      serviceType: true,
      frequency: true,
      tons: true,
      m3: true,
      measurementMethod: true,
      measurementConfidence: true,
      facilityType: true,
      facilityCount: true,
      hermeticity: true,
      distanceKm: true,
      subtotal: true,
      discount: true,
      ivaRate: true,
      ivaAmount: true,
      total: true,
      createdAt: true,
      updatedAt: true,
      validUntil: true,
      client: { select: { name: true, city: true, state: true } },
      user: { select: { name: true, title: true, phone: true, email: true, zone: true, certification: true } },
      lots: { select: { productName: true, variety: true, tons: true, presentation: true, lotCode: true, storedAt: true } },
      pests: { select: { commonName: true, scientificName: true, idLevel: true } },
      expediente: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!q) return null;

  const url = expedienteUrl(origin, token);
  const [qr, settings] = await Promise.all([
    qrDataUrl(url),
    db.companySettings.findUnique({ where: { id: '1' } }),
  ]);

  return {
    folio: q.folio,
    status: q.status,
    productCategory: q.productCategory,
    serviceType: q.serviceType,
    frequency: q.frequency,
    tons: q.tons,
    m3: q.m3,
    measurementMethod: q.measurementMethod,
    measurementConfidence: q.measurementConfidence,
    facilityType: q.facilityType,
    facilityCount: q.facilityCount,
    hermeticity: q.hermeticity,
    distanceKm: q.distanceKm,
    subtotal: q.subtotal,
    discount: q.discount,
    ivaRate: q.ivaRate,
    ivaAmount: q.ivaAmount,
    total: q.total,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    validUntil: q.validUntil,
    client: q.client,
    seller: q.user?.name ?? '—',
    sellerTitle: q.user?.title ?? null,
    sellerPhone: q.user?.phone ?? null,
    sellerEmail: q.user?.email ?? null,
    sellerZone: q.user?.zone ?? null,
    sellerCertification: q.user?.certification ?? null,
    lots: q.lots,
    pests: q.pests,
    events: q.expediente,
    pdfUrl: `${origin}/api/expediente/${token}/pdf`,
    url,
    qr,
    company: settings
      ? { nombreComercial: settings.nombreComercial, phone: settings.phone, email: settings.email, web: settings.web }
      : { nombreComercial: 'SANIGRAIN MX', phone: null, email: null, web: null },
  };
}

export type PublicExpediente = Awaited<ReturnType<typeof publicExpediente>>;
