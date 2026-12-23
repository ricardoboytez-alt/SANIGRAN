'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader, Card, Badge, Button, Icon, Textarea, Field } from '@/components/ui';
import { ASSESSMENT_STATUS, STATUS_META, fmtDateTime } from '@/lib/constants';
import { CHECKLIST_LABELS, SAFETY_REMINDER, type ChecklistFlags } from '@/lib/safety';
import { MEASURE_SHAPES, DIM_LABELS, formatRange, type MeasureDimKey } from '@/lib/measurement';

interface MeasurementInfo {
  method: string;
  confidence: number | null;
  data: { shape: string; dims: Record<string, { value: number; source: string; photo?: string; refM?: number }>; volumeM3: number; formula: string } | null;
}

interface AssessmentData {
  evaluation: { status: string; flags: ChecklistFlags; missing: string[] };
  quote: { status: string; technicalNotes: string | null; m3: number; pests: { commonName: string; idLevel: string }[] };
  measurement?: MeasurementInfo;
  stored: { status: string; checklist: string; missing: string; riskNotes: string | null; ambientNotes: string | null; validatedById: string | null; validatedAt: string | null } | null;
  validations: { id: string; approved: boolean; notes: string | null; createdAt: string; user: { name: string } }[];
  productDocVerified: number;
}

export function AssessmentPanel({ quoteId, canValidate }: { quoteId: string; canValidate: boolean }) {
  const [data, setData] = useState<AssessmentData | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ productDocumentation: false, emergencyPlan: false, riskNotes: '', ambientNotes: '' });
  const [validateNote, setValidateNote] = useState('');

  const load = useCallback(async () => {
    const res = await fetch(`/api/quotes/${quoteId}/assessment`);
    const d = await res.json();
    if (d.evaluation) {
      setData(d);
      setForm({
        productDocumentation: d.evaluation.flags.productDocumentation,
        emergencyPlan: d.evaluation.flags.emergencyPlan,
        riskNotes: d.stored?.riskNotes ?? '',
        ambientNotes: d.stored?.ambientNotes ?? '',
      });
    }
  }, [quoteId]);

  useEffect(() => { load(); }, [load]);

  if (!data) return <div className="py-20 text-center text-slate-400 sg-pulse">Cargando evaluación…</div>;

  async function save(overrideStatus?: string) {
    setSaving(true);
    setMsg('');
    try {
      const res = await fetch(`/api/quotes/${quoteId}/assessment`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, overrideStatus }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'Error al guardar');
      setMsg('Evaluación actualizada.');
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function validate(approve: boolean) {
    setSaving(true);
    setMsg('');
    try {
      const res = await fetch(`/api/quotes/${quoteId}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approve, notes: validateNote || (approve ? 'Validación técnica aprobada.' : 'No autorizado.') }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'No se pudo validar');
      setMsg(approve ? 'Validación técnica aprobada. La cotización pasó a PROPUESTA VALIDADA.' : 'Evaluación marcada como NO AUTORIZADA.');
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  const st = data.evaluation.status;
  const missing = data.evaluation.missing;
  const autoKeys = ['grainInfo', 'quantity', 'facilityInfo', 'volume', 'infestationType', 'hermeticity', 'ambientConditions', 'accessibility', 'safetyConditions', 'personnelInfo', 'riskAssessment'];

  return (
    <div className="sg-fade-up space-y-5 max-w-4xl">
      <PageHeader
        title="Evaluación técnica"
        subtitle={`Cotización en evaluación · estado ${STATUS_META[data.quote.status]?.label ?? data.quote.status}`}
        actions={<Link href={`/historial/${quoteId}`}><Button variant="outline" size="sm"><Icon name="eye" className="w-4 h-4" />Ver cotización</Button></Link>}
      />

      {/* Estado */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-bold text-cobalt-900">Resultado de la evaluación</h3>
            <p className="text-sm text-slate-500">Determina si existe información suficiente para la propuesta técnica preliminar.</p>
          </div>
          <Badge className={ASSESSMENT_STATUS[st]?.cls ?? 'bg-slate-200'}>{ASSESSMENT_STATUS[st]?.label ?? st}</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 mt-3">
          {autoKeys.map((k) => (
            <div key={k} className="flex items-center gap-2 text-sm">
              <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${data.evaluation.flags[k as keyof ChecklistFlags] ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                <Icon name="check" className="w-3 h-3" />
              </span>
              <span className={data.evaluation.flags[k as keyof ChecklistFlags] ? 'text-slate-700' : 'text-slate-500'}>{CHECKLIST_LABELS[k as keyof ChecklistFlags]}</span>
            </div>
          ))}
        </div>

        {missing.length > 0 && (
          <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 p-3">
            <p className="text-sm font-bold text-amber-900 mb-1">Información faltante</p>
            <ul className="text-sm text-amber-800 list-disc pl-5">
              {missing.map((m) => <li key={m}>{CHECKLIST_LABELS[m as keyof ChecklistFlags] ?? m}</li>)}
            </ul>
          </div>
        )}
        {st === 'NO_APTA' && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-300 p-3 text-sm text-red-800 flex gap-2">
            <Icon name="warn" className="w-5 h-5 shrink-0" />
            <span><b>Condiciones NO APTAS:</b> la hermeticidad fue declarada no apta. No se autorizará ningún tratamiento hasta que el sitio sea corregido y reevaluado por personal técnico competente.</span>
          </div>
        )}
        {st === 'REQUIERE_ESPECIALIZADA' && (
          <div className="mt-4 rounded-lg bg-amber-50 border border-amber-300 p-3 text-sm text-amber-900 flex gap-2">
            <Icon name="warn" className="w-5 h-5 shrink-0" />
            <span><b>Requiere evaluación especializada:</b> hay daños estructurales o hermeticidad sin evaluar en silo. El sistema no emitirá cotización técnica definitiva sin esa evaluación.</span>
          </div>
        )}
      </Card>

      {/* Medición asistida — respaldo fotográfico para revisión */}
      {data.measurement?.method === 'ASISTIDA' && data.measurement.data && (
        <MeasurementCard m={data.measurement} volume={data.quote.m3 ?? 0} />
      )}

      {/* Campos del supervisor */}
      {canValidate && (
        <Card className="p-5 border-cobalt-200">
          <h3 className="font-bold text-cobalt-900 mb-3">Revisión del supervisor técnico</h3>
          <div className="space-y-3">
            <button
              onClick={() => setForm((f) => ({ ...f, productDocumentation: !f.productDocumentation }))}
              className={`w-full flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm ${form.productDocumentation ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              <span className="font-medium">{CHECKLIST_LABELS.productDocumentation} ({data.productDocVerified} productos con documentación VERIFICADA en catálogo)</span>
              <Badge className={form.productDocumentation ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>{form.productDocumentation ? 'Disponible' : 'Pendiente'}</Badge>
            </button>
            <button
              onClick={() => setForm((f) => ({ ...f, emergencyPlan: !f.emergencyPlan }))}
              className={`w-full flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm ${form.emergencyPlan ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              <span className="font-medium">{CHECKLIST_LABELS.emergencyPlan}</span>
              <Badge className={form.emergencyPlan ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>{form.emergencyPlan ? 'Definido' : 'Pendiente'}</Badge>
            </button>
            <Field label="Notas de riesgo / condiciones de suspensión">
              <Textarea rows={2} value={form.riskNotes} onChange={(e) => setForm({ ...form, riskNotes: e.target.value })} placeholder="Riesgos identificados, condiciones de suspensión del trabajo…" />
            </Field>
            <Field label="Condiciones ambientales relevantes">
              <Textarea rows={2} value={form.ambientNotes} onChange={(e) => setForm({ ...form, ambientNotes: e.target.value })} placeholder="Temperatura, humedad, viento, ventilación…" />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => save()} disabled={saving}>{saving ? 'Guardando…' : 'Guardar evaluación'}</Button>
              {st !== 'NO_AUTORIZADA' && (
                <Button variant="outline" onClick={() => save('NO_AUTORIZADA')} disabled={saving}>Marcar NO AUTORIZADA</Button>
              )}
            </div>
          </div>

          {/* Bloqueo / validación */}
          <div className="mt-5 pt-4 border-t border-slate-200">
            <p className="text-xs font-bold text-cobalt-900 mb-2">Aprobación técnica de la cotización</p>
            <Field label="Nota de validación">
              <Textarea rows={2} value={validateNote} onChange={(e) => setValidateNote(e.target.value)} placeholder="Documentación revisada, evaluación de riesgos verificada…" />
            </Field>
            <div className="flex flex-wrap gap-2 mt-3">
              <Button variant="accent" onClick={() => validate(true)} disabled={saving}>
                <Icon name="shield" className="w-4 h-4" />Aprobar validación técnica
              </Button>
              <Button variant="danger" onClick={() => validate(false)} disabled={saving}>Rechazar / no autorizar</Button>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              El sistema bloquea la validación si falta evaluación de riesgos, documentación del producto, plan de emergencia, hermeticidad o condiciones de seguridad.
            </p>
          </div>
        </Card>
      )}

      {msg && <p className={`text-sm rounded-lg px-3 py-2 border ${msg.startsWith('Evaluación') || msg.startsWith('Validación') ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>{msg}</p>}

      {/* Historial de validaciones */}
      {data.validations.length > 0 && (
        <Card className="p-4">
          <h3 className="font-bold text-cobalt-900 text-sm mb-2">Historial de validaciones</h3>
          <div className="space-y-1.5 text-[13px]">
            {data.validations.map((v) => (
              <p key={v.id} className={v.approved ? 'text-emerald-700' : 'text-red-600'}>
                {v.approved ? 'Aprobada' : 'Rechazada'} · {v.user?.name} · {fmtDateTime(v.createdAt)} {v.notes ? `· ${v.notes}` : ''}
              </p>
            ))}
          </div>
        </Card>
      )}

      <p className="text-[11px] text-slate-400 leading-relaxed">{SAFETY_REMINDER}</p>
    </div>
  );
}

/* ---------- Tarjeta de medición asistida (revisión del supervisor) ---------- */
function MeasurementCard({ m, volume }: { m: MeasurementInfo; volume: number }) {
  const d = m.data;
  if (!d) return null;
  const shapeLabel = MEASURE_SHAPES.find((s) => s.key === d.shape)?.label ?? d.shape;
  const fmt = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(n);
  const dimKeys = Object.keys(d.dims) as MeasureDimKey[];
  const photos = dimKeys.filter((k) => d.dims[k]?.source === 'FOTO').length;

  return (
    <Card className="p-5 border-acid-500 bg-acid-300/10">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Icon name="scale" className="w-5 h-5 text-cobalt-600" />
          <h3 className="font-bold text-cobalt-900">Respaldo de medición (m³ asistido por cámara)</h3>
        </div>
        <Badge className="bg-acid-400 text-cobalt-950">Medición asistida ±{m.confidence ?? 12} %</Badge>
      </div>
      <p className="text-sm text-slate-600 mb-3">
        Geometría: <b>{shapeLabel}</b> · {photos} de {dimKeys.length} dimensiones con foto calibrada · fórmula aplicada: <b>{d.formula}</b>
        · volumen registrado <b className="tabular-nums">{fmt(volume)} m³</b>
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-2">
          {dimKeys.map((k) => {
            const dim = d.dims[k];
            if (!dim) return null;
            return (
              <div key={k} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <span className="font-semibold text-cobalt-900">{DIM_LABELS[k] ?? k}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums font-bold">{fmt(dim.value)} m</span>
                  {dim.refM ? <span className="text-[11px] text-slate-400">ref {dim.refM} m</span> : null}
                  <Badge className={dim.source === 'FOTO' ? 'bg-acid-300 text-cobalt-950' : 'bg-amber-100 text-amber-800'}>
                    {dim.source === 'FOTO' ? 'foto calibrada' : 'captura manual'}
                  </Badge>
                </span>
              </div>
            );
          })}
          <p className="text-[12px] text-slate-600 pt-1">Volumen estimado en el asistente: <b className="tabular-nums">{fmt(d.volumeM3)} m³</b> · rango esperado {formatRange(d.volumeM3, m.confidence ?? 12)}</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {dimKeys.map((k) => {
            const dim = d.dims[k];
            return (
              <div key={k} className="rounded-lg overflow-hidden border border-slate-200 bg-white">
                {dim?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={dim.photo} alt={`Foto de medición: ${DIM_LABELS[k] ?? k}`} className="w-full h-24 object-cover" />
                ) : (
                  <div className="w-full h-24 flex items-center justify-center text-[11px] text-slate-400 bg-slate-50">sin foto (manual)</div>
                )}
                <p className="text-[10px] font-semibold text-cobalt-900 px-1.5 py-1">{DIM_LABELS[k] ?? k}</p>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-[11px] text-slate-400 mt-3">Las fotos provienen del asistente de medición del cotizador. La referencia calibrada queda registrada por dimensión (columna «ref»). Verifica coherencia antes de autorizar.</p>
    </Card>
  );
}
