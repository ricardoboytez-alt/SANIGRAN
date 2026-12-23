'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Input, Select, Textarea, Field, Toggle, Badge, Icon, Modal, PageHeader } from '@/components/ui';
import {
  CATEGORY_LABELS, FACILITY_TYPES, HERMETICITY_OPTIONS, MONEY, NUM, PEST_LEVELS,
  QUOTE_UNITS, SERVICE_TYPES, FREQUENCIES, STATUS_META, UNIT_LABELS, fmtDateTime,
} from '@/lib/constants';
import { computePricing, type TariffLike } from '@/lib/pricing';
import { computeScenarios, buildScenariosSnapshot, parseScenariosSnapshot, type ScenarioKey, type ScenarioResult } from '@/lib/scenarios';
import { evaluateAssessment, CHECKLIST_LABELS, SAFETY_REMINDER, type ChecklistFlags } from '@/lib/safety';
import { MeasureAssistant } from '@/components/MeasureAssistant';
import { MEASURE_SHAPES, type MeasureData } from '@/lib/measurement';
import { enqueueCreate, enqueuePatch, readQueue, CREATED_EVENT, type CreatedMapping } from '@/lib/offline';

// ---------- Tipos ----------
interface ClientLite { id: string; name: string; razonSocial?: string | null; rfc?: string | null; phone?: string | null; email?: string | null; contact?: string | null; address?: string | null; city?: string | null; state?: string | null; zip?: string | null; }
interface ProductLite { id: string; name: string; category: string; densityKgM3: number | null; notes?: string | null; }
interface PestLite { id: string; commonName: string; scientificName: string | null; category: string; primary: boolean; description?: string | null; }
interface Lot { productName: string; productId?: string; variety?: string; category: string; presentation?: string; lotCode?: string; storedAt?: string; tons: number; kg: number; m3: number; condition?: string; }
interface PestEntry { pestId?: string; commonName: string; scientificName?: string; idLevel: string; evidence?: string; distribution?: string; affectedLot?: string; detectionDate?: string; notes?: string; }

interface Draft {
  id?: string; folio?: string; status?: string;
  clientId: string;
  productCategory: string; quoteUnit: string; serviceType: string; frequency: string;
  aGranel: boolean | null; encostalado: boolean | null; occupied: boolean | null; personnelPresent: boolean | null;
  otherProducts: boolean | null; connectedFacilities: boolean | null; hermeticity: string | null;
  ventilation: boolean | null; openings: boolean | null; structuralDamage: boolean | null; hasPlans: boolean | null;
  safeAccess: boolean | null; riskAssessment: boolean | null;
  facilityType: string | null; facilityCount: number; capacityTons: number; occupancyTons: number;
  heightM: number; surfaceM2: number;
  shape: 'NINGUNA' | 'CILINDRO' | 'RECTANGULO' | 'MONTICULO'; radius: number; h: number; largo: number; ancho: number; alto: number;
  volumeM3: number;
  tons: number; kg: number; m3: number;
  measureData: MeasureData | null; measurementMethod: string; measurementConfidence: number | null;
  scenarioApplied: string; scenariosJson: string;
  distanceKm: number; includeInspection: boolean; discount: number; discountReason: string; ivaRate: number;
  observations: string; technicalNotes: string; ambientNotes: string;
  costOperative: number; costStaff: number; costMaterials: number; costLogistics: number;
  lots: Lot[]; pests: PestEntry[];
}

const EMPTY: Draft = {
  clientId: '', productCategory: 'GRANO', quoteUnit: 'TONELADA', serviceType: 'Fumigación de grano almacenado', frequency: 'Servicio único',
  aGranel: null, encostalado: null, occupied: null, personnelPresent: null, otherProducts: null, connectedFacilities: null,
  hermeticity: null, ventilation: null, openings: null, structuralDamage: null, hasPlans: null, safeAccess: null, riskAssessment: null,
  facilityType: null, facilityCount: 1, capacityTons: 0, occupancyTons: 0, heightM: 0, surfaceM2: 0,
  shape: 'NINGUNA', radius: 0, h: 0, largo: 0, ancho: 0, alto: 0, volumeM3: 0,
  tons: 0, kg: 0, m3: 0, measureData: null, measurementMethod: 'MANUAL', measurementConfidence: null,
  scenarioApplied: '', scenariosJson: '',
  distanceKm: 0, includeInspection: false, discount: 0, discountReason: '', ivaRate: 16,
  observations: '', technicalNotes: '', ambientNotes: '',
  costOperative: 0, costStaff: 0, costMaterials: 0, costLogistics: 0,
  lots: [], pests: [],
};

const STEPS = [
  { n: 1, title: 'Cliente', icon: 'users' },
  { n: 2, title: 'Producto', icon: 'grain' },
  { n: 3, title: 'Cantidad y dimensiones', icon: 'scale' },
  { n: 4, title: 'Instalación', icon: 'building' },
  { n: 5, title: 'Plagas', icon: 'bug' },
  { n: 6, title: 'Condiciones', icon: 'shield' },
  { n: 7, title: 'Servicio y frecuencia', icon: 'clipboard' },
  { n: 8, title: 'Resumen', icon: 'chart' },
];

// Snapshot comparativo de escenarios para el PDF (se recalcula en cada guardado)
// Las tarifas viven en el estado del wizard; se comparten por módulo para el snapshot de autoguardado.
const catalogRef2: { current: CatalogData | null } = { current: null };
function scenariosSnapshotJson(d: Draft): string | null {
  const cat = catalogRef2.current;
  if (!cat || !d.clientId) return null;
  const input = {
    productCategory: d.productCategory,
    productName: d.lots[0]?.productName || 'Producto almacenado',
    quoteUnit: d.quoteUnit,
    tons: d.tons, m3: d.m3,
    facilityType: d.facilityType, facilityCount: d.facilityCount,
    lotsCount: d.lots.length,
    frequency: d.frequency,
    includeInspection: d.includeInspection,
    distanceKm: d.distanceKm,
    tariffs: cat.tariffs,
    discount: d.discount, ivaRate: d.ivaRate,
  };
  const cost = d.costOperative + d.costStaff + d.costMaterials + d.costLogistics;
  const results = computeScenarios(input, cost);
  const snapshot = buildScenariosSnapshot(results, (['A', 'B', 'C'].includes(d.scenarioApplied) ? d.scenarioApplied : '') as ScenarioKey | '', d.ivaRate, d.tons > 0 ? 'por tonelada' : 'por estructura');
  return JSON.stringify(snapshot);
}

interface CatalogData {
  products: ProductLite[]; pests: PestLite[]; tariffs: TariffLike[]; clients: ClientLite[];
  settings: { ivaRate: number; validityDays: number; nombreComercial: string } | null;
}

export function QuoteWizard({ quoteId, canEditCosts }: { quoteId?: string; canEditCosts: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [step, setStep] = useState(1);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'queued' | 'error'>('idle');
  const [lastSaved, setLastSaved] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [measureOpen, setMeasureOpen] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const catalogRef = useRef<CatalogData | null>(null);
  const dirtyRef = useRef(false);
  const idRef = useRef<string | undefined>(quoteId);
  // Referencia local para creaciones capturadas sin señal (se concreta al reconectar)
  const localRefRef = useRef<string | undefined>(undefined);

  // ---------- Carga inicial ----------
  useEffect(() => {
    fetch('/api/catalog').then((r) => r.json()).then((d) => {
      catalogRef.current = d;
      catalogRef2.current = d;
      setCatalog(d);
      if (d.settings) setDraft((p) => ({ ...p, ivaRate: d.settings.ivaRate }));
    });
    if (quoteId) {
      fetch(`/api/quotes/${quoteId}`).then((r) => r.json()).then((d) => {
        const q = d.quote;
        if (!q) { setError('Cotización no encontrada'); setLoading(false); return; }
        let dims: Record<string, unknown> = {};
        try { dims = JSON.parse(q.dimensions || '{}'); } catch { /* vacío */ }
        setDraft({
          id: q.id, folio: q.folio, status: q.status,
          clientId: q.clientId, productCategory: q.productCategory, quoteUnit: q.quoteUnit,
          serviceType: q.serviceType || '', frequency: q.frequency || 'Servicio único',
          aGranel: q.aGranel, encostalado: q.encostalado, occupied: q.occupied, personnelPresent: q.personnelPresent,
          otherProducts: q.otherProducts, connectedFacilities: q.connectedFacilities, hermeticity: q.hermeticity,
          ventilation: q.ventilation, openings: q.openings, structuralDamage: q.structuralDamage, hasPlans: q.hasPlans,
          safeAccess: q.safeAccess, riskAssessment: q.riskAssessment,
          facilityType: q.facilityType, facilityCount: q.facilityCount ?? 1, capacityTons: q.capacityTons ?? 0,
          occupancyTons: q.occupancyTons ?? 0, heightM: q.heightM ?? 0, surfaceM2: q.surfaceM2 ?? 0,
          shape: (dims.shape as Draft['shape']) || 'NINGUNA', radius: Number(dims.radius) || 0, h: Number(dims.h) || 0,
          largo: Number(dims.largo) || 0, ancho: Number(dims.ancho) || 0, alto: Number(dims.alto) || 0,
          volumeM3: q.volumeM3 ?? 0,
          tons: q.tons ?? 0, kg: q.kg ?? 0, m3: q.m3 ?? 0,
          measureData: (dims.measure as MeasureData | undefined) ?? null,
          measurementMethod: q.measurementMethod === 'ASISTIDA' ? 'ASISTIDA' : 'MANUAL',
          measurementConfidence: q.measurementConfidence ?? null,
          scenarioApplied: q.scenarioApplied || '',
          scenariosJson: q.scenarios || '',
          distanceKm: q.distanceKm ?? 0, includeInspection: dims.includeInspection === true,
          discount: q.discount ?? 0, discountReason: q.discountReason || '', ivaRate: q.ivaRate ?? 16,
          observations: q.observations || '', technicalNotes: q.technicalNotes || '', ambientNotes: String(q.ambientNotes || dims.ambientNotes || ''),
          costOperative: q.costOperative ?? 0, costStaff: q.costStaff ?? 0, costMaterials: q.costMaterials ?? 0, costLogistics: q.costLogistics ?? 0,
          lots: (q.lots || []).map((l: Record<string, unknown>) => ({
            productName: String(l.productName || ''), productId: String(l.productId || ''), variety: String(l.variety || ''),
            category: String(l.category || 'GRANO'), presentation: String(l.presentation || ''), lotCode: String(l.lotCode || ''),
            storedAt: String(l.storedAt || ''), tons: Number(l.tons) || 0, kg: Number(l.kg) || 0, m3: Number(l.m3) || 0, condition: String(l.condition || ''),
          })),
          pests: (q.pests || []).map((p: Record<string, unknown>) => ({
            pestId: String(p.pestId || ''), commonName: String(p.commonName || ''), scientificName: String(p.scientificName || ''),
            idLevel: String(p.idLevel || 'PROBABLE'), evidence: String(p.evidence || ''), distribution: String(p.distribution || ''),
            affectedLot: String(p.affectedLot || ''), detectionDate: String(p.detectionDate || ''), notes: String(p.notes || ''),
          })),
        });
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, [quoteId]);

  // ---------- Guardado (autosave con debounce + modo de campo sin conexión) ----------
  const save = useCallback(async (opts?: { status?: string }) => {
    const d = draftRef.current;
    if (!d.clientId) { setSaveState('idle'); return; } // no guardar sin cliente
    setSaveState('saving');
    const payload = {
      ...d,
      dimensions: { shape: d.shape, radius: d.radius, h: d.h, largo: d.largo, ancho: d.ancho, alto: d.alto, includeInspection: d.includeInspection, ambientNotes: d.ambientNotes, measure: d.measureData },
      measurementMethod: d.measurementMethod,
      measurementConfidence: d.measurementConfidence,
      scenarioApplied: d.scenarioApplied || null,
      scenarios: scenariosSnapshotJson(d),
      status: opts?.status ?? d.status ?? 'BORRADOR',
    };
    const label = d.folio ? `Cotización ${d.folio}` : 'Nueva cotización';
    // Modo de campo: el guardado se queda en el dispositivo y se envía al reconectar
    const queueLocally = () => {
      const id = idRef.current;
      if (id) {
        enqueuePatch(id, payload, label); // consolida: gana el último payload
      } else {
        if (!localRefRef.current) localRefRef.current = `local-${Date.now()}`;
        enqueueCreate(localRefRef.current, payload, label);
      }
      setSaveState('queued');
      dirtyRef.current = false;
      if (opts?.status) setDraft((p) => ({ ...p, status: opts.status }));
    };
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (offline) { queueLocally(); return; }
    try {
      let id = idRef.current;
      if (!id) {
        // Si hay una creación de campo pendiente por sincronizar, se consolida en ella
        // para no duplicar la cotización al reconectar.
        if (localRefRef.current && readQueue().some((a) => a.kind === 'create' && a.ref === localRefRef.current)) {
          queueLocally();
          return;
        }
        const res = await fetch('/api/quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        id = data.quote.id as string;
        idRef.current = id;
        window.history.replaceState(null, '', `/cotizador/${id}`);
        setDraft((p) => ({ ...p, id, folio: data.quote.folio, status: 'BORRADOR' }));
      }
      const res = await fetch(`/api/quotes/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSaveState('saved');
      setLastSaved(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }));
      dirtyRef.current = false;
      if (opts?.status) setDraft((p) => ({ ...p, status: opts.status }));
    } catch (e) {
      // Señal intermitente (falló la red estando "en línea"): también va a la cola
      if (e instanceof TypeError) { queueLocally(); return; }
      setSaveState('error');
      setError(e instanceof Error ? e.message : 'Error al guardar');
    }
  }, []);

  // ---------- Adopción del id real tras sincronizar una creación de campo ----------
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = ((e as CustomEvent).detail || []) as CreatedMapping[];
      const local = localRefRef.current;
      if (!local) return;
      const hit = detail.find((x) => x.localRef === local);
      if (hit && !idRef.current) {
        idRef.current = hit.realId;
        setDraft((p) => ({ ...p, id: hit.realId, folio: hit.folio ?? p.folio, status: p.status || 'BORRADOR' }));
        window.history.replaceState(null, '', `/cotizador/${hit.realId}`);
      }
    };
    window.addEventListener(CREATED_EVENT, handler);
    return () => window.removeEventListener(CREATED_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => save(), 1200);
    return () => clearTimeout(t);
  }, [draft, dirty, save]);

  const update = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDirty(true);
    dirtyRef.current = true;
    setDraft((p) => ({ ...p, [key]: value }));
  }, []);

  // ---------- Medición asistida ----------
  function applyMeasure(r: MeasureData) {
    update('measureData', r);
    update('measurementMethod', 'ASISTIDA');
    update('measurementConfidence', r.confidence);
    update('shape', r.shape);
    const d = r.dims;
    if (r.shape === 'RECTANGULO') {
      update('largo', d.largo?.value ?? 0); update('ancho', d.ancho?.value ?? 0); update('alto', d.alto?.value ?? 0);
    } else if (r.shape === 'CILINDRO') {
      update('radius', Math.round(((d.diametro?.value ?? 0) / 2) * 100) / 100); update('h', d.altura?.value ?? 0);
    } else {
      update('largo', d.largo?.value ?? 0); update('ancho', d.base?.value ?? 0); update('alto', d.alturaPico?.value ?? 0);
    }
    update('volumeM3', r.volumeM3);
    update('m3', r.volumeM3);
  }

  // ---------- Cálculos derivados ----------
  const selectedProduct = catalog?.products.find((p) => p.name === draft.lots[0]?.productName) ?? null;
  const density = selectedProduct?.densityKgM3 ?? 0;

  const pricing = useMemo(() => {
    if (!catalog) return null;
    return computePricing({
      productCategory: draft.productCategory,
      productName: draft.lots[0]?.productName || 'Producto almacenado',
      quoteUnit: draft.quoteUnit,
      tons: draft.tons, m3: draft.m3,
      facilityType: draft.facilityType, facilityCount: draft.facilityCount,
      lotsCount: draft.lots.length,
      frequency: draft.frequency,
      includeInspection: draft.includeInspection,
      distanceKm: draft.distanceKm,
      tariffs: catalog.tariffs,
      discount: draft.discount, ivaRate: draft.ivaRate,
      scenario: draft.scenarioApplied || null,
    });
  }, [catalog, draft]);

  // Escenarios comparativos (idea #3): mismos datos base, tres programas distintos
  const scenarios = useMemo(() => {
    if (!catalog) return [];
    const input = {
      productCategory: draft.productCategory,
      productName: draft.lots[0]?.productName || 'Producto almacenado',
      quoteUnit: draft.quoteUnit,
      tons: draft.tons, m3: draft.m3,
      facilityType: draft.facilityType, facilityCount: draft.facilityCount,
      lotsCount: draft.lots.length,
      frequency: draft.frequency,
      includeInspection: draft.includeInspection,
      distanceKm: draft.distanceKm,
      tariffs: catalog.tariffs,
      discount: draft.discount, ivaRate: draft.ivaRate,
    };
    const cost = draft.costOperative + draft.costStaff + draft.costMaterials + draft.costLogistics;
    return computeScenarios(input, cost);
  }, [catalog, draft]);

  const evaluation = useMemo(() => evaluateAssessment({
    tons: draft.tons, m3: draft.m3, facilityCount: draft.facilityCount, facilityType: draft.facilityType,
    volumeM3: draft.volumeM3, surfaceM2: draft.surfaceM2, hermeticity: draft.hermeticity,
    structuralDamage: draft.structuralDamage, safeAccess: draft.safeAccess,
    personnelPresent: draft.personnelPresent, riskAssessment: draft.riskAssessment,
    ambientNotes: draft.ambientNotes, lotsCount: draft.lots.length, pestsCount: draft.pests.length,
  }), [draft]);

  const marginInfo = useMemo(() => {
    if (!pricing) return null;
    const cost = draft.costOperative + draft.costStaff + draft.costMaterials + draft.costLogistics;
    const profit = pricing.total - cost;
    return { cost, profit, margin: pricing.total > 0 ? (profit / pricing.total) * 100 : 0 };
  }, [pricing, draft]);

  // ---------- Acciones de estado ----------
  async function saveWithStatus(status: string) {
    setSaveState('saving');
    await save({ status });
    if (status === 'PENDIENTE_VALIDACION') {
      // ir al módulo de evaluación técnica
      if (idRef.current) router.push(`/evaluaciones/${idRef.current}`);
    }
  }

  if (loading) return <div className="py-20 text-center text-slate-400 text-sm sg-pulse">Cargando cotización…</div>;

  return (
    <div className="sg-fade-up">
      <PageHeader
        title={draft.folio ? `Cotización ${draft.folio}` : 'Nueva cotización'}
        subtitle="Cotizador ultra rápido — captura guiada en 8 pasos"
        actions={
          <div className="flex items-center gap-2">
            {draft.status && <Badge className={STATUS_META[draft.status]?.cls ?? 'bg-slate-200'}>{STATUS_META[draft.status]?.label ?? draft.status}</Badge>}
            <span className={`text-xs font-medium ${saveState === 'error' ? 'text-red-600' : saveState === 'queued' ? 'text-cobalt-600' : 'text-slate-400'}`}>
              {saveState === 'saving' && 'Guardando…'}
              {saveState === 'saved' && `Guardado ${lastSaved}`}
              {saveState === 'queued' && 'Guardado sin conexión — se sincroniza al reconectar'}
              {saveState === 'error' && 'Error al guardar'}
              {saveState === 'idle' && !draft.id && 'Sin guardar aún'}
            </span>
            <Button variant="outline" size="sm" onClick={() => router.push('/historial')}><Icon name="history" className="w-4 h-4" />Historial</Button>
          </div>
        }
      />

      {error && <p className="mb-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {/* Barra de pasos — scroll horizontal con degradado en móvil */}
      <div className="relative mb-4">
        <div className="flex gap-1.5 overflow-x-auto sg-scroll-x pb-3">
          {STEPS.map((s) => (
            <button
              key={s.n}
              onClick={() => setStep(s.n)}
              className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                step === s.n ? 'bg-cobalt-600 text-white border-cobalt-600 shadow' : step > s.n ? 'bg-cobalt-50 text-cobalt-700 border-cobalt-200' : 'bg-white text-slate-500 border-slate-200 hover:border-cobalt-300'
              }`}
            >
              <Icon name={s.icon} className="w-3.5 h-3.5" />
              {s.n}. {s.title}
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--color-snow)] to-transparent md:hidden" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        {/* Panel del paso */}
        <Card className="p-5 min-h-[420px]">
          {step === 1 && <StepCliente draft={draft} update={update} catalog={catalog} setCatalog={setCatalog} />}
          {step === 2 && <StepProducto draft={draft} update={update} catalog={catalog} />}
          {step === 3 && <StepCantidad draft={draft} update={update} density={density} onOpenMeasure={() => setMeasureOpen(true)} />}
          {step === 4 && <StepInstalacion draft={draft} update={update} />}
          {step === 5 && <StepPlagas draft={draft} update={update} catalog={catalog} />}
          {step === 6 && <StepCondiciones draft={draft} update={update} evaluation={evaluation} />}
          {step === 7 && <StepServicio draft={draft} update={update} />}
          {step === 8 && (
            <StepResumen
              draft={draft} pricing={pricing} evaluation={evaluation} marginInfo={canEditCosts ? marginInfo : null}
              scenarios={scenarios}
              onApplyScenario={(key) => update('scenarioApplied', draft.scenarioApplied === key ? '' : key)}
              onSaveDraft={() => saveWithStatus('ESTIMACION_PRELIMINAR')}
              onSaveDraftOnly={() => saveWithStatus('BORRADOR')}
              onRequestValidation={() => saveWithStatus('PENDIENTE_VALIDACION')}
              canEditCosts={canEditCosts}
              update={update}
            />
          )}

          {/* Navegación — sticky: siempre visible; en móvil muestra el total y se despeja del FAB del bot */}
          <div className="sticky bottom-0 -mx-5 pl-5 pr-20 py-3 mt-6 bg-white/95 backdrop-blur border-t border-slate-100 flex items-center justify-between gap-2 rounded-b-xl">
            <Button variant="ghost" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1}>
              ← Anterior
            </Button>
            <p className="text-[11px] text-slate-400 hidden md:block max-w-[380px]">
              {SAFETY_REMINDER.slice(0, 130)}…
            </p>
            {pricing ? (
              <p className="md:hidden text-[11px] text-slate-400 text-center leading-tight shrink-0">
                Preliminar
                <br />
                <span className="text-sm font-bold text-cobalt-700 tabular-nums">{MONEY(pricing.total)}</span>
              </p>
            ) : (
              <span className="md:hidden" />
            )}
            <Button variant="primary" onClick={() => setStep((s) => Math.min(8, s + 1))} disabled={step === 8}>
              Siguiente →
            </Button>
          </div>
        </Card>

        {/* Panel lateral: precio en vivo */}
        <div className="space-y-4">
          <Card className="p-4 sticky top-4">
            <div className="flex items-center gap-2 mb-2">
              <Icon name="scale" className="w-4 h-4 text-cobalt-600" />
              <h3 className="text-sm font-bold text-cobalt-900">Precio en vivo</h3>
            </div>
            {pricing ? (
              <div className="space-y-1.5 text-sm">
                {pricing.lines.map((l, i) => (
                  <div key={i} className="flex justify-between gap-2 text-slate-600">
                    <span className="text-[12px] leading-snug">{l.concept}</span>
                    <span className="font-semibold tabular-nums shrink-0">{MONEY(l.amount)}</span>
                  </div>
                ))}
                {pricing.minApplied && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">Se aplicó el precio mínimo de servicio.</p>
                )}
                {pricing.missingTariff && (
                  <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">No hay tarifa configurada para {pricing.missingTariff}. El administrador debe definirla en Configuración.</p>
                )}
                <div className="border-t border-slate-200 pt-2 mt-2 space-y-1">
                  <Row label="Subtotal" value={MONEY(pricing.subtotal)} />
                  {draft.discount > 0 && <Row label={`Descuento`} value={`- ${MONEY(pricing.discount)}`} red />}
                  <Row label={`IVA ${draft.ivaRate}%`} value={MONEY(pricing.ivaAmount)} />
                  <div className="flex justify-between pt-1.5 border-t border-slate-300">
                    <span className="font-bold text-cobalt-900">Total</span>
                    <span className="font-bold text-cobalt-600 tabular-nums">{MONEY(pricing.total)}</span>
                  </div>
                </div>
                {canEditCosts && marginInfo && (
                  <div className="mt-3 rounded-lg bg-cobalt-50 border border-cobalt-100 p-2.5 text-[12px] space-y-0.5">
                    <p className="font-bold text-cobalt-800 mb-1">Rentabilidad (interno)</p>
                    <Row label="Costos totales" value={MONEY(marginInfo.cost)} />
                    <Row label="Utilidad bruta" value={MONEY(marginInfo.profit)} />
                    <Row label="Margen" value={`${NUM(marginInfo.margin, 1)} %`} />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Cargando tarifas…</p>
            )}
            <Button variant="accent" className="w-full mt-3" onClick={() => save()} disabled={!draft.clientId}>
              <Icon name="check" className="w-4 h-4" />Guardar cotización
            </Button>
          </Card>
        </div>
      </div>

      <MeasureAssistant
        open={measureOpen}
        onClose={() => setMeasureOpen(false)}
        initial={draft.measureData}
        onApply={applyMeasure}
      />
    </div>
  );
}

function Row({ label, value, red }: { label: string; value: string; red?: boolean }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span>{label}</span>
      <span className={`tabular-nums ${red ? 'text-red-600' : ''}`}>{value}</span>
    </div>
  );
}

/* ================= PASO 1 — CLIENTE ================= */
function StepCliente({ draft, update, catalog, setCatalog }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void; catalog: CatalogData | null; setCatalog: (c: CatalogData) => void }) {
  const [q, setQ] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ name: '', razonSocial: '', rfc: '', phone: '', email: '', contact: '', address: '', city: '', state: '', zip: '' });
  const [saving, setSaving] = useState(false);
  const selected = catalog?.clients.find((c) => c.id === draft.clientId);

  async function createClient() {
    if (!form.name) return;
    setSaving(true);
    try {
      const res = await fetch('/api/clients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await res.json();
      if (res.ok && catalog) {
        setCatalog({ ...catalog, clients: [...catalog.clients, data.client] });
        update('clientId', data.client.id);
        setNewOpen(false);
      }
    } finally {
      setSaving(false);
    }
  }

  const filtered = (catalog?.clients ?? []).filter((c) =>
    `${c.name} ${c.razonSocial ?? ''} ${c.rfc ?? ''}`.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Datos del cliente</h2>
      <p className="text-sm text-slate-500 mb-4">Selecciona un cliente existente o crea uno nuevo sin salir del cotizador.</p>

      {selected && (
        <Card className="p-3 mb-4 bg-cobalt-50 border-cobalt-200 flex items-start justify-between">
          <div className="text-sm">
            <p className="font-bold text-cobalt-900">{selected.name}</p>
            <p className="text-slate-600 text-xs mt-0.5">{selected.razonSocial ?? '—'} · RFC {selected.rfc ?? '—'}</p>
            <p className="text-slate-500 text-xs">{selected.city ?? ''} {selected.state ?? ''} · {selected.phone ?? ''} · {selected.email ?? ''}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => update('clientId', '')}>Cambiar</Button>
        </Card>
      )}

      {!draft.clientId && (
        <>
          <div className="relative mb-3">
            <Icon name="search" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Buscar cliente por nombre, razón social o RFC…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto mb-3">
            {filtered.map((c) => (
              <button
                key={c.id}
                onClick={() => update('clientId', c.id)}
                className="w-full text-left rounded-lg border border-slate-200 px-3 py-2 hover:border-cobalt-400 hover:bg-cobalt-50 transition-colors"
              >
                <p className="text-sm font-semibold text-cobalt-900">{c.name}</p>
                <p className="text-[11px] text-slate-500">{c.city ?? '—'} · {c.rfc ?? 'sin RFC'}</p>
              </button>
            ))}
            {filtered.length === 0 && <p className="text-sm text-slate-400 py-4 text-center">Sin resultados. Crea un cliente nuevo.</p>}
          </div>
          <Button variant="accent" onClick={() => setNewOpen(true)}><Icon name="plus" className="w-4 h-4" />Nuevo cliente</Button>
        </>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Crear cliente">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre / nombre comercial *" className="col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Razón social" className="col-span-2"><Input value={form.razonSocial} onChange={(e) => setForm({ ...form, razonSocial: e.target.value })} /></Field>
          <Field label="RFC"><Input value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} /></Field>
          <Field label="Teléfono"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Correo"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Persona de contacto"><Input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} /></Field>
          <Field label="Dirección" className="col-span-2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <Field label="Ciudad"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <Field label="Estado"><Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
          <Field label="Código postal"><Input value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => setNewOpen(false)}>Cancelar</Button>
          <Button variant="primary" onClick={createClient} disabled={saving || !form.name}>{saving ? 'Guardando…' : 'Crear cliente'}</Button>
        </div>
      </Modal>
    </div>
  );
}

/* ================= PASO 2 — PRODUCTO (granos y madera, varios lotes) ================= */
function StepProducto({ draft, update, catalog }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void; catalog: CatalogData | null }) {
  const [manual, setManual] = useState(false);
  const products = catalog?.products ?? [];
  const cats = ['GRANO', 'SEMILLA', 'OLEAGINOSA', 'MADERA', 'OTRO'];

  function setCategory(cat: string) {
    update('productCategory', cat);
    update('lots', []);
  }

  function addLot(name: string) {
    const prod = products.find((p) => p.name === name);
    const lot: Lot = {
      productName: name, productId: prod?.id, category: draft.productCategory,
      presentation: draft.productCategory === 'MADERA' ? 'A granel en patio' : 'A granel',
      tons: 0, kg: 0, m3: 0, storedAt: new Date().toISOString().slice(0, 10), condition: 'Conforme',
    };
    update('lots', [...draft.lots, lot]);
  }

  function updLot(i: number, patch: Partial<Lot>) {
    const lots = draft.lots.map((l, idx) => (idx === i ? { ...l, ...patch } : l));
    update('lots', lots);
    const tons = lots.reduce((s, l) => s + (Number(l.tons) || 0), 0);
    const m3 = lots.reduce((s, l) => s + (Number(l.m3) || 0), 0);
    update('tons', tons);
    update('kg', tons * 1000);
    update('m3', m3);
  }

  const lotProducts = products.filter((p) => p.category === draft.productCategory || draft.productCategory === 'OTRO');

  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Producto almacenado</h2>
      <p className="text-sm text-slate-500 mb-4">Granos, semillas, oleaginosas y madera. Puedes agregar varios lotes a la misma cotización.</p>

      <div className="flex flex-wrap gap-2 mb-4">
        {cats.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`rounded-full px-4 py-2 text-sm font-semibold border transition-colors ${
              draft.productCategory === c ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'
            }`}
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      {draft.productCategory === 'MADERA' && (
        <p className="mb-4 text-[12px] text-cobalt-800 bg-cobalt-50 border border-cobalt-100 rounded-lg px-3 py-2">
          Para madera la cotización suele hacerse por m³, por lote o por número de piezas (tarimas, embalaje). El embalaje de madera en comercio internacional hace referencia a NIMF-15 (ver Centro normativo).
        </p>
      )}

      <div className="space-y-3">
        {draft.lots.map((lot, i) => (
          <Card key={i} className="p-3 border-cobalt-100">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-bold text-cobalt-800">Lote {i + 1}: {lot.productName}</p>
              <button onClick={() => update('lots', draft.lots.filter((_, idx) => idx !== i))} className="text-red-500 hover:text-red-700"><Icon name="trash" className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <Field label="Variedad"><Input value={lot.variety ?? ''} onChange={(e) => updLot(i, { variety: e.target.value })} /></Field>
              <Field label="Presentación"><Input value={lot.presentation ?? ''} onChange={(e) => updLot(i, { presentation: e.target.value })} /></Field>
              <Field label="Identificación del lote"><Input value={lot.lotCode ?? ''} onChange={(e) => updLot(i, { lotCode: e.target.value })} /></Field>
              <Field label="Fecha aprox. de almacenamiento"><Input type="date" value={lot.storedAt ?? ''} onChange={(e) => updLot(i, { storedAt: e.target.value })} /></Field>
              <Field label={draft.productCategory === 'MADERA' ? 'Volumen (m³)' : 'Toneladas'}>
                <Input type="number" min={0} value={draft.productCategory === 'MADERA' ? (lot.m3 || '') : (lot.tons || '')}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0;
                    if (draft.productCategory === 'MADERA') updLot(i, { m3: v });
                    else updLot(i, { tons: v, kg: v * 1000 });
                  }} />
              </Field>
              {draft.productCategory === 'MADERA' && (
                <Field label="Toneladas (opcional)" hint="Si aplica medición por peso">
                  <Input type="number" min={0} value={lot.tons || ''} onChange={(e) => updLot(i, { tons: Number(e.target.value) || 0 })} />
                </Field>
              )}
              <Field label="Condición comercial del grano">
                <Select value={lot.condition ?? 'Conforme'} onChange={(e) => updLot(i, { condition: e.target.value })}>
                  {['Conforme', 'Con observaciones de calidad', 'Dañado / deteriorado', 'Sin evaluar'].map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
              <Field label="Estado del producto">
                <Select value={lot.presentation?.includes('Encostalado') ? 'Encostalado' : lot.presentation?.includes('Supersacos') ? 'Supersacos' : 'A granel'}
                  onChange={(e) => updLot(i, { presentation: e.target.value })}>
                  {['A granel', 'Encostalado', 'Supersacos de 1 t', 'Contenedor', 'Apilado', 'Embalado'].map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mt-4">
        {lotProducts.slice(0, 8).map((p) => (
          <button key={p.id} onClick={() => addLot(p.name)}
            className="rounded-full border border-cobalt-200 bg-cobalt-50 px-3 py-1.5 text-xs font-semibold text-cobalt-700 hover:bg-cobalt-100">
            + {p.name}
          </button>
        ))}
        <button onClick={() => setManual(true)} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-cobalt-400">
          + Otro producto
        </button>
      </div>

      <Modal open={manual} onClose={() => setManual(false)} title="Producto personalizado">
        <Field label="Nombre del producto"><Input id="manualProductName" value="" onChange={(e) => { if (e.target.value) { addLot(e.target.value); setManual(false); } }} placeholder="Escribe y presiona Enter" /></Field>
      </Modal>
    </div>
  );
}

/* ================= PASO 3 — CANTIDAD Y DIMENSIONES ================= */
function StepCantidad({ draft, update, density, onOpenMeasure }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void; density: number; onOpenMeasure: () => void }) {
  function setUnit(u: string) {
    update('quoteUnit', u);
  }
  function calcVolume(shape: Draft['shape']) {
    if (shape === 'CILINDRO' && draft.radius > 0 && draft.h > 0) {
      const v = Math.PI * draft.radius * draft.radius * draft.h;
      update('volumeM3', Math.round(v * 100) / 100);
      update('shape', shape);
    } else if (shape === 'RECTANGULO' && draft.largo > 0 && draft.ancho > 0 && draft.alto > 0) {
      const v = draft.largo * draft.ancho * draft.alto;
      update('volumeM3', Math.round(v * 100) / 100);
      update('shape', shape);
    }
  }

  const manualDensity = density || 0;
  const md = draft.measureData;
  const mdShapeLabel = md ? MEASURE_SHAPES.find((s) => s.key === md.shape)?.label : null;
  const fmtM = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(n);

  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Cantidad y dimensiones</h2>
      <p className="text-sm text-slate-500 mb-4">Unidad de cotización, conversiones y calculadora de volumen geométrico.</p>

      {/* Medición con el celular */}
      <Card className={`p-4 mb-5 ${md ? 'border-acid-500 bg-acid-300/20' : 'border-cobalt-200 bg-cobalt-50/60'}`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-cobalt-600 text-white flex items-center justify-center shrink-0"><Icon name="phone" className="w-5 h-5" /></span>
            <div>
              <h3 className="text-sm font-bold text-cobalt-900">Medición con el celular</h3>
              {md ? (
                <p className="text-[12px] text-slate-600 mt-0.5">
                  {mdShapeLabel} · {md.dims && Object.values(md.dims).filter((x) => x && x.source === 'FOTO').length} de {Object.keys(md.dims ?? {}).length} dimensiones con foto calibrada
                  · volumen <b className="tabular-nums">{fmtM(md.volumeM3)} m³</b>
                  <span className="ml-1 inline-flex items-center rounded-full bg-acid-400 px-2 py-0.5 text-[11px] font-bold text-cobalt-950">medición asistida ±{md.confidence} %</span>
                </p>
              ) : (
                <p className="text-[12px] text-slate-600 mt-0.5">Fotografía la bodega o el montículo, calibra con un objeto de tamaño conocido y obtén las dimensiones sin cinta métrica.</p>
              )}
            </div>
          </div>
          <Button variant={md ? 'outline' : 'accent'} size="sm" onClick={onOpenMeasure}>
            <Icon name="scale" className="w-4 h-4" />{md ? 'Revisar / volver a medir' : 'Medir con el celular'}
          </Button>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2 mb-5">
        {QUOTE_UNITS.map((u) => (
          <button key={u} onClick={() => setUnit(u)}
            className={`rounded-full px-3.5 py-2 text-xs font-semibold border transition-colors ${
              draft.quoteUnit === u ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'
            }`}>
            {UNIT_LABELS[u]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
        <Field label="Toneladas totales" hint="1 tonelada = 1,000 kg (conversión exacta)">
          <Input type="number" min={0} value={draft.tons || ''} onChange={(e) => { const t = Number(e.target.value) || 0; update('tons', t); update('kg', t * 1000); }} />
        </Field>
        <Field label="Kilogramos totales">
          <Input type="number" min={0} value={draft.kg || ''} onChange={(e) => { const k = Number(e.target.value) || 0; update('kg', k); update('tons', k / 1000); }} />
        </Field>
        <Field label="Volumen de grano / madera (m³)" hint={density ? `Con densidad aparente ${density} kg/m³: ${NUM(draft.tons * 1000 / density)} m³` : 'Definido por el producto o capturado'}>
          <Input type="number" min={0} value={draft.m3 || ''} onChange={(e) => update('m3', Number(e.target.value) || 0)} />
        </Field>
        {draft.productCategory !== 'MADERA' && (
          <Field label="Densidad aparente del producto (kg/m³)" hint="Configurable por producto en catálogo; nunca se asume una densidad universal">
            <Input type="number" min={0} value={manualDensity || ''} disabled={!!density}
              onChange={(e) => {
                const d = Number(e.target.value) || 0;
                if (d > 0 && draft.tons > 0) update('m3', Math.round((draft.tons * 1000 / d) * 100) / 100);
              }} />
          </Field>
        )}
        <Field label="Ocupación actual del almacén (t)">
          <Input type="number" min={0} value={draft.occupancyTons || ''} onChange={(e) => update('occupancyTons', Number(e.target.value) || 0)} />
        </Field>
        <Field label="Capacidad nominal de la instalación (t)">
          <Input type="number" min={0} value={draft.capacityTons || ''} onChange={(e) => update('capacityTons', Number(e.target.value) || 0)} />
        </Field>
      </div>

      <Card className="p-4 border-cobalt-100 bg-cobalt-50/50">
        <div className="flex items-center gap-2 mb-3">
          <Icon name="building" className="w-4 h-4 text-cobalt-600" />
          <h3 className="text-sm font-bold text-cobalt-900">Calculadora de volumen (estimación geométrica)</h3>
        </div>
        <div className="flex gap-2 mb-3 flex-wrap">
          {(['CILINDRO', 'RECTANGULO'] as const).map((s) => (
            <button key={s} onClick={() => update('shape', s)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${draft.shape === s ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-300 text-slate-600'}`}>
              {s === 'CILINDRO' ? 'Silo cilíndrico V = π·r²·h' : 'Bodega rectangular V = largo × ancho × alto'}
            </button>
          ))}
          {draft.shape === 'MONTICULO' && (
            <span className="rounded-full px-3 py-1.5 text-xs font-bold border border-acid-500 bg-acid-300/40 text-cobalt-900">
              Montículo a granel · medición asistida {draft.measureData ? `±${draft.measureData.confidence} %` : ''}
            </span>
          )}
        </div>
        {draft.shape === 'CILINDRO' && (
          <div className="grid grid-cols-3 gap-3 items-end">
            <Field label="Radio (m)"><Input type="number" min={0} value={draft.radius || ''} onChange={(e) => update('radius', Number(e.target.value) || 0)} /></Field>
            <Field label="Altura de almacenamiento (m)"><Input type="number" min={0} value={draft.h || ''} onChange={(e) => update('h', Number(e.target.value) || 0)} /></Field>
            <Button variant="outline" onClick={() => calcVolume('CILINDRO')}>Calcular volumen</Button>
          </div>
        )}
        {draft.shape === 'RECTANGULO' && (
          <div className="grid grid-cols-4 gap-3 items-end">
            <Field label="Largo (m)"><Input type="number" min={0} value={draft.largo || ''} onChange={(e) => update('largo', Number(e.target.value) || 0)} /></Field>
            <Field label="Ancho (m)"><Input type="number" min={0} value={draft.ancho || ''} onChange={(e) => update('ancho', Number(e.target.value) || 0)} /></Field>
            <Field label="Altura (m)"><Input type="number" min={0} value={draft.alto || ''} onChange={(e) => update('alto', Number(e.target.value) || 0)} /></Field>
            <Button variant="outline" onClick={() => calcVolume('RECTANGULO')}>Calcular volumen</Button>
          </div>
        )}
        {draft.volumeM3 > 0 && (
          <p className="mt-3 text-sm font-bold text-cobalt-800">Volumen geométrico estimado: {NUM(draft.volumeM3, 2)} m³
            <button className="ml-2 text-xs font-semibold text-cobalt-600 underline" onClick={() => update('m3', draft.volumeM3)}>usar como volumen del producto</button>
          </p>
        )}
        <p className="text-[11px] text-slate-500 mt-2">Las fórmulas representan estimaciones geométricas; el volumen real de grano considera nivel, geometría y condiciones de almacenamiento.</p>
      </Card>
    </div>
  );
}

/* ================= PASO 4 — INSTALACIÓN ================= */
function StepInstalacion({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  const icons: Record<string, string> = {
    'Silo metálico': 'building', 'Silo de concreto': 'building', 'Bodega granelera': 'building', 'Bodega convencional': 'building',
    'Almacenamiento encostalado': 'grain', 'Supersacos': 'catalog', 'Contenedor': 'catalog', 'Centro de acopio': 'dashboard', 'Otro': 'catalog',
  };
  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Tipo de instalación</h2>
      <p className="text-sm text-slate-500 mb-4">Los campos adicionales se ajustan a la selección; no se muestran preguntas innecesarias.</p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 mb-5">
        {FACILITY_TYPES.map((f) => (
          <button key={f} onClick={() => update('facilityType', f)}
            className={`flex items-center gap-2 rounded-xl border p-3 text-left text-sm font-semibold transition-colors ${
              draft.facilityType === f ? 'bg-cobalt-600 text-white border-cobalt-600 shadow' : 'bg-white border-slate-200 text-slate-700 hover:border-cobalt-400'
            }`}>
            <Icon name={icons[f] ?? 'building'} className={`w-5 h-5 shrink-0 ${draft.facilityType === f ? 'text-acid-400' : 'text-cobalt-400'}`} />
            {f}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Número de estructuras">
          <Input type="number" min={1} value={draft.facilityCount} onChange={(e) => update('facilityCount', Math.max(1, Number(e.target.value) || 1))} />
        </Field>
        {draft.facilityType?.startsWith('Silo') && (
          <Field label="Altura de almacenamiento (m)">
            <Input type="number" min={0} value={draft.heightM || ''} onChange={(e) => update('heightM', Number(e.target.value) || 0)} />
          </Field>
        )}
        {(draft.facilityType?.includes('Bodega') || draft.facilityType === 'Centro de acopio') && (
          <Field label="Superficie de la bodega (m²)">
            <Input type="number" min={0} value={draft.surfaceM2 || ''} onChange={(e) => update('surfaceM2', Number(e.target.value) || 0)} />
          </Field>
        )}
      </div>
    </div>
  );
}

/* ================= PASO 5 — PLAGAS ================= */
function StepPlagas({ draft, update, catalog }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void; catalog: CatalogData | null }) {
  const relevant = (catalog?.pests ?? []).filter((p) => {
    if (p.category === 'GENERAL') return true;
    if (draft.productCategory === 'MADERA') return p.category === 'MADERA';
    return p.category === 'GRANO';
  });

  function addPest(p: PestLite) {
    update('pests', [...draft.pests, {
      pestId: p.id, commonName: p.commonName, scientificName: p.scientificName ?? '',
      idLevel: 'PROBABLE', evidence: '', distribution: '', affectedLot: draft.lots[0]?.productName ?? '', detectionDate: new Date().toISOString().slice(0, 10), notes: '',
    }]);
  }

  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Identificación de plagas</h2>
      <p className="text-sm text-slate-500 mb-4">
        Catálogo editable de plagas. El sistema no afirma identificación taxonómica definitiva a partir de una descripción: indica el nivel de certeza.
      </p>

      {draft.pests.length > 0 && (
        <div className="space-y-3 mb-5">
          {draft.pests.map((p, i) => (
            <Card key={i} className="p-3 border-cobalt-100">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-sm font-bold text-cobalt-800">{p.commonName}</p>
                  {p.scientificName && <p className="text-[11px] italic text-slate-500">{p.scientificName}</p>}
                </div>
                <button onClick={() => update('pests', draft.pests.filter((_, idx) => idx !== i))} className="text-red-500 hover:text-red-700"><Icon name="trash" className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                <Field label="Nivel de identificación">
                  <Select value={p.idLevel} onChange={(e) => update('pests', draft.pests.map((x, idx) => (idx === i ? { ...x, idLevel: e.target.value } : x)))}>
                    {PEST_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </Select>
                </Field>
                <Field label="Evidencia observada">
                  <Input value={p.evidence ?? ''} onChange={(e) => update('pests', draft.pests.map((x, idx) => (idx === i ? { ...x, evidence: e.target.value } : x)))} placeholder="Insectos vivos, polvo de perforación…" />
                </Field>
                <Field label="Distribución">
                  <Input value={p.distribution ?? ''} onChange={(e) => update('pests', draft.pests.map((x, idx) => (idx === i ? { ...x, distribution: e.target.value } : x)))} placeholder="Foco localizado, disperso…" />
                </Field>
                <Field label="Lote afectado">
                  <Input value={p.affectedLot ?? ''} onChange={(e) => update('pests', draft.pests.map((x, idx) => (idx === i ? { ...x, affectedLot: e.target.value } : x)))} />
                </Field>
                <Field label="Fecha de detección">
                  <Input type="date" value={p.detectionDate ?? ''} onChange={(e) => update('pests', draft.pests.map((x, idx) => (idx === i ? { ...x, detectionDate: e.target.value } : x)))} />
                </Field>
                <Field label="Observaciones">
                  <Input value={p.notes ?? ''} onChange={(e) => update('pests', draft.pests.map((x, idx) => (idx === i ? { ...x, notes: e.target.value } : x)))} />
                </Field>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {relevant.map((p) => {
          const added = draft.pests.some((x) => x.pestId === p.id);
          return (
            <button key={p.id} onClick={() => !added && addPest(p)} disabled={added}
              className={`text-left rounded-xl border p-3 transition-colors ${added ? 'border-acid-500 bg-acid-300/30 opacity-70' : 'border-slate-200 bg-white hover:border-cobalt-400 hover:bg-cobalt-50'}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-cobalt-900">{p.commonName}</p>
                  <p className="text-[11px] italic text-slate-500">{p.scientificName}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {p.primary && <Badge className="bg-cobalt-100 text-cobalt-800">primaria</Badge>}
                  {p.category !== 'GENERAL' && <Badge className="bg-slate-100 text-slate-600">{CATEGORY_LABELS[p.category]}</Badge>}
                </div>
              </div>
              {p.description && <p className="text-[11px] text-slate-500 mt-1 leading-snug">{p.description}</p>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ================= PASO 6 — CONDICIONES ================= */
function StepCondiciones({ draft, update, evaluation }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void; evaluation: ReturnType<typeof evaluateAssessment> }) {
  const preguntas: { key: keyof Draft; label: string; hint?: string }[] = [
    { key: 'aGranel', label: '¿El grano está a granel?' },
    { key: 'encostalado', label: '¿Está encostalado?' },
    { key: 'occupied', label: '¿La instalación está ocupada?' },
    { key: 'personnelPresent', label: '¿Existe personal trabajando en el sitio?' },
    { key: 'otherProducts', label: '¿Hay otros productos almacenados?' },
    { key: 'connectedFacilities', label: '¿Existen instalaciones comunicadas?' },
    { key: 'ventilation', label: '¿Hay sistemas de ventilación?' },
    { key: 'openings', label: '¿Existen aberturas sin sellar?' },
    { key: 'structuralDamage', label: '¿Existen daños estructurales?', hint: 'Si hay daños, el sistema requerirá evaluación especializada' },
    { key: 'hasPlans', label: '¿Se cuenta con planos o dimensiones?' },
    { key: 'safeAccess', label: '¿Existe acceso seguro al sitio?' },
    { key: 'riskAssessment', label: '¿Se dispone de evaluación de riesgos?' },
  ];

  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Condiciones del almacenamiento</h2>
      <p className="text-sm text-slate-500 mb-4">
        Preguntas inteligentes de seguridad. La hermeticidad no se declara solo por una casilla: cuando se requiera fumigación en recinto cerrado, el sistema pedirá validación por personal técnico competente.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-4">
        {preguntas.map((p) => (
          <Toggle key={String(p.key)} checked={draft[p.key] as boolean | null} onChange={(v) => update(p.key, v as never)} label={p.label} />
        ))}
      </div>
      <Field label="Estado de hermeticidad" className="max-w-md">
        <Select value={draft.hermeticity ?? ''} onChange={(e) => update('hermeticity', e.target.value || null)}>
          <option value="">— Selecciona —</option>
          {HERMETICITY_OPTIONS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
        </Select>
      </Field>
      <Field label="Condiciones ambientales relevantes" className="max-w-2xl mt-4">
        <Textarea rows={3} value={draft.ambientNotes} onChange={(e) => update('ambientNotes', e.target.value)} placeholder="Temperatura, humedad, ventilación natural, época del año…" />
      </Field>

      <Card className="mt-4 p-3 border-cobalt-100 bg-cobalt-50/60">
        <p className="text-xs font-bold text-cobalt-900 mb-1.5">Chequeo automático de información (GRAIN TECHNICAL ASSESSMENT)</p>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(evaluation.flags) as (keyof ChecklistFlags)[]).map((k) => (
            <Badge key={k} className={evaluation.flags[k] ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>
              {evaluation.flags[k] ? '✓' : '○'} {CHECKLIST_LABELS[k]}
            </Badge>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ================= PASO 7 — SERVICIO ================= */
function StepServicio({ draft, update }: { draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  const vacio = draft.serviceType === 'Fumigación de instalaciones vacías';
  return (
    <div>
      <h2 className="text-lg font-bold text-cobalt-900 mb-1">Tipo de servicio y frecuencia</h2>
      <p className="text-sm text-slate-500 mb-4">Los tratamientos de instalaciones vacías se cotizan separadamente de los tratamientos directos del producto.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Tipo de servicio comercial">
          <Select value={draft.serviceType} onChange={(e) => update('serviceType', e.target.value)}>
            {SERVICE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
        <Field label="Frecuencia" hint="Los programas periódicos agregan monitoreo mensual a la propuesta">
          <Select value={draft.frequency} onChange={(e) => update('frequency', e.target.value)}>
            {FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </Select>
        </Field>
        <div className="md:col-span-2">
          <Toggle checked={draft.includeInspection} onChange={(v) => update('includeInspection', v)} label="Incluir evaluación técnica / inspección previa (agrega línea de servicio)" />
        </div>
        <Field label="Distancia al sitio (km)" hint="Calcula desplazamiento ida y vuelta según tarifa por km">
          <Input type="number" min={0} value={draft.distanceKm || ''} onChange={(e) => update('distanceKm', Number(e.target.value) || 0)} />
        </Field>
        <Field label="Descuento autorizado (MXN)">
          <Input type="number" min={0} value={draft.discount || ''} onChange={(e) => update('discount', Number(e.target.value) || 0)} />
        </Field>
        <Field label="Motivo del descuento" className="md:col-span-2">
          <Input value={draft.discountReason} onChange={(e) => update('discountReason', e.target.value)} placeholder="Ej. descuento por volumen autorizado por dirección" />
        </Field>
        <Field label="IVA (%)" hint="Configurable conforme al tratamiento fiscal del cliente">
          <Input type="number" min={0} max={100} value={draft.ivaRate} onChange={(e) => update('ivaRate', Number(e.target.value) || 0)} />
        </Field>
      </div>

      {vacio && (
        <p className="mt-4 text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Servicio de instalaciones vacías seleccionado: esta propuesta NO cubre el tratamiento del producto almacenado; se requiere una cotización separada para el producto.
        </p>
      )}

      <Field label="Observaciones para el cliente" className="mt-4 max-w-3xl">
        <Textarea rows={3} value={draft.observations} onChange={(e) => update('observations', e.target.value)} placeholder="Alcance comercial, consideraciones para el cliente…" />
      </Field>
    </div>
  );
}

/* ================= PASO 8 — RESUMEN ================= */
function StepResumen({ draft, update, pricing, evaluation, marginInfo, scenarios, onApplyScenario, onSaveDraft, onSaveDraftOnly, onRequestValidation, canEditCosts }: {
  draft: Draft; update: <K extends keyof Draft>(k: K, v: Draft[K]) => void;
  pricing: ReturnType<typeof computePricing> | null;
  evaluation: ReturnType<typeof evaluateAssessment>;
  marginInfo: { cost: number; profit: number; margin: number } | null;
  scenarios: ScenarioResult[];
  onApplyScenario: (key: ScenarioKey) => void;
  onSaveDraft: () => void; onSaveDraftOnly: () => void; onRequestValidation: () => void; canEditCosts: boolean;
}) {
  const missing = evaluation.missing;
  const basis = draft.tons > 0 ? 'por tonelada' : 'por estructura';
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-cobalt-900 mb-1">Resumen y guardado</h2>
        <p className="text-sm text-slate-500">Revisa la propuesta antes de guardar. El precio se calcula con las tarifas configuradas por el administrador.</p>
      </div>

      {/* Comparativa de escenarios (idea #3) */}
      {scenarios.length === 3 && (
        <Card className="p-4 border-cobalt-200 bg-cobalt-50/40">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
            <h3 className="text-sm font-bold text-cobalt-900 flex items-center gap-2"><Icon name="chart" className="w-4 h-4 text-cobalt-600" />Comparativa de escenarios de servicio</h3>
            {draft.scenarioApplied && (
              <Badge className="bg-acid-400 text-cobalt-950">escenario aplicado: {draft.scenarioApplied}</Badge>
            )}
          </div>
          <p className="text-[12px] text-slate-500 mb-3">
            El mismo servicio en tres alcances. Aplicar un escenario agrega o quita las líneas del programa en la propuesta (y queda marcado en el PDF).
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {scenarios.map((s) => {
              const applied = draft.scenarioApplied === s.key;
              return (
                <div key={s.key} className={`rounded-xl border p-3 flex flex-col ${applied ? 'border-acid-500 bg-acid-300/20' : 'border-slate-200 bg-white'}`}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold text-cobalt-900 uppercase tracking-wide">Escenario {s.key}</span>
                    {applied && <Badge className="bg-acid-400 text-cobalt-950">aplicado</Badge>}
                  </div>
                  <p className="text-sm font-bold text-cobalt-900 leading-tight">{s.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 mb-2">{s.tagline}</p>
                  <ul className="text-[11px] text-slate-600 space-y-0.5 mb-2 flex-1">
                    {s.includes.map((inc, i) => <li key={i} className="truncate" title={inc}>• {inc}</li>)}
                  </ul>
                  <div className="border-t border-slate-200 pt-2 space-y-0.5 text-[12px]">
                    <div className="flex justify-between"><span className="text-slate-500">Total anual</span><b className="tabular-nums text-cobalt-800">{MONEY(s.pricing.total)}</b></div>
                    <div className="flex justify-between"><span className="text-slate-500">{basis}</span><b className="tabular-nums text-cobalt-800">{MONEY(s.perTon)}</b></div>
                    {s.margin != null && (
                      <div className="flex justify-between" title="Margen simulado con supuestos estándar; ajusta costos en el motor de rentabilidad">
                        <span className="text-slate-500">Margen simulado</span>
                        <b className={`tabular-nums ${s.margin >= 25 ? 'text-emerald-700' : s.margin >= 15 ? 'text-amber-700' : 'text-red-600'}`}>{NUM(s.margin, 1)} %</b>
                      </div>
                    )}
                  </div>
                  {s.missing.map((m) => (
                    <p key={m} className="text-[10px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1 mt-1.5">Falta tarifa {m} — configúrala en Configuración → Tarifas.</p>
                  ))}
                  <Button variant={applied ? 'outline' : 'primary'} size="sm" className="mt-2.5" onClick={() => onApplyScenario(s.key)}>
                    {applied ? 'Quitar escenario' : 'Aplicar escenario'}
                  </Button>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 mt-2.5">
            El margen es <b>simulado</b>: aplica supuestos estándar (aplicación 60 %, monitoreo 45 %, sellado 55 %) cuando no hay costos capturados; con costos capturados usa esos costos para la base. No es rentabilidad confirmada.
          </p>
        </Card>
      )}

      {/* Datos capturados */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="p-4">
          <h3 className="text-sm font-bold text-cobalt-900 mb-2">Servicio</h3>
          <ul className="text-[13px] text-slate-600 space-y-1">
            <li><b>Unidad:</b> {UNIT_LABELS[draft.quoteUnit]} · <b>Categoría:</b> {CATEGORY_LABELS[draft.productCategory]}</li>
            <li><b>Servicio:</b> {draft.serviceType || '—'}</li>
            <li><b>Frecuencia:</b> {draft.frequency}</li>
            <li><b>Instalación:</b> {draft.facilityType ?? '—'} × {draft.facilityCount}</li>
            <li><b>Cantidad:</b> {NUM(draft.tons)} t · {NUM(draft.m3)} m³</li>
            <li><b>Hermeticidad:</b> {HERMETICITY_OPTIONS.find((h) => h.value === draft.hermeticity)?.label ?? 'sin definir'}</li>
            <li><b>Plagas:</b> {draft.pests.map((p) => p.commonName).join(', ') || 'sin registrar'}</li>
          </ul>
        </Card>
        <Card className="p-4">
          <h3 className="text-sm font-bold text-cobalt-900 mb-2">Notas técnicas (PDF)</h3>
          <Textarea rows={6} value={draft.technicalNotes} onChange={(e) => update('technicalNotes', e.target.value)}
            placeholder="Condiciones del inmueble, alcance de la propuesta, requisitos documentales, restricciones, pendientes de inspección…" />
        </Card>
      </div>

      {/* Rentabilidad editable (solo roles autorizados) */}
      {canEditCosts && (
        <Card className="p-4 border-cobalt-200 bg-cobalt-50/40">
          <h3 className="text-sm font-bold text-cobalt-900 mb-2">Motor de rentabilidad (interno)</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Field label="Costo operativo"><Input type="number" min={0} value={draft.costOperative || ''} onChange={(e) => update('costOperative', Number(e.target.value) || 0)} /></Field>
            <Field label="Costo de personal"><Input type="number" min={0} value={draft.costStaff || ''} onChange={(e) => update('costStaff', Number(e.target.value) || 0)} /></Field>
            <Field label="Costo de materiales"><Input type="number" min={0} value={draft.costMaterials || ''} onChange={(e) => update('costMaterials', Number(e.target.value) || 0)} /></Field>
            <Field label="Costo logístico"><Input type="number" min={0} value={draft.costLogistics || ''} onChange={(e) => update('costLogistics', Number(e.target.value) || 0)} /></Field>
          </div>
          {marginInfo && (
            <div className="grid grid-cols-3 gap-3 mt-3">
              <StatMini label="Costo total" value={MONEY(marginInfo.cost)} />
              <StatMini label="Utilidad bruta" value={MONEY(marginInfo.profit)} />
              <StatMini label="Margen %" value={`${NUM(marginInfo.margin, 1)}%`} accent={marginInfo.margin >= 25} />
            </div>
          )}
        </Card>
      )}

      {/* Evaluación técnica */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-cobalt-900">Estado de evaluación técnica</h3>
          <Badge className={evaluation.status === 'COMPLETA' ? 'bg-emerald-100 text-emerald-800' : evaluation.status === 'NO_APTA' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}>
            {evaluation.status === 'COMPLETA' ? 'Información completa' : evaluation.status === 'NO_APTA' ? 'Condiciones no aptas' : evaluation.status === 'REQUIERE_ESPECIALIZADA' ? 'Requiere evaluación especializada' : 'Pendiente de inspección'}
          </Badge>
        </div>
        {missing.length > 0 ? (
          <div>
            <p className="text-[12px] text-slate-500 mb-1.5">Información faltante:</p>
            <div className="flex flex-wrap gap-1.5">
              {missing.map((m) => <Badge key={m} className="bg-amber-100 text-amber-800">○ {m}</Badge>)}
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-emerald-700">Toda la información requerida está capturada. Puedes solicitar validación técnica al supervisor.</p>
        )}
      </Card>

      {/* Acciones */}
      <Card className="p-4 border-acid-500">
        <p className="text-[12px] text-slate-600 leading-relaxed mb-3">{SAFETY_REMINDER}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onSaveDraftOnly}><Icon name="edit" className="w-4 h-4" />Guardar borrador</Button>
          <Button variant="primary" onClick={onSaveDraft}><Icon name="check" className="w-4 h-4" />Guardar estimación preliminar</Button>
          <Button variant="accent" onClick={onRequestValidation}><Icon name="shield" className="w-4 h-4" />Solicitar validación técnica</Button>
        </div>
        <p className="text-[11px] text-slate-400 mt-2">La validación técnica la otorga el supervisor en el módulo GRAIN TECHNICAL ASSESSMENT. Nunca se autorizan dosis ni procedimientos desde el cotizador.</p>
      </Card>
    </div>
  );
}

function StatMini({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border p-2.5 ${accent ? 'border-acid-500 bg-acid-300/30' : 'border-slate-200 bg-white'}`}>
      <p className="text-[10px] font-semibold text-slate-500 uppercase">{label}</p>
      <p className="text-sm font-bold text-cobalt-900 tabular-nums">{value}</p>
    </div>
  );
}
