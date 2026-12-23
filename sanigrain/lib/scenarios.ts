// SANIGRAIN MX — Escenarios comparativos de cotización (idea #3)
// A) Solo aplicación · B) Aplicación + monitoreo trimestral · C) Programa integral anual (monitoreo 12 meses + sellado hermético).
// El margen es SIMULADO con supuestos estándar documentados; el margen real se calcula con los costos capturados por ADMIN/SUPERVISOR.
import { computePricing, type PricingInput, type PricingResult } from '@/lib/pricing';
import { MONEY } from '@/lib/constants';

export type ScenarioKey = 'A' | 'B' | 'C';

// Supuestos estándar de costo para el margen simulado (editables por dirección; no son tarifas)
export const BASE_COST_RATE = 0.6; // costo de la aplicación base cuando no hay costos capturados
export const MONITORING_COST_RATE = 0.45; // costo del programa de monitoreo
export const SEALING_COST_RATE = 0.55; // costo del sellado hermético

export interface ScenarioResult {
  key: ScenarioKey;
  label: string;
  tagline: string;
  includes: string[];
  pricing: PricingResult;
  perTon: number; // costo por tonelada (o por estructura si no hay tonelaje)
  margin: number | null; // margen simulado %
  profit: number; // utilidad simulada MXN
  missing: string[];
}

export interface ScenarioSnapshotItem {
  key: ScenarioKey;
  label: string;
  tagline: string;
  includes: string[];
  subtotal: number;
  iva: number;
  total: number;
  perTon: number;
  margin: number | null;
  applied: boolean;
}

export interface ScenarioSnapshot {
  applied: ScenarioKey | '';
  generatedAt: string;
  ivaRate: number;
  unitBasis: string;
  scenarios: ScenarioSnapshotItem[];
}

const SCENARIO_META: Record<ScenarioKey, { label: string; tagline: string }> = {
  A: { label: 'Solo aplicación', tagline: 'Tratamiento puntual del producto e instalación, sin programa posterior.' },
  B: { label: 'Aplicación + monitoreo trimestral', tagline: 'Aplicación más 4 visitas de monitoreo al año (trimestrales).' },
  C: { label: 'Programa integral anual', tagline: 'Aplicación, monitoreo mensual por 12 meses y sellado hermético del recinto.' },
};

function includesOf(pricing: PricingResult): string[] {
  return pricing.lines.map((l) => `${l.concept} — ${MONEY(l.amount)}`);
}

function monitoringAmount(key: ScenarioKey, pricing: PricingResult): number {
  const line = pricing.lines.find((l) => l.concept.includes('onitoreo'));
  if (!line) return 0;
  return line.amount;
}

function sealingAmount(pricing: PricingResult): number {
  const line = pricing.lines.find((l) => l.concept.includes('ellado'));
  return line?.amount ?? 0;
}

/** Calcula los 3 escenarios sobre la misma base capturada. capturedCost = costos reales capturados (si existen). */
export function computeScenarios(input: PricingInput, capturedCost = 0): ScenarioResult[] {
  const keys: ScenarioKey[] = ['A', 'B', 'C'];
  const baseRev = (() => {
    const p = computePricing({ ...input, scenario: 'A' });
    return p.subtotal - monitoringAmount('A', p) - sealingAmount(p);
  })();

  return keys.map((key) => {
    const pricing = computePricing({ ...input, scenario: key });
    const mon = monitoringAmount(key, pricing);
    const seal = sealingAmount(pricing);
    const baseCost = capturedCost > 0 ? capturedCost : baseRev * BASE_COST_RATE;
    const cost = baseCost + MONITORING_COST_RATE * mon + SEALING_COST_RATE * seal;
    const profit = pricing.total - cost;
    const margin = pricing.total > 0 ? (profit / pricing.total) * 100 : 0;
    const perBasis = input.tons > 0 ? input.tons : Math.max(input.facilityCount, 1);
    return {
      key,
      ...SCENARIO_META[key],
      includes: includesOf(pricing),
      pricing,
      perTon: perBasis > 0 ? Math.round((pricing.total / perBasis) * 100) / 100 : 0,
      margin: pricing.total > 0 ? Math.round(margin * 10) / 10 : null,
      profit: Math.round(profit * 100) / 100,
      missing: pricing.missingTariff ? [pricing.missingTariff] : [],
    };
  });
}

export function buildScenariosSnapshot(results: ScenarioResult[], applied: ScenarioKey | '', ivaRate: number, unitBasis: string): ScenarioSnapshot {
  return {
    applied,
    generatedAt: new Date().toISOString(),
    ivaRate,
    unitBasis,
    scenarios: results.map((r) => ({
      key: r.key,
      label: r.label,
      tagline: r.tagline,
      includes: r.includes,
      subtotal: r.pricing.subtotal,
      iva: r.pricing.ivaAmount,
      total: r.pricing.total,
      perTon: r.perTon,
      margin: r.margin,
      applied: r.key === applied,
    })),
  };
}

export function parseScenariosSnapshot(json: string | null | undefined): ScenarioSnapshot | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as ScenarioSnapshot;
    if (!parsed || !Array.isArray(parsed.scenarios) || parsed.scenarios.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  A: 'A · Solo aplicación',
  B: 'B · Aplicación + monitoreo trimestral',
  C: 'C · Programa integral anual',
};
