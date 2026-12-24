import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { computePricing, type PricingInput } from '@/lib/pricing';
import { evaluateAssessment } from '@/lib/safety';
import { audit } from '@/lib/security';

function num(v: unknown, d = 0): number {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : d;
}
function bool(v: unknown): boolean | null {
  if (v === true || v === false) return v;
  return null;
}
// Cadenas acotadas: el texto libre del cliente no puede convertir el PATCH
// en un vector de hinchado de BD (lím. 2000 caracteres por campo).
function nstr(v: unknown, max = 2000): string | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}
// Números acotados por dominio: evita valores absurdos que corrompan el motor de precios
const MAX_TONS = 10_000_000; // 10 Mt — muy por encima de cualquier instalación
const MAX_MONEY = 10_000_000_000; // 10 mil millones MXN
function cnumB(v: unknown, min: number, max: number, d = 0): number {
  const n = num(v, d);
  return Math.min(Math.max(n, min), max);
}

// GET /api/quotes/[id]
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const quote = await db.quote.findUnique({
      where: { id },
      include: {
        client: true, user: { select: { id: true, name: true, email: true, role: true, phone: true, title: true, zone: true, certification: true } },
        lots: true, pests: true, lines: { orderBy: { order: 'asc' } },
        assessment: true, followUps: { orderBy: { date: 'desc' } }, validations: { include: { user: { select: { name: true } } } },
      },
    });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');
    return NextResponse.json({ quote });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/quotes/[id] — guarda borrador con recalculo del motor de precios
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;
    const existing = await db.quote.findUnique({ where: { id }, include: { lines: true, lots: true } });
    if (!existing) throw new HttpError(404, 'Cotización no encontrada');

    const b = await req.json();
    const dims = (b.dimensions && typeof b.dimensions === 'object' && !Array.isArray(b.dimensions)) ? b.dimensions : {};
    const includeInspection = dims.includeInspection === true;
    // Topes de colección: el cliente no puede enviar 100 000 lotes/plagas
    const lots = Array.isArray(b.lots) ? b.lots.slice(0, 200) : [];
    const tons = cnumB(b.tons, 0, MAX_TONS);
    const m3 = cnumB(b.m3, 0, MAX_TONS);

    const tariffs = await db.tariff.findMany({ where: { active: true } });
    const pricingInput: PricingInput = {
      productCategory: nstr(b.productCategory) ?? 'GRANO',
      productName: lots[0]?.productName || existing.lots[0]?.productName || 'Producto almacenado',
      quoteUnit: nstr(b.quoteUnit) ?? 'TONELADA',
      tons,
      m3,
      facilityType: nstr(b.facilityType),
      facilityCount: Math.max(Math.round(cnumB(b.facilityCount, 1, 10_000, 1)), 0),
      lotsCount: lots.length,
      frequency: nstr(b.frequency),
      includeInspection,
      distanceKm: cnumB(b.distanceKm, 0, 5000) > 0 ? cnumB(b.distanceKm, 0, 5000) : null,
      tariffs,
      discount: cnumB(b.discount, 0, MAX_MONEY),
      ivaRate: cnumB(b.ivaRate, 0, 30, 16),
      scenario: ['A', 'B', 'C'].includes(String(b.scenarioApplied ?? '')) ? String(b.scenarioApplied) : null,
    };
    const result = computePricing(pricingInput);

    const data: Record<string, unknown> = {
      clientId: nstr(b.clientId) ?? existing.clientId,
      productCategory: nstr(b.productCategory) ?? existing.productCategory,
      quoteUnit: nstr(b.quoteUnit) ?? existing.quoteUnit,
      serviceType: nstr(b.serviceType),
      frequency: nstr(b.frequency) ?? 'Servicio único',
      aGranel: bool(b.aGranel),
      encostalado: bool(b.encostalado),
      occupied: bool(b.occupied),
      personnelPresent: bool(b.personnelPresent),
      otherProducts: bool(b.otherProducts),
      connectedFacilities: bool(b.connectedFacilities),
      hermeticity: nstr(b.hermeticity),
      ventilation: bool(b.ventilation),
      openings: bool(b.openings),
      structuralDamage: bool(b.structuralDamage),
      hasPlans: bool(b.hasPlans),
      safeAccess: bool(b.safeAccess),
      riskAssessment: bool(b.riskAssessment),
      facilityType: nstr(b.facilityType),
      facilityCount: Math.max(Math.round(cnumB(b.facilityCount, 1, 10_000, 1)), 1),
      capacityTons: cnumB(b.capacityTons, 0, MAX_TONS) > 0 ? cnumB(b.capacityTons, 0, MAX_TONS) : null,
      occupancyTons: cnumB(b.occupancyTons, 0, MAX_TONS) > 0 ? cnumB(b.occupancyTons, 0, MAX_TONS) : null,
      heightM: cnumB(b.heightM, 0, 500) > 0 ? cnumB(b.heightM, 0, 500) : null,
      surfaceM2: cnumB(b.surfaceM2, 0, MAX_TONS) > 0 ? cnumB(b.surfaceM2, 0, MAX_TONS) : null,
      dimensions: JSON.stringify(dims).slice(0, 20_000),
      volumeM3: cnumB(b.volumeM3, 0, MAX_TONS) > 0 ? cnumB(b.volumeM3, 0, MAX_TONS) : null,
      tons,
      kg: cnumB(b.kg, 0, MAX_MONEY) > 0 ? cnumB(b.kg, 0, MAX_MONEY) : tons * 1000,
      m3,
      measurementMethod: nstr(b.measurementMethod) === 'ASISTIDA' ? 'ASISTIDA' : 'MANUAL',
      measurementConfidence: cnumB(b.measurementConfidence, 0, 100) > 0 ? Math.round(cnumB(b.measurementConfidence, 0, 100)) : null,
      scenarioApplied: ['A', 'B', 'C'].includes(String(b.scenarioApplied ?? '')) ? String(b.scenarioApplied) : null,
      scenarios: typeof b.scenarios === 'string' && b.scenarios.startsWith('{') ? b.scenarios.slice(0, 20_000) : null,
      distanceKm: cnumB(b.distanceKm, 0, 5000) > 0 ? cnumB(b.distanceKm, 0, 5000) : null,
      discount: Math.min(Math.max(result.discount, 0), MAX_MONEY),
      discountReason: nstr(b.discountReason, 500),
      ivaRate: cnumB(b.ivaRate, 0, 30, 16),
      subtotal: result.subtotal,
      ivaAmount: result.ivaAmount,
      total: result.total,
      observations: nstr(b.observations),
      technicalNotes: nstr(b.technicalNotes),
      ambientNotes: nstr(b.ambientNotes),
    };

    // Rentabilidad — solo roles autorizados
    if (s.role === 'ADMIN' || s.role === 'SUPERVISOR') {
      data.costOperative = num(b.costOperative);
      data.costStaff = num(b.costStaff);
      data.costMaterials = num(b.costMaterials);
      data.costLogistics = num(b.costLogistics);
    }

    // Estado: el vendedor guarda como BORRADOR o ESTIMACION_PRELIMINAR; no puede saltarse la validación técnica
    if (nstr(b.status) && ['BORRADOR', 'ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION'].includes(nstr(b.status)!)) {
      data.status = nstr(b.status);
    }

    await db.$transaction(async (tx) => {
      await tx.quote.update({ where: { id }, data: data as never });
      await tx.quoteLine.deleteMany({ where: { quoteId: id } });
      if (result.lines.length) {
        await tx.quoteLine.createMany({
          data: result.lines.map((l) => ({ ...l, quoteId: id })),
        });
      }
      await tx.quoteLot.deleteMany({ where: { quoteId: id } });
      if (lots.length) {
        await tx.quoteLot.createMany({
          data: lots.map((l: Record<string, unknown>) => ({
            quoteId: id,
            productId: nstr(l.productId),
            productName: nstr(l.productName, 200) || 'Producto',
            variety: nstr(l.variety, 200),
            category: nstr(l.category, 50) ?? 'GRANO',
            presentation: nstr(l.presentation, 100),
            lotCode: nstr(l.lotCode, 100),
            storedAt: nstr(l.storedAt, 40),
            tons: cnumB(l.tons, 0, MAX_TONS),
            kg: cnumB(l.kg, 0, MAX_MONEY) || cnumB(l.tons, 0, MAX_TONS) * 1000,
            m3: cnumB(l.m3, 0, MAX_TONS),
            condition: nstr(l.condition, 200),
          })),
        });
      }
      await tx.quotePest.deleteMany({ where: { quoteId: id } });
      const pests = Array.isArray(b.pests) ? b.pests : [];
      if (pests.length) {
        await tx.quotePest.createMany({
          data: pests.map((p: Record<string, unknown>) => ({
            quoteId: id,
            pestId: nstr(p.pestId),
            commonName: nstr(p.commonName, 200) || 'Sin identificación',
            scientificName: nstr(p.scientificName, 200),
            idLevel: ['CONFIRMADA', 'PROBABLE', 'REPORTADA'].includes(String(p.idLevel)) ? String(p.idLevel) : 'PROBABLE',
            evidence: nstr(p.evidence, 1000),
            distribution: nstr(p.distribution, 500),
            affectedLot: nstr(p.affectedLot, 100),
            detectionDate: nstr(p.detectionDate, 40),
            notes: nstr(p.notes, 1000),
          })),
        });
      }
    });

    // Recalcula evaluación técnica automática
    const fresh = await db.quote.findUnique({
      where: { id },
      select: { tons: true, m3: true, facilityCount: true, facilityType: true, volumeM3: true, surfaceM2: true, hermeticity: true, structuralDamage: true, safeAccess: true, personnelPresent: true, riskAssessment: true, ambientNotes: true, lots: { select: { id: true } }, pests: { select: { id: true } } },
    });
    if (fresh) {
      const evaluation = evaluateAssessment({
        tons: fresh.tons, m3: fresh.m3, facilityCount: fresh.facilityCount, facilityType: fresh.facilityType,
        volumeM3: fresh.volumeM3, surfaceM2: fresh.surfaceM2, hermeticity: fresh.hermeticity,
        structuralDamage: fresh.structuralDamage, safeAccess: fresh.safeAccess,
        personnelPresent: fresh.personnelPresent, riskAssessment: fresh.riskAssessment,
        ambientNotes: fresh.ambientNotes, lotsCount: fresh.lots.length, pestsCount: fresh.pests.length,
      });
      const prev = await db.technicalAssessment.findUnique({ where: { quoteId: id } });
      const saved = prev ? (JSON.parse(prev.checklist) as Record<string, boolean>) : {};
      const merged = { ...evaluation.flags, productDocumentation: saved.productDocumentation ?? false, emergencyPlan: saved.emergencyPlan ?? false };
      const missing = Object.entries(merged).filter(([, v]) => !v).map(([k]) => k);
      await upsertAssessment(id, merged, evaluation.status, missing);
    }

    const quote = await db.quote.findUnique({ where: { id }, include: { lines: { orderBy: { order: 'asc' } }, lots: true, pests: true, assessment: true } });
    return NextResponse.json({ quote, pricing: result });
  } catch (e) {
    return errorResponse(e);
  }
}

// helper para actualizar la evaluación automática tras guardar
async function upsertAssessment(quoteId: string, merged: Record<string, boolean>, status: string, missing: string[]) {
  const prev = await db.technicalAssessment.findUnique({ where: { quoteId } });
  if (prev && prev.status === 'NO_AUTORIZADA') {
    // la decisión del supervisor no se sobrescribe automáticamente
    await db.technicalAssessment.update({
      where: { quoteId },
      data: { checklist: JSON.stringify(merged), missing: JSON.stringify(missing), updatedAt: new Date() },
    });
    return;
  }
  if (prev) {
    await db.technicalAssessment.update({
      where: { quoteId },
      data: { status, checklist: JSON.stringify(merged), missing: JSON.stringify(missing), updatedAt: new Date() },
    });
  } else {
    await db.technicalAssessment.create({
      data: { quoteId, status, checklist: JSON.stringify(merged), missing: JSON.stringify(missing) },
    });
  }
}

// DELETE /api/quotes/[id]
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;
    const q = await db.quote.findUnique({ where: { id }, select: { status: true, folio: true } });
    if (!q) throw new HttpError(404, 'Cotización no encontrada');
    if (['ACEPTADA'].includes(q.status)) throw new HttpError(400, 'No se puede eliminar una cotización aceptada; conserva la versión histórica.');
    await db.quote.delete({ where: { id } });
    // Bitácora de seguridad: eliminación destructiva queda registrada
    await audit('QUOTE_DELETE', {
      req,
      description: `Cotización ${q.folio} eliminada`,
      detail: `folio:${q.folio}`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
