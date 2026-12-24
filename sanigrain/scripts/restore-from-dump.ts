/**
 * SANIGRAIN MX — Restauración de la BD local desde el rescate JSON del cloud.
 * Preserva TODOS los ids originales (users, clients, quotes, tokens, ciclos).
 * Correr con: npx tsx scripts/restore-from-dump.ts
 */
import 'dotenv/config';
import { PrismaClient } from '../app/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { scryptSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }) });
const D = '/home/z/my-project/backup-cloud';
const read = (n: string): any => JSON.parse(fs.readFileSync(`${D}/${n}.json`, 'utf8'));

function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(plain, salt, 64).toString('hex')}`;
}

const dt = (v: any): Date | null => (v ? new Date(v) : null);
const pick = <T extends object>(o: T, keys: readonly (keyof T)[]) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]));

async function main() {
  console.log('== Restauración desde', D, '==');

  // 0. Limpiar por si hubiera datos previos (orden seguro por FK)
  for (const t of ['debugLog', 'expedienteEvent', 'programCycle', 'annualProgram', 'chatMessage',
    'followUp', 'quoteValidation', 'technicalAssessment', 'quotePest', 'quoteLot', 'quoteLine',
    'quote', 'preRequest', 'tariff', 'regulatoryDoc', 'fumigantProduct', 'pest', 'product',
    'client', 'user', 'companySettings']) {
    await (db as any)[t].deleteMany();
  }

  // 1. Configuración de la empresa
  const s = read('catalog_settings');
  if (s) {
    await db.companySettings.create({ data: {
      id: '1', nombreComercial: s.nombreComercial, razonSocial: s.razonSocial, rfc: s.rfc,
      domicilio: s.domicilio, phone: s.phone, email: s.email, web: s.web, bankData: s.bankData,
      validityDays: s.validityDays ?? 15, ivaRate: s.ivaRate ?? 16, terms: s.terms,
      pdfIntro: s.pdfIntro, signatureName: s.signatureName, signatureTitle: s.signatureTitle,
      responsibleTechnical: s.responsibleTechnical,
    }});
    console.log('settings ok:', s.nombreComercial);
  }

  // 2. Catálogos
  for (const p of read('catalog_products') as any[]) {
    await db.product.create({ data: { id: p.id, name: p.name, category: p.category, variety: p.variety, densityKgM3: p.densityKgM3, notes: p.notes, active: p.active ?? true } });
  }
  for (const p of read('catalog_pests') as any[]) {
    await db.pest.create({ data: { id: p.id, commonName: p.commonName, scientificName: p.scientificName, category: p.category ?? 'GRANO', primary: p.primary ?? false, description: p.description, active: p.active ?? true } });
  }
  for (const f of read('catalog_fumigants') as any[]) {
    await db.fumigantProduct.create({ data: {
      id: f.id, commercialName: f.commercialName, manufacturer: f.manufacturer, activeIngredient: f.activeIngredient,
      formulation: f.formulation, presentation: f.presentation, registration: f.registration, authorizedUses: f.authorizedUses,
      authorizedGrains: f.authorizedGrains, targetPests: f.targetPests, labelDoc: f.labelDoc, safetySheet: f.safetySheet,
      hazardClass: f.hazardClass, restrictions: f.restrictions, expiry: f.expiry, lotCode: f.lotCode,
      docStatus: f.docStatus ?? 'PENDIENTE', category: f.category ?? 'GRANO', notes: f.notes, active: f.active ?? true,
    }});
  }
  for (const t of read('catalog_tariffs') as any[]) {
    await db.tariff.create({ data: { id: t.id, mode: t.mode, scope: t.scope, label: t.label, price: t.price, minService: t.minService ?? 0, active: t.active ?? true, updatedAt: dt(t.updatedAt) ?? new Date() } });
  }
  console.log('catálogos ok');

  // 3. Usuarios (contraseña demo uniforme — política: cada usuario la cambia en Mi perfil)
  for (const u of read('users') as any[]) {
    await db.user.create({ data: {
      id: u.id, name: u.name, email: u.email, role: u.role, active: u.active ?? true,
      phone: u.phone, title: u.title, zone: u.zone, certification: u.certification,
      createdAt: dt(u.createdAt) ?? new Date(), passwordHash: hashPassword('Sanigrain2026!'),
    }});
  }
  console.log('usuarios ok:', (read('users') as any[]).length);

  // 4. Clientes
  for (const c of read('catalog_clients') as any[]) {
    await db.client.create({ data: { id: c.id, name: c.name, razonSocial: c.razonSocial, rfc: c.rfc, phone: c.phone, email: c.email, contact: c.contact, address: c.address, city: c.city, state: c.state, zip: c.zip, createdAt: dt(c.createdAt) ?? new Date() } });
  }
  console.log('clientes ok:', (read('catalog_clients') as any[]).length);

  // 5. Cotizaciones (escalares) + hijos
  const quotes = read('quotes_detail') as any[];
  const QSCAL = ['folio','status','productCategory','quoteUnit','serviceType','frequency','aGranel','encostalado','occupied','personnelPresent','otherProducts','connectedFacilities','hermeticity','ventilation','openings','structuralDamage','hasPlans','safeAccess','riskAssessment','facilityType','facilityCount','capacityTons','occupancyTons','heightM','surfaceM2','dimensions','volumeM3','tons','kg','m3','measurementMethod','measurementConfidence','scenarioApplied','scenarios','subtotal','discount','discountReason','ivaRate','ivaAmount','total','costOperative','costStaff','costMaterials','costLogistics','observations','technicalNotes','ambientNotes','distanceKm'] as const;
  for (const q of quotes) {
    await db.quote.create({ data: {
      id: q.id, ...pick(q, QSCAL), clientId: q.clientId, userId: q.userId,
      validUntil: dt(q.validUntil), createdAt: dt(q.createdAt) ?? new Date(),
      updatedAt: dt(q.updatedAt) ?? new Date(), publicToken: q.publicToken, tokenAt: dt(q.tokenAt),
    } as never });
    for (const l of q.lines ?? []) {
      await db.quoteLine.create({ data: { id: l.id, quoteId: q.id, concept: l.concept, kind: l.kind ?? 'BASE', quantity: l.quantity ?? 1, unit: l.unit, unitPrice: l.unitPrice ?? 0, amount: l.amount ?? 0, order: l.order ?? 0 } });
    }
    for (const l of q.lots ?? []) {
      await db.quoteLot.create({ data: { id: l.id, quoteId: q.id, productId: l.productId, productName: l.productName, variety: l.variety, category: l.category, presentation: l.presentation, lotCode: l.lotCode, storedAt: l.storedAt, tons: l.tons ?? 0, kg: l.kg ?? 0, m3: l.m3 ?? 0, condition: l.condition } });
    }
    for (const p of q.pests ?? []) {
      await db.quotePest.create({ data: { id: p.id, quoteId: q.id, pestId: p.pestId, commonName: p.commonName, scientificName: p.scientificName, idLevel: p.idLevel ?? 'PROBABLE', evidence: p.evidence, distribution: p.distribution, affectedLot: p.affectedLot, detectionDate: p.detectionDate, notes: p.notes } });
    }
    for (const f of q.followUps ?? []) {
      await db.followUp.create({ data: { id: f.id, quoteId: q.id, date: dt(f.date) ?? new Date(), nextCall: f.nextCall, responsible: f.responsible, notes: f.notes, rejectionReason: f.rejectionReason, closeProbability: f.closeProbability, potentialAmount: f.potentialAmount, negotiationState: f.negotiationState } });
    }
    for (const v of q.validations ?? []) {
      await db.quoteValidation.create({ data: { id: v.id, quoteId: q.id, approved: v.approved, userId: v.userId, notes: v.notes, createdAt: dt(v.createdAt) ?? new Date() } });
    }
    if (q.assessment) {
      const a = q.assessment;
      await db.technicalAssessment.create({ data: { id: a.id, quoteId: q.id, status: a.status ?? 'PENDIENTE_INSPECCION', checklist: a.checklist ?? '{}', missing: a.missing ?? '[]', riskNotes: a.riskNotes, ambientNotes: a.ambientNotes, validatedById: a.validatedById, validatedAt: dt(a.validatedAt), updatedAt: dt(a.updatedAt) ?? new Date() } });
    }
  }
  console.log('cotizaciones ok:', quotes.length, '+ líneas/lotes/plagas/seguimientos/validaciones/evaluaciones');

  // 6. Expediente digital: eventos (el publicToken ya viene en la cotización)
  let evs = 0;
  for (const e of read('expedientes') as any[]) {
    for (const ev of e.events ?? []) {
      await db.expedienteEvent.create({ data: { id: ev.id, quoteId: e.quoteId, type: ev.type ?? 'STATUS', title: ev.title, detail: ev.detail, by: ev.by, createdAt: dt(ev.createdAt) ?? new Date() } });
      evs++;
    }
  }
  console.log('eventos expediente ok:', evs);

  // 7. Programas anuales + ciclos (clientId/userId derivados de la cotización origen)
  for (const g of read('programs_detail') as any[]) {
    const p = g.program;
    const originId = p.origin.id;
    const originQ = quotes.find((q: any) => q.id === originId);
    if (!originQ) { console.warn(`  !! cotización origen ${originId} de ${p.code} no encontrada; omito programa`); continue; }
    await db.annualProgram.create({ data: {
      id: p.id, code: p.code,
      quote: { connect: { id: originId } },
      client: { connect: { id: originQ.clientId } },
      user: { connect: { id: originQ.userId } },
      status: p.status ?? 'ACTIVO', startDate: dt(p.startDate) ?? new Date(), endDate: dt(p.endDate) ?? new Date(),
      cycleDays: p.cycleDays, cycleRule: p.cycleRule, totalCycles: p.totalCycles,
      lockedSubtotal: p.lockedSubtotal ?? 0, lockedTotal: p.lockedTotal ?? 0,
      productLabel: p.productLabel, pestLabel: p.pestLabel, facilityLabel: p.facilityLabel,
      tons: p.tons ?? 0, volumeM3: p.volumeM3 ?? 0, createdAt: dt(p.startDate) ?? new Date(), updatedAt: new Date(),
    }});
    for (const c of p.cycles ?? []) {
      await db.programCycle.create({ data: { id: c.id, programId: p.id, seq: c.seq, dueDate: dt(c.dueDate) ?? new Date(), status: c.status ?? 'PENDIENTE', draftQuoteId: c.draft?.id ?? null, appliedAt: dt(c.appliedAt), notes: c.notes, createdAt: dt(c.dueDate) ?? new Date(), updatedAt: new Date() } });
    }
  }
  console.log('programas ok:', (read('programs_detail') as any[]).length);

  // 8. Normativa
  for (const r of read('regulatory') as any[]) {
    await db.regulatoryDoc.create({ data: {
      id: r.id, code: r.code, name: r.name, institution: r.institution, publishedAt: r.publishedAt,
      lastReview: r.lastReview, status: r.status ?? 'PENDIENTE_REVISION', scope: r.scope,
      obligations: r.obligations, relevantSections: r.relevantSections, sourceUrl: r.sourceUrl,
      notes: r.notes, category: r.category ?? 'GENERAL', order: r.order ?? 0,
    }});
  }
  console.log('normativa ok:', (read('regulatory') as any[]).length);

  // 9. Bitácora de seguridad (historial)
  for (const b of read('bitacora') as any[]) {
    await db.debugLog.create({ data: { id: b.id, module: b.module, type: b.type, severity: b.severity ?? 'INFO', description: b.description, result: b.result, context: b.context, createdAt: dt(b.createdAt) ?? new Date() } });
  }
  console.log('bitácora ok:', (read('bitacora') as any[]).length);

  // 10. Verificación de conteos
  const counts = {
    users: await db.user.count(), clients: await db.client.count(), quotes: await db.quote.count(),
    lines: await db.quoteLine.count(), lots: await db.quoteLot.count(), pests: await db.quotePest.count(),
    followUps: await db.followUp.count(), validations: await db.quoteValidation.count(),
    assessments: await db.technicalAssessment.count(), expedienteEvents: await db.expedienteEvent.count(),
    programs: await db.annualProgram.count(), cycles: await db.programCycle.count(),
    products: await db.product.count(), pestsCat: await db.pest.count(), fumigants: await db.fumigantProduct.count(),
    tariffs: await db.tariff.count(), regulatory: await db.regulatoryDoc.count(), logs: await db.debugLog.count(),
  };
  console.log('== CONTENIDO RESTAURADO ==');
  console.log(JSON.stringify(counts, null, 1));
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
