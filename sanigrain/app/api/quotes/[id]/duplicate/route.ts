import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';

// POST /api/quotes/[id]/duplicate — duplica como borrador
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR');
    const { id } = await params;
    const src = await db.quote.findUnique({
      where: { id },
      include: { lots: true, pests: true, lines: true },
    });
    if (!src) throw new HttpError(404, 'Cotización no encontrada');

    const count = await db.quote.count();
    const folio = `SG-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const newId = `${id}c${Date.now().toString(36)}`;

    await db.quote.create({
      data: {
        id: newId,
        folio,
        status: 'BORRADOR',
        clientId: src.clientId,
        userId: s.uid,
        productCategory: src.productCategory,
        quoteUnit: src.quoteUnit,
        serviceType: src.serviceType,
        frequency: src.frequency,
        aGranel: src.aGranel, encostalado: src.encostalado, occupied: src.occupied,
        personnelPresent: src.personnelPresent, otherProducts: src.otherProducts,
        connectedFacilities: src.connectedFacilities, hermeticity: src.hermeticity,
        ventilation: src.ventilation, openings: src.openings, structuralDamage: src.structuralDamage,
        hasPlans: src.hasPlans, safeAccess: src.safeAccess, riskAssessment: src.riskAssessment,
        facilityType: src.facilityType, facilityCount: src.facilityCount,
        capacityTons: src.capacityTons, occupancyTons: src.occupancyTons,
        heightM: src.heightM, surfaceM2: src.surfaceM2, dimensions: src.dimensions, volumeM3: src.volumeM3,
        tons: src.tons, kg: src.kg, m3: src.m3, distanceKm: src.distanceKm,
        discount: src.discount, discountReason: src.discountReason, ivaRate: src.ivaRate,
        observations: src.observations, technicalNotes: src.technicalNotes,
        validUntil: new Date(Date.now() + 15 * 86400000),
        lots: {
          create: src.lots.map((l) => ({
            productId: l.productId, productName: l.productName, variety: l.variety,
            category: l.category, presentation: l.presentation, lotCode: l.lotCode,
            storedAt: l.storedAt, tons: l.tons, kg: l.kg, m3: l.m3, condition: l.condition,
          })),
        },
        pests: {
          create: src.pests.map((p) => ({
            pestId: p.pestId, commonName: p.commonName, scientificName: p.scientificName,
            idLevel: p.idLevel, evidence: p.evidence, distribution: p.distribution,
            affectedLot: p.affectedLot, detectionDate: p.detectionDate, notes: p.notes,
          })),
        },
        lines: {
          create: src.lines.map((l) => ({
            concept: l.concept, kind: l.kind, quantity: l.quantity,
            unit: l.unit, unitPrice: l.unitPrice, amount: l.amount, order: l.order,
          })),
        },
      },
    });

    return NextResponse.json({ ok: true, id: newId, folio });
  } catch (e) {
    return errorResponse(e);
  }
}
