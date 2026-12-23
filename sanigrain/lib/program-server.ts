// SANIGRAIN MX — Programas anuales: lógica de servidor (idea #5)
// Generación del contrato marco al aceptar una cotización + borradores
// automáticos de la siguiente cotización a precio bloqueado.
import 'server-only';
import { db } from '@/lib/db';
import { HttpError } from '@/lib/auth';
import { pickCycleDays, totalCyclesFor } from '@/lib/program';
import { logEvent } from '@/lib/expediente';

const DAY = 86400000;

// Folio siguiente con reintento ante colisión
async function nextFolio(): Promise<string> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 6; i++) {
    const count = await db.quote.count();
    const folio = `SG-${year}-${String(count + 1).padStart(4, '0')}`;
    const clash = await db.quote.findUnique({ where: { folio }, select: { id: true } });
    if (!clash) return folio;
  }
  return `SG-${year}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

// Código de programa siguiente con reintento
async function nextProgramCode(): Promise<string> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 6; i++) {
    const count = await db.annualProgram.count();
    const code = `PA-${year}-${String(count + 1).padStart(4, '0')}`;
    const clash = await db.annualProgram.findUnique({ where: { code }, select: { id: true } });
    if (!clash) return code;
  }
  return `PA-${year}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

// Contexto técnico congelado: producto principal, plaga principal, instalación
function frozenContext(quote: {
  lots: { productName: string; tons: number }[];
  pests: { commonName: string; idLevel: string }[];
  facilityType: string | null;
}) {
  const product = quote.lots.sort((a, b) => b.tons - a.tons)[0]?.productName ?? null;
  const pest = quote.pests[0]
    ? `${quote.pests[0].commonName} (${quote.pests[0].idLevel.toLowerCase()})`
    : null;
  return { product, pest, facility: quote.facilityType };
}

// Genera el borrador de cotización de un ciclo — precio bloqueado (contrato marco)
export async function generateCycleDraft(programId: string, cycleId: string) {
  const program = await db.annualProgram.findUnique({
    where: { id: programId },
    include: { quote: { include: { lines: true } }, cyclesList: true },
  });
  if (!program) throw new HttpError(404, 'Programa no encontrado');
  const cycle = program.cyclesList.find((c) => c.id === cycleId);
  if (!cycle) throw new HttpError(404, 'Ciclo no encontrado');
  if (cycle.status === 'APLICADO') throw new HttpError(400, 'El ciclo ya fue aplicado');
  if (cycle.draftQuoteId) {
    const existing = await db.quote.findUnique({ where: { id: cycle.draftQuoteId }, select: { id: true, folio: true } });
    return { id: existing?.id ?? cycle.draftQuoteId, folio: existing?.folio ?? '', created: false };
  }

  const src = program.quote;
  const folio = await nextFolio();
  const newId = `${programId}c${cycle.seq}q${Date.now().toString(36)}`;
  const due = new Date(cycle.dueDate);
  const created = await db.quote.create({
    data: {
      id: newId,
      folio,
      status: 'BORRADOR',
      clientId: program.clientId,
      userId: program.userId,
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
      observations: src.observations,
      technicalNotes: src.technicalNotes,
      // Precio bloqueado: las líneas se copian verbatim del contrato marco
      lines: {
        create: src.lines.map((l) => ({
          concept: l.concept, kind: l.kind, quantity: l.quantity,
          unit: l.unit, unitPrice: l.unitPrice, amount: l.amount, order: l.order,
        })),
      },
      validUntil: new Date(due.getTime() + 15 * DAY),
    },
  });
  await db.quote.update({
    where: { id: created.id },
    data: {
      observations: [
        src.observations,
        `Ciclo ${cycle.seq} de ${program.totalCycles} del programa anual ${program.code} — re-aplicación programada para el ${due.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' })}. Precio bloqueado por contrato marco.`,
      ].filter(Boolean).join('\n\n'),
      subtotal: src.subtotal, ivaAmount: src.ivaAmount, total: src.total,
    },
  });
  await db.programCycle.update({
    where: { id: cycle.id },
    data: { draftQuoteId: created.id, status: 'COTIZADO' },
  });
  await logEvent(src.id, 'SERVICE', `Borrador de re-aplicación generado (${folio})`, `Ciclo ${cycle.seq} del programa anual ${program.code}.`, 'Sistema');
  return { id: created.id, folio, created: true };
}

// Garantiza el programa anual de una cotización aceptada (idempotente).
// Se invoca al transicionar a ACEPTADA y desde la tarjeta de la cotización.
export async function ensureProgramForQuote(quoteId: string, actorName?: string) {
  const quote = await db.quote.findUnique({
    where: { id: quoteId },
    include: { lots: true, pests: { orderBy: { idLevel: 'asc' } }, lines: true },
  });
  if (!quote) throw new HttpError(404, 'Cotización no encontrada');

  const existing = await db.annualProgram.findUnique({ where: { quoteId }, include: { cyclesList: true } });
  if (existing) return { program: existing, created: false };

  if (quote.status !== 'ACEPTADA') throw new HttpError(400, 'Solo las cotizaciones aceptadas generan programa anual');
  if (quote.total <= 0) throw new HttpError(400, 'La cotización no tiene propuesta económica para programar');

  const rule = pickCycleDays(quote.productCategory, quote.pests);
  const totalCycles = totalCyclesFor(rule.days);
  const code = await nextProgramCode();
  const startDate = new Date();
  const program = await db.annualProgram.create({
    data: {
      code,
      quoteId: quote.id,
      clientId: quote.clientId,
      userId: quote.userId,
      status: 'ACTIVO',
      startDate,
      endDate: new Date(startDate.getTime() + 365 * DAY),
      cycleDays: rule.days,
      cycleRule: rule.rationale,
      totalCycles,
      lockedSubtotal: quote.subtotal,
      lockedTotal: quote.total,
      productLabel: frozenContext(quote).product,
      pestLabel: frozenContext(quote).pest,
      facilityLabel: frozenContext(quote).facility,
      tons: quote.tons,
      volumeM3: quote.m3,
      cyclesList: {
        create: Array.from({ length: totalCycles }, (_, i) => ({
          seq: i + 1,
          dueDate: new Date(startDate.getTime() + (i + 1) * rule.days * DAY),
        })),
      },
    },
    include: { cyclesList: true },
  });

  await logEvent(quote.id, 'SERVICE', `Programa anual de conservación activado (${code})`,
    `Contrato marco con ${totalCycles} ciclos de re-aplicación cada ${rule.days} días y precio bloqueado.`, actorName ?? 'Sistema');

  // Borrador automático de la siguiente cotización (primer ciclo) a precio bloqueado
  const first = program.cyclesList.sort((a, b) => a.seq - b.seq)[0];
  if (first) await generateCycleDraft(program.id, first.id);

  const fresh = await db.annualProgram.findUnique({ where: { id: program.id }, include: { cyclesList: true } });
  return { program: fresh ?? program, created: true };
}
