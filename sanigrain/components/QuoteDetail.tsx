'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader, Card, Badge, Button, Icon, Field, Textarea, Input, Select } from '@/components/ui';
import { MONEY, NUM, STATUS_META, STATUS_FLOW, HERMETICITY_OPTIONS, UNIT_LABELS, fmtDate, fmtDateTime, ASSESSMENT_STATUS } from '@/lib/constants';
import { downloadQuotePdf, type PdfQuote, type PdfSettings } from '@/lib/pdf';
import { parseScenariosSnapshot } from '@/lib/scenarios';
import { profitability } from '@/lib/pricing';

interface FullQuote {
  id: string; folio: string; status: string; productCategory: string; quoteUnit: string;
  serviceType: string | null; frequency: string | null;
  tons: number; kg: number; m3: number; distanceKm: number | null;
  measurementMethod?: string; measurementConfidence?: number | null;
  scenarioApplied?: string | null; scenarios?: string | null;
  dimensions?: string | null;
  facilityType: string | null; facilityCount: number; capacityTons: number | null; occupancyTons: number | null;
  hermeticity: string | null; aGranel: boolean | null; encostalado: boolean | null;
  observations: string | null; technicalNotes: string | null;
  subtotal: number; discount: number; discountReason: string | null; ivaRate: number; ivaAmount: number; total: number;
  costOperative: number; costStaff: number; costMaterials: number; costLogistics: number;
  createdAt: string; updatedAt: string; validUntil: string;
  client: { name: string; razonSocial: string | null; rfc: string | null; address: string | null; city: string | null; state: string | null; contact: string | null; phone: string | null; email: string | null };
  user: { name: string; email: string; title: string | null; phone: string | null; zone: string | null; certification: string | null };
  lots: { productName: string; tons: number; presentation: string | null; lotCode: string | null }[];
  pests: { commonName: string; scientificName: string | null; idLevel: string; evidence: string | null }[];
  lines: { concept: string; quantity: number; unit: string; unitPrice: number; amount: number }[];
  assessment: { status: string; missing: string; validatedAt: string | null } | null;
  validations: { id: string; approved: boolean; notes: string | null; createdAt: string; user: { name: string } }[];
  followUps: { id: string; date: string; nextCall: string | null; responsible: string | null; notes: string | null; rejectionReason: string | null; closeProbability: number | null; potentialAmount: number | null; negotiationState: string | null }[];
}

interface ExpInfo {
  url: string; qr: string;
  events: { id: string; type: string; title: string; detail: string | null; by: string | null; createdAt: string }[];
}

interface ProgramLite {
  id: string; code: string; status: string;
  cycleDays: number; totalCycles: number; currentSeq: number;
  nextDue: string | null; lockedTotal: number; projectedAnnual: number;
}

export function QuoteDetail({ quoteId, canWrite }: { quoteId: string; canWrite: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState<FullQuote | null>(null);
  const [settings, setSettings] = useState<PdfSettings | null>(null);
  const [fuForm, setFuForm] = useState({ nextCall: '', responsible: '', notes: '', closeProbability: 50, negotiationState: 'En negociación' });
  const [generating, setGenerating] = useState(false);
  const [exp, setExp] = useState<ExpInfo | null>(null);
  const [expNote, setExpNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [program, setProgram] = useState<ProgramLite | null | undefined>(undefined); // undefined = sin consultar
  const [programBusy, setProgramBusy] = useState(false);

  const aceptada = q?.status === 'ACEPTADA';

  async function loadProgram() {
    const d = await fetch('/api/programs').then((r) => r.json());
    const found = (d.programs ?? []).find((pp: ProgramLite & { quoteId?: string }) => pp.quoteId === quoteId);
    setProgram(found ?? null);
  }

  useEffect(() => {
    if (aceptada && program === undefined) loadProgram();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aceptada, program]);

  useEffect(() => {
    fetch(`/api/quotes/${quoteId}`).then((r) => r.json()).then((d) => setQ(d.quote));
    fetch('/api/settings').then((r) => r.json()).then((d) => setSettings(d.settings));
    fetch(`/api/quotes/${quoteId}/expediente`).then((r) => r.json()).then((d) => {
      if (d.url) setExp({ url: d.url, qr: d.qr, events: d.events ?? [] });
    }).catch(() => {});
  }, [quoteId]);

  if (!q) return <div className="py-20 text-center text-slate-400 sg-pulse">Cargando cotización…</div>;

  const quote = q;
  const meta = STATUS_META[quote.status] ?? { label: quote.status, cls: 'bg-slate-200', badge: 'PRELIMINAR' as const };
  const prof = profitability(quote);
  const assessmentStatus = quote.assessment ? ASSESSMENT_STATUS[quote.assessment.status] : null;

  async function changeStatus(s: string, notes?: string) {
    const res = await fetch(`/api/quotes/${quote.id}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: s, notes }) });
    const data = await res.json();
    if (!res.ok) { alert(data.error); return; }
    router.refresh();
    const fresh = await fetch(`/api/quotes/${quote.id}`).then((r) => r.json());
    setQ(fresh.quote);
  }

  async function addFollowUp() {
    await fetch(`/api/quotes/${quote.id}/followups`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fuForm, potentialAmount: quote.total }),
    });
    const fresh = await fetch(`/api/quotes/${quote.id}`).then((r) => r.json());
    setQ(fresh.quote);
  }

  async function refreshExp() {
    const d = await fetch(`/api/quotes/${quote.id}/expediente`).then((r) => r.json());
    if (d.url) setExp({ url: d.url, qr: d.qr, events: d.events ?? [] });
  }

  async function addExpedienteNote() {
    if (expNote.trim().length < 3) { alert('Escribe la nota a publicar en el expediente (mínimo 3 caracteres).'); return; }
    const res = await fetch(`/api/quotes/${quote.id}/expediente`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ detail: expNote }),
    });
    const data = await res.json();
    if (!res.ok) { alert(data.error); return; }
    setExpNote('');
    refreshExp();
  }

  function copyExpediente() {
    if (!exp) return;
    navigator.clipboard?.writeText(exp.url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }

  async function generateProgram() {
    setProgramBusy(true);
    try {
      const res = await fetch('/api/programs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quoteId: quote.id }),
      });
      const d = await res.json();
      if (!res.ok) { alert(d.error); return; }
      await loadProgram();
      router.refresh();
    } finally { setProgramBusy(false); }
  }

  function generatePdf() {
    setGenerating(true);
    try {
      const pdfQuote: PdfQuote = {
        folio: quote.folio, status: quote.status,
        createdAt: fmtDate(quote.createdAt), validUntil: fmtDate(quote.validUntil),
        client: quote.client, serviceType: quote.serviceType, frequency: quote.frequency,
        productCategory: quote.productCategory, quoteUnit: quote.quoteUnit,
        tons: quote.tons, m3: quote.m3, facilityType: quote.facilityType, facilityCount: quote.facilityCount,
        measurementMethod: quote.measurementMethod, measurementConfidence: quote.measurementConfidence,
        scenarios: parseScenariosSnapshot(quote.scenarios), scenarioApplied: quote.scenarioApplied,
        observations: quote.observations, technicalNotes: quote.technicalNotes, hermeticity: quote.hermeticity, distanceKm: quote.distanceKm,
        lines: quote.lines, subtotal: quote.subtotal, discount: quote.discount, ivaRate: quote.ivaRate, ivaAmount: quote.ivaAmount, total: quote.total,
        pests: quote.pests, lots: quote.lots, sellerName: quote.user?.name ?? '',
        sellerTitle: quote.user?.title ?? null, sellerPhone: quote.user?.phone ?? null, sellerEmail: quote.user?.email ?? null,
        sellerZone: quote.user?.zone ?? null, sellerCertification: quote.user?.certification ?? null,
        expediente: exp ? { url: exp.url, qr: exp.qr } : null,
      };
      downloadQuotePdf(pdfQuote, settings ?? { nombreComercial: 'SANIGRAIN MX' });
      // Trazabilidad: registra la generación de la propuesta en la bitácora (fire-and-forget)
      if (quote.id) fetch(`/api/quotes/${quote.id}/pdf-evento`, { method: 'POST' }).catch(() => {});
    } finally {
      setTimeout(() => setGenerating(false), 500);
    }
  }

  return (
    <div className="sg-fade-up space-y-5">
      <PageHeader
        title={`Cotización ${quote.folio}`}
        subtitle={`${quote.client.name} · ${quote.client.city ?? ''} ${quote.client.state ?? ''} · emitida ${fmtDate(quote.createdAt)} · vigente hasta ${fmtDate(quote.validUntil)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={meta.cls}>{meta.label}</Badge>
            <Button variant="outline" size="sm" onClick={generatePdf} disabled={generating}>
              <Icon name="pdf" className="w-4 h-4" />{generating ? 'Generando…' : 'Descargar PDF'}
            </Button>
            {canWrite && <Link href={`/cotizador/${quote.id}`}><Button variant="primary" size="sm"><Icon name="edit" className="w-4 h-4" />Editar</Button></Link>}
          </div>
        }
      />

      {meta.badge === 'PRELIMINAR' && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex gap-2">
          <Icon name="warn" className="w-5 h-5 shrink-0" />
          <span><b>Propuesta económica preliminar:</b> pendiente de validación técnica. No constituye autorización para ejecutar una fumigación.</span>
        </div>
      )}
      {meta.badge === 'AUTORIZADA' && (
        <div className="rounded-xl border border-acid-500 bg-acid-300/30 px-4 py-3 text-sm text-cobalt-900 flex gap-2">
          <Icon name="check" className="w-5 h-5 shrink-0" />
          <span><b>Servicio autorizado para programación.</b> La ejecución operativa corresponde al personal técnico competente conforme a etiqueta y procedimientos autorizados.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div className="space-y-5">
          {/* Servicio */}
          <Card className="p-5">
            <h3 className="font-bold text-cobalt-900 mb-3">Descripción del servicio</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2 text-sm">
              <Info label="Producto" value={quote.lots[0]?.productName ?? '—'} />
              <Info label="Categoría" value={quote.productCategory === 'MADERA' ? 'Madera' : 'Grano / semilla'} />
              <Info label="Cantidad" value={`${NUM(quote.tons)} t · ${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(quote.m3)} m³`} />
              <Info label="Medición" value={quote.measurementMethod === 'ASISTIDA' ? `Asistida por cámara ±${quote.measurementConfidence ?? 12} %` : 'Captura manual'} />
              <Info label="Instalación" value={`${quote.facilityType ?? '—'} × ${quote.facilityCount}`} />
              <Info label="Unidad de cotización" value={UNIT_LABELS[quote.quoteUnit] ?? quote.quoteUnit} />
              <Info label="Hermeticidad" value={HERMETICITY_OPTIONS.find((h) => h.value === quote.hermeticity)?.label ?? 'Sin evaluar'} />
              <Info label="Servicio" value={quote.serviceType ?? '—'} />
              <Info label="Frecuencia" value={quote.frequency ?? '—'} />
              <Info label="Vendedor" value={quote.user?.name ?? '—'} />
            </div>
            {quote.pests.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 mb-1.5">Plagas objetivo</p>
                <div className="flex flex-wrap gap-1.5">
                  {quote.pests.map((p, i) => (
                    <Badge key={i} className="bg-cobalt-50 text-cobalt-800 border border-cobalt-100">
                      {p.commonName}{p.scientificName ? ` · ${p.scientificName}` : ''} · {p.idLevel}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Económica */}
          <Card className="p-5">
            <h3 className="font-bold text-cobalt-900 mb-3">Propuesta económica</h3>
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full text-sm min-w-[340px]">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                    <th className="py-2 font-semibold">Concepto</th>
                    <th className="py-2 font-semibold text-right">Cant.</th>
                    <th className="py-2 font-semibold">Unidad</th>
                    <th className="py-2 font-semibold text-right">P. unitario</th>
                    <th className="py-2 font-semibold text-right">Importe</th>
                  </tr>
                </thead>
              <tbody>
                {quote.lines.map((l, i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="py-2 text-slate-700">{l.concept}</td>
                    <td className="py-2 text-right tabular-nums">{NUM(l.quantity, l.quantity % 1 ? 2 : 0)}</td>
                    <td className="py-2 text-slate-500 text-xs">{l.unit}</td>
                    <td className="py-2 text-right tabular-nums">{MONEY(l.unitPrice)}</td>
                    <td className="py-2 text-right tabular-nums font-semibold">{MONEY(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
            <div className="mt-3 ml-auto max-w-xs space-y-1 text-sm">
              <Line label="Subtotal" value={MONEY(quote.subtotal)} />
              {quote.discount > 0 && <Line label={`Descuento${quote.discountReason ? ` (${quote.discountReason})` : ''}`} value={`- ${MONEY(quote.discount)}`} red />}
              <Line label={`IVA ${NUM(quote.ivaRate)}%`} value={MONEY(quote.ivaAmount)} />
              <div className="flex justify-between border-t-2 border-cobalt-600 pt-1.5 text-base font-bold">
                <span className="text-cobalt-900">Total</span>
                <span className="text-cobalt-600 tabular-nums">{MONEY(quote.total)}</span>
              </div>
            </div>
          </Card>

          {/* Notas técnicas */}
          {(quote.technicalNotes || quote.observations) && (
            <Card className="p-5">
              <h3 className="font-bold text-cobalt-900 mb-2">Notas y observaciones</h3>
              {quote.technicalNotes && <p className="text-sm text-slate-600 whitespace-pre-wrap leading-relaxed">{quote.technicalNotes}</p>}
              {quote.observations && <p className="text-sm text-slate-500 whitespace-pre-wrap leading-relaxed mt-2">{quote.observations}</p>}
            </Card>
          )}

          {/* Evaluación técnica */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-cobalt-900">GRAIN TECHNICAL ASSESSMENT</h3>
              {assessmentStatus && <Badge className={assessmentStatus.cls}>{assessmentStatus.label}</Badge>}
            </div>
            {!quote.assessment && <p className="text-sm text-slate-500">Sin evaluación técnica registrada. El vendedor puede solicitarla al guardar la cotización.</p>}
            {quote.assessment && (
              <>
                {JSON.parse(quote.assessment.missing || '[]').length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {JSON.parse(quote.assessment.missing as string).map((m: string) => <Badge key={m} className="bg-amber-100 text-amber-800">○ {m}</Badge>)}
                  </div>
                )}
                {quote.assessment.validatedAt && (
                  <p className="text-[12px] text-emerald-700">Validada por supervisor el {fmtDateTime(quote.assessment.validatedAt)}</p>
                )}
                <Link href={`/evaluaciones/${quote.id}`} className="inline-flex items-center gap-1.5 mt-2 text-sm font-semibold text-cobalt-600 hover:underline">
                  Abrir módulo de evaluación <Icon name="clipboard" className="w-4 h-4" />
                </Link>
              </>
            )}
          </Card>

          {/* Seguimiento comercial */}
          <Card className="p-5">
            <h3 className="font-bold text-cobalt-900 mb-3">Seguimiento comercial</h3>
            {quote.followUps.length > 0 && (
              <div className="space-y-2 mb-4">
                {quote.followUps.map((f) => (
                  <div key={f.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-semibold text-cobalt-800">{f.negotiationState ?? 'Registro'} — {fmtDate(f.date)} {f.responsible ? `· ${f.responsible}` : ''}</p>
                      {f.closeProbability != null && <Badge className="bg-acid-300 text-cobalt-950">{f.closeProbability}% cierre</Badge>}
                    </div>
                    {f.notes && <p className="text-slate-600 mt-1">{f.notes}</p>}
                    {f.rejectionReason && <p className="text-red-600 mt-1">Motivo de rechazo: {f.rejectionReason}</p>}
                    {f.nextCall && <p className="text-slate-500 text-xs mt-1">Próxima llamada: {fmtDate(f.nextCall)}</p>}
                  </div>
                ))}
              </div>
            )}
            {canWrite && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <Field label="Próxima llamada"><Input type="date" value={fuForm.nextCall} onChange={(e) => setFuForm({ ...fuForm, nextCall: e.target.value })} /></Field>
                <Field label="Responsable"><Input value={fuForm.responsible} onChange={(e) => setFuForm({ ...fuForm, responsible: e.target.value })} placeholder={quote.user?.name} /></Field>
                <Field label="Estado de negociación">
                  <Select value={fuForm.negotiationState} onChange={(e) => setFuForm({ ...fuForm, negotiationState: e.target.value })}>
                    {['En negociación', 'Esperando respuesta', 'Comparando proveedores', 'Programado', 'Cerrado'].map((s) => <option key={s}>{s}</option>)}
                  </Select>
                </Field>
                <Field label="Probabilidad de cierre (%)"><Input type="number" min={0} max={100} value={fuForm.closeProbability} onChange={(e) => setFuForm({ ...fuForm, closeProbability: Number(e.target.value) })} /></Field>
                <Field label="Observaciones" className="md:col-span-2"><Textarea rows={2} value={fuForm.notes} onChange={(e) => setFuForm({ ...fuForm, notes: e.target.value })} /></Field>
                <Button variant="primary" onClick={addFollowUp}><Icon name="plus" className="w-4 h-4" />Agregar</Button>
              </div>
            )}
          </Card>
        </div>

        {/* Columna derecha */}
        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Estado y flujo</h3>
            {canWrite && (STATUS_FLOW[quote.status]?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {STATUS_FLOW[quote.status].map((s) => (
                  <button key={s} onClick={() => changeStatus(s)}
                    className="rounded-full border border-cobalt-200 bg-cobalt-50 px-2.5 py-1 text-[11px] font-semibold text-cobalt-700 hover:bg-cobalt-100">
                    → {STATUS_META[s]?.label ?? s}
                  </button>
                ))}
              </div>
            )}
            <div className="text-[12px] text-slate-500 space-y-1">
              <p>Creada: {fmtDateTime(quote.createdAt)}</p>
              <p>Última actualización: {fmtDateTime(quote.updatedAt)}</p>
              {quote.validations?.length > 0 && quote.validations.map((v) => (
                <p key={v.id} className={v.approved ? 'text-emerald-700' : 'text-red-600'}>
                  {v.approved ? 'Validación aprobada' : 'Rechazo técnico'} · {v.user?.name} · {fmtDateTime(v.createdAt)}
                </p>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-cobalt-900 text-sm">Expediente digital</h3>
              {exp && <Badge className="bg-acid-300 text-cobalt-950">QR activo</Badge>}
            </div>
            {exp ? (
              <>
                <div className="flex gap-3">
                  <img src={exp.qr} alt="Código QR del expediente digital" className="h-24 w-24 shrink-0 rounded-lg border border-cobalt-100 bg-white" />
                  <div className="min-w-0 flex-1 text-[12px] text-slate-500 space-y-1.5">
                    <p className="text-slate-600">El cliente escanea este código (o abre el enlace) para ver estado, bitácora de avance y descargar la propuesta, sin iniciar sesión.</p>
                    <p className="truncate font-mono text-[11px] text-cobalt-600" title={exp.url}>{exp.url}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Button variant="outline" size="sm" onClick={copyExpediente}><Icon name="dup" className="w-4 h-4" />{copied ? 'Copiado' : 'Copiar enlace'}</Button>
                      <a href={exp.url} target="_blank" rel="noreferrer"><Button variant="ghost" size="sm"><Icon name="eye" className="w-4 h-4" />Abrir</Button></a>
                    </div>
                  </div>
                </div>
                {exp.events.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-2 space-y-1">
                    {exp.events.slice(0, 3).map((ev) => (
                      <p key={ev.id} className="text-[12px] text-slate-500"><span className="font-semibold text-cobalt-800">{ev.title}</span> · {fmtDateTime(ev.createdAt)}</p>
                    ))}
                  </div>
                )}
                {canWrite && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <Textarea rows={2} placeholder="Nota para el expediente del cliente (visible al escanear el QR)…" value={expNote} onChange={(e) => setExpNote(e.target.value)} />
                    <Button variant="primary" size="sm" className="mt-2 w-full" onClick={addExpedienteNote}><Icon name="plus" className="w-4 h-4" />Publicar nota en el expediente</Button>
                  </div>
                )}
              </>
            ) : (
              <p className="text-[12px] text-slate-400 sg-pulse">Generando expediente digital…</p>
            )}
          </Card>

          {aceptada && (
            <Card className={`p-4 ${program ? 'border-acid-400 bg-acid-300/20' : 'border-cobalt-200'}`}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-cobalt-900 text-sm">Programa anual de conservación</h3>
                {program && <Badge className="bg-acid-300 text-cobalt-950">Contrato marco</Badge>}
              </div>
              {program === undefined ? (
                <p className="text-[12px] text-slate-400 sg-pulse">Consultando programa…</p>
              ) : program ? (
                <>
                  <div className="text-[12px] text-slate-600 space-y-1 mb-3">
                    <p><b className="text-cobalt-800">{program.code}</b> · cada {program.cycleDays} días · ciclo {program.currentSeq} de {program.totalCycles}</p>
                    <p>Próxima re-aplicación: <b>{program.nextDue ? fmtDate(program.nextDue) : 'programa completado'}</b></p>
                    <p>Precio bloqueado {MONEY(program.lockedTotal)} / ciclo · proyección 12 meses {MONEY(program.projectedAnnual)}</p>
                  </div>
                  <Link href={`/programas/${program.id}`}><Button variant="primary" size="sm" className="w-full"><Icon name="history" className="w-4 h-4" />Abrir programa anual</Button></Link>
                </>
              ) : (
                <>
                  <p className="text-[12px] text-slate-500 mb-3">
                    Convierte esta venta en contrato marco: ciclos de re-aplicación cada 60–90 días según producto y plaga,
                    borrador automático de la siguiente cotización a precio bloqueado y alertas de protección residual.
                  </p>
                  {canWrite && (
                    <Button variant="primary" size="sm" className="w-full" onClick={generateProgram} disabled={programBusy}>
                      <Icon name="plus" className="w-4 h-4" />{programBusy ? 'Generando…' : 'Generar programa anual'}
                    </Button>
                  )}
                </>
              )}
            </Card>
          )}

          {(quote.total > 0) && (
            <Card className="p-4 border-cobalt-200 bg-cobalt-50/50">
              <h3 className="font-bold text-cobalt-900 text-sm mb-2">Rentabilidad (interno)</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div><p className="text-[10px] text-slate-500 font-semibold uppercase">Costo</p><p className="text-sm font-bold text-cobalt-900">{MONEY(prof.cost)}</p></div>
                <div><p className="text-[10px] text-slate-500 font-semibold uppercase">Utilidad</p><p className="text-sm font-bold text-cobalt-900">{MONEY(prof.profit)}</p></div>
                <div><p className="text-[10px] text-slate-500 font-semibold uppercase">Margen</p><p className="text-sm font-bold text-cobalt-600">{NUM(prof.margin, 1)}%</p></div>
              </div>
            </Card>
          )}

          <Card className="p-4">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Asesor comercial</h3>
            <div className="text-[13px] text-slate-600 space-y-0.5">
              <p className="font-semibold text-cobalt-800">{quote.user.name}</p>
              {quote.user.title && <p>{quote.user.title}</p>}
              {quote.user.phone && <p>Tel. {quote.user.phone}</p>}
              <p>{quote.user.email}</p>
              {quote.user.zone && <p>Zona: {quote.user.zone}</p>}
              {quote.user.certification && <p>Credencial: {quote.user.certification}</p>}
              {!quote.user.title && !quote.user.phone && !quote.user.certification && (
                <p className="text-[12px] text-amber-800 border border-amber-200 bg-amber-50 rounded-md px-2 py-1.5 mt-1">
                  Perfil incompleto — captura tus datos reales en <Link href="/perfil" className="inline-flex items-center min-h-[44px] underline font-semibold">Mi perfil</Link> para imprimirlos en la propuesta.
                </p>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Cliente</h3>
            <div className="text-[13px] text-slate-600 space-y-0.5">
              <p className="font-semibold text-cobalt-800">{quote.client.name}</p>
              <p>{quote.client.razonSocial ?? ''}</p>
              <p>RFC {quote.client.rfc ?? '—'}</p>
              <p>{quote.client.address ?? ''}</p>
              <p>{quote.client.city ?? ''} {quote.client.state ?? ''}</p>
              <p>{quote.client.phone ?? ''} · {quote.client.email ?? ''}</p>
              <p>Contacto: {quote.client.contact ?? '—'}</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold text-slate-400 uppercase">{label}</p>
      <p className="text-slate-700">{value}</p>
    </div>
  );
}

function Line({ label, value, red }: { label: string; value: string; red?: boolean }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span className="text-[13px]">{label}</span>
      <span className={`tabular-nums ${red ? 'text-red-600' : ''}`}>{value}</span>
    </div>
  );
}
