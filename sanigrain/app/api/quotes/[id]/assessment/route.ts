import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { evaluateAssessment } from '@/lib/safety';

// GET /api/quotes/[id]/assessment
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const quote = await db.quote.findUnique({
      where: { id },
      select: {
        tons: true, m3: true, facilityCount: true, facilityType: true, volumeM3: true, surfaceM2: true,
        hermeticity: true, structuralDamage: true, safeAccess: true, personnelPresent: true,
        riskAssessment: true, ambientNotes: true, technicalNotes: true, status: true,
        measurementMethod: true, measurementConfidence: true, dimensions: true,
        lots: { select: { id: true, productName: true } },
        pests: { select: { id: true, commonName: true, idLevel: true } },
        lines: { select: { kind: true } },
        assessment: { include: { validatedBy: { select: { name: true, role: true } } } },
        validations: { include: { user: { select: { name: true } } }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');

    // Datos de medición asistida (geometría, dimensiones y fotos) para revisión del supervisor
    let measurement: { method: string; confidence: number | null; data: Record<string, unknown> | null } = { method: 'MANUAL', confidence: null, data: null };
    if (quote.measurementMethod === 'ASISTIDA') {
      let mdata: Record<string, unknown> | null = null;
      try {
        const dims = JSON.parse(quote.dimensions || '{}');
        if (dims.measure && typeof dims.measure === 'object') mdata = dims.measure;
      } catch { /* sin datos */ }
      measurement = { method: 'ASISTIDA', confidence: quote.measurementConfidence ?? null, data: mdata };
    }

    const evaluation = evaluateAssessment({
      tons: quote.tons, m3: quote.m3, facilityCount: quote.facilityCount, facilityType: quote.facilityType,
      volumeM3: quote.volumeM3, surfaceM2: quote.surfaceM2, hermeticity: quote.hermeticity,
      structuralDamage: quote.structuralDamage, safeAccess: quote.safeAccess,
      personnelPresent: quote.personnelPresent, riskAssessment: quote.riskAssessment,
      ambientNotes: quote.ambientNotes, lotsCount: quote.lots.length, pestsCount: quote.pests.length,
    });

    // flags manuales guardadas
    const saved = quote.assessment ? (JSON.parse(quote.assessment.checklist) as Record<string, boolean>) : {};
    const merged = {
      ...evaluation.flags,
      productDocumentation: saved.productDocumentation ?? false,
      emergencyPlan: saved.emergencyPlan ?? false,
    };
    const missing = Object.entries(merged).filter(([, v]) => !v).map(([k]) => k);
    const productDocVerified = await db.fumigantProduct.count({ where: { docStatus: 'VERIFICADO', active: true } });

    return NextResponse.json({
      evaluation: { ...evaluation, flags: merged, missing },
      quote: { status: quote.status, technicalNotes: quote.technicalNotes, m3: quote.m3, pests: quote.pests },
      measurement,
      stored: quote.assessment,
      validations: quote.validations,
      productDocVerified,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

// PUT /api/quotes/[id]/assessment — actualiza flags manuales y notas (supervisor/admin)
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireRole('ADMIN', 'SUPERVISOR');
    const { id } = await params;
    const b = await req.json();

    const quote = await db.quote.findUnique({
      where: { id },
      select: {
        tons: true, m3: true, facilityCount: true, facilityType: true, volumeM3: true, surfaceM2: true,
        hermeticity: true, structuralDamage: true, safeAccess: true, personnelPresent: true,
        riskAssessment: true, ambientNotes: true,
        lots: { select: { id: true } }, pests: { select: { id: true } },
        assessment: true,
      },
    });
    if (!quote) throw new HttpError(404, 'Cotización no encontrada');

    const evaluation = evaluateAssessment({
      tons: quote.tons, m3: quote.m3, facilityCount: quote.facilityCount, facilityType: quote.facilityType,
      volumeM3: quote.volumeM3, surfaceM2: quote.surfaceM2, hermeticity: quote.hermeticity,
      structuralDamage: quote.structuralDamage, safeAccess: quote.safeAccess,
      personnelPresent: quote.personnelPresent, riskAssessment: quote.riskAssessment,
      ambientNotes: quote.ambientNotes, lotsCount: quote.lots.length, pestsCount: quote.pests.length,
    });

    const saved = quote.assessment ? (JSON.parse(quote.assessment.checklist) as Record<string, boolean>) : {};
    const merged = {
      ...evaluation.flags,
      productDocumentation: b.productDocumentation ?? saved.productDocumentation ?? false,
      emergencyPlan: b.emergencyPlan ?? saved.emergencyPlan ?? false,
    };
    const missing = Object.entries(merged).filter(([, v]) => !v).map(([k]) => k);

    // El supervisor puede fijar NO_AUTORIZADA de forma explícita
    let status = evaluation.status;
    if (b.overrideStatus && b.overrideStatus !== status) {
      status = b.overrideStatus;
    }
    if (merged.productDocumentation && merged.emergencyPlan && missing.length === 0 && status === 'PENDIENTE_INSPECCION') {
      status = 'COMPLETA';
    }

    const data = {
      status,
      checklist: JSON.stringify(merged),
      missing: JSON.stringify(missing),
      riskNotes: b.riskNotes ?? quote.assessment?.riskNotes ?? null,
      ambientNotes: b.ambientNotes ?? quote.ambientNotes ?? null,
      validatedById: status === 'COMPLETA' ? s.uid : quote.assessment?.validatedById ?? null,
      validatedAt: status === 'COMPLETA' ? new Date() : quote.assessment?.validatedAt ?? null,
      updatedAt: new Date(),
    };

    if (quote.assessment) {
      await db.technicalAssessment.update({ where: { quoteId: id }, data });
    } else {
      await db.technicalAssessment.create({ data: { quoteId: id, ...data } });
    }

    // Si todo completo, la cotización queda lista para solicitar validación
    if (status === 'COMPLETA') {
      await db.quote.updateMany({
        where: { id, status: { in: ['BORRADOR', 'ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION'] } },
        data: { status: 'PENDIENTE_VALIDACION' },
      });
    }

    const stored = await db.technicalAssessment.findUnique({ where: { quoteId: id } });
    return NextResponse.json({ ok: true, stored });
  } catch (e) {
    return errorResponse(e);
  }
}
