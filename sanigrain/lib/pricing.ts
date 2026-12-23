// Motor de precios — único punto de cálculo económico (compartido cliente/servidor)

export interface TariffLike {
  mode: string;
  scope: string | null;
  price: number;
  minService: number;
  label?: string;
}

export interface PricingLine {
  concept: string;
  kind: 'BASE' | 'EVALUACION' | 'ADICIONAL' | 'TRANSPORTE';
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  order: number;
}

export interface PricingInput {
  productCategory: string;
  productName?: string;
  quoteUnit: string;
  tons: number;
  m3: number;
  facilityType?: string | null;
  facilityCount: number;
  lotsCount: number;
  frequency?: string | null;
  includeInspection: boolean;
  distanceKm?: number | null;
  tariffs: TariffLike[];
  discount: number;
  ivaRate: number;
  scenario?: string | null; // A | B | C — escenarios comparativos (idea #3); con escenario activo, el programa adicional lo define el escenario y no la frecuencia
}

export interface PricingResult {
  lines: PricingLine[];
  subtotal: number;
  discount: number;
  ivaAmount: number;
  total: number;
  minApplied: boolean;
  missingTariff: string | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function resolveTariff(tariffs: TariffLike[], mode: string, scopeKey?: string | null): TariffLike | null {
  const pool = tariffs.filter((t) => t.mode === mode);
  if (scopeKey) {
    const scoped = pool.find((t) => t.scope === scopeKey);
    if (scoped) return scoped;
  }
  return pool.find((t) => !t.scope) ?? null;
}

export function computePricing(input: PricingInput): PricingResult {
  const lines: PricingLine[] = [];
  let missingTariff: string | null = null;
  let minApplied = false;
  let order = 0;

  const unitLabel: Record<string, string> = {
    TONELADA: 'tonelada', KG: 'kilogramo', M3: 'm3', SILO: 'silo', BODEGA: 'bodega', LOTE: 'lote',
  };

  // Línea base según unidad de cotización
  let baseQty = 0;
  let basePrice = 0;
  let baseMin = 0;
  let baseMode = input.quoteUnit;

  if (input.quoteUnit === 'TONELADA') {
    baseQty = input.tons;
    const scopeKey = ['GRANO', 'SEMILLA', 'OLEAGINOSA'].includes(input.productCategory) ? 'GRANO' : input.productCategory;
    const t = resolveTariff(input.tariffs, 'TONELADA', scopeKey);
    basePrice = t?.price ?? 0;
    baseMin = t?.minService ?? 0;
    if (!t) missingTariff = 'TONELADA';
  } else if (input.quoteUnit === 'KG') {
    baseQty = input.tons * 1000;
    const t = resolveTariff(input.tariffs, 'TONELADA', input.productCategory);
    basePrice = (t?.price ?? 0) / 1000; // precio por kg derivado de la tarifa por tonelada
    baseMin = t?.minService ?? 0;
    if (!t) missingTariff = 'TONELADA';
  } else if (input.quoteUnit === 'M3') {
    baseQty = input.m3;
    const scopeKey = input.productCategory === 'MADERA' ? 'MADERA' : null;
    const t = resolveTariff(input.tariffs, 'M3', scopeKey);
    basePrice = t?.price ?? 0;
    baseMin = t?.minService ?? 0;
    if (!t) missingTariff = 'M3';
  } else if (input.quoteUnit === 'SILO') {
    baseQty = input.facilityCount;
    const t = resolveTariff(input.tariffs, 'SILO', input.facilityType);
    basePrice = t?.price ?? 0;
    if (!t) missingTariff = 'SILO';
  } else if (input.quoteUnit === 'BODEGA') {
    baseQty = input.facilityCount;
    const t = resolveTariff(input.tariffs, 'BODEGA', input.facilityType);
    basePrice = t?.price ?? 0;
    if (!t) missingTariff = 'BODEGA';
  } else if (input.quoteUnit === 'LOTE') {
    baseQty = Math.max(input.lotsCount, 1);
    const t = resolveTariff(input.tariffs, 'LOTE', null);
    basePrice = t?.price ?? 0;
    if (!t) missingTariff = 'LOTE';
  }

  let baseAmount = r2(baseQty * basePrice);
  if (baseMin > 0 && baseAmount < baseMin && baseQty > 0) {
    baseAmount = baseMin;
    minApplied = true;
  }
  const conceptName = input.productName || 'Producto almacenado';
  lines.push({
    concept: `Fumigación / tratamiento — ${conceptName} (${input.quoteUnit === 'KG' ? 'por kilogramo' : 'por ' + (unitLabel[input.quoteUnit] || 'unidad').toLowerCase()})`,
    kind: 'BASE',
    quantity: baseQty,
    unit: unitLabel[input.quoteUnit] || 'unidad',
    unitPrice: basePrice,
    amount: baseAmount,
    order: order++,
  });

  // Evaluación técnica previa
  if (input.includeInspection) {
    const t = resolveTariff(input.tariffs, 'INSPECCION', null);
    if (t) {
      lines.push({
        concept: 'Evaluación técnica / inspección previa',
        kind: 'EVALUACION',
        quantity: 1,
        unit: 'servicio',
        unitPrice: t.price,
        amount: t.price,
        order: order++,
      });
    }
  }

  // Desplazamiento
  if (input.distanceKm && input.distanceKm > 0) {
    const t = resolveTariff(input.tariffs, 'KM', null);
    if (t) {
      const qty = Math.round(input.distanceKm * 2);
      lines.push({
        concept: `Desplazamiento — ${input.distanceKm} km (ida y vuelta)`,
        kind: 'TRANSPORTE',
        quantity: qty,
        unit: 'km',
        unitPrice: t.price,
        amount: r2(qty * t.price),
        order: order++,
      });
    }
  }

  // Programas periódicos / monitoreo — cuando hay escenario comparativo activo (B/C),
  // las líneas del programa las define el escenario para no duplicar el monitoreo.
  const scenarioControlled = input.scenario === 'B' || input.scenario === 'C';
  const periodic = !scenarioControlled && ['Programa periódico', 'Monitoreo mensual', 'Programa integral de conservación'].includes(input.frequency ?? '');
  if (periodic) {
    const t = resolveTariff(input.tariffs, 'MONITOREO', null);
    if (t) {
      lines.push({
        concept: 'Programa de monitoreo (12 meses)',
        kind: 'ADICIONAL',
        quantity: 12,
        unit: 'mes',
        unitPrice: t.price,
        amount: r2(12 * t.price),
        order: order++,
      });
    }
  } else if (!scenarioControlled && input.frequency === 'Inspección programada') {
    const t = resolveTariff(input.tariffs, 'VISITA', null);
    if (t) {
      lines.push({
        concept: 'Inspecciones programadas (4 visitas anuales)',
        kind: 'ADICIONAL',
        quantity: 4,
        unit: 'visita',
        unitPrice: t.price,
        amount: r2(4 * t.price),
        order: order++,
      });
    }
  }

  // Escenarios comparativos (idea #3)
  if (input.scenario === 'B') {
    const t = resolveTariff(input.tariffs, 'MONITOREO', null);
    if (t) {
      lines.push({
        concept: 'Monitoreo trimestral (4 visitas anuales)',
        kind: 'ADICIONAL',
        quantity: 4,
        unit: 'trimestre',
        unitPrice: t.price,
        amount: r2(4 * t.price),
        order: order++,
      });
    }
  }
  if (input.scenario === 'C') {
    const tm = resolveTariff(input.tariffs, 'MONITOREO', null);
    if (tm) {
      lines.push({
        concept: 'Programa integral de monitoreo (12 meses)',
        kind: 'ADICIONAL',
        quantity: 12,
        unit: 'mes',
        unitPrice: tm.price,
        amount: r2(12 * tm.price),
        order: order++,
      });
    }
    const ts = resolveTariff(input.tariffs, 'SELLADO', null);
    const qtySellado = Math.max(input.facilityCount, 1);
    if (ts) {
      lines.push({
        concept: 'Sellado hermético del recinto',
        kind: 'ADICIONAL',
        quantity: qtySellado,
        unit: 'estructura',
        unitPrice: ts.price,
        amount: r2(qtySellado * ts.price),
        order: order++,
      });
    } else if (!missingTariff) {
      missingTariff = 'SELLADO';
    }
  }

  const subtotal = r2(lines.reduce((s, l) => s + l.amount, 0));
  const discount = Math.min(Math.max(input.discount, 0), subtotal);
  const ivaAmount = r2((subtotal - discount) * (input.ivaRate / 100));
  const total = r2(subtotal - discount + ivaAmount);

  return { lines, subtotal, discount, ivaAmount, total, minApplied, missingTariff };
}

// Rentabilidad — solo para ADMIN/SUPERVISOR
export function profitability(q: { total: number; costOperative: number; costStaff: number; costMaterials: number; costLogistics: number }) {
  const cost = q.costOperative + q.costStaff + q.costMaterials + q.costLogistics;
  const profit = q.total - cost;
  const margin = q.total > 0 ? (profit / q.total) * 100 : 0;
  return { cost, profit, margin: Math.round(margin * 10) / 10 };
}
