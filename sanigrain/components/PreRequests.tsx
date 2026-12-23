'use client';

// SANIGRAIN MX — Pipeline de pre-solicitudes (idea #2: bot con visión como generador de demanda)
// NUEVA → CONTACTADA → CONVERTIDA (borrador de cotización) | DESCARTADA.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, Card, Icon, Input, Modal } from '@/components/ui';

interface PreRequestRow {
  id: string;
  code: string;
  source: string;
  pestGroup: string;
  pestLabel: string;
  urgency: string;
  confidence: string;
  context?: string | null;
  summary?: string | null;
  notes?: string | null;
  location?: string | null;
  lat?: number | null;
  lng?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  status: string;
  discardReason?: string | null;
  quoteId?: string | null;
  quote?: { folio: string } | null;
  handledBy?: { name: string } | null;
  createdAt: string;
  hasPhoto: boolean;
}

interface PreRequestFull extends PreRequestRow { photo?: string | null }

const GROUP_LABELS: Record<string, string> = {
  COLEOPTERA: 'Coleoptera',
  LEPIDOPTERA: 'Lepidoptera',
  HONGOS: 'Hongos / moho',
  ACAROS: 'Ácaros',
  ROEDOR: 'Roedores',
  SIN_EVIDENCIA: 'Sin evidencia',
  INDETERMINADO: 'Indeterminado',
};

const URGENCY_STYLE: Record<string, string> = {
  ALTA: 'bg-red-100 text-red-800',
  MEDIA: 'bg-amber-100 text-amber-800',
  BAJA: 'bg-slate-100 text-slate-600',
};

const STATUS_META: Record<string, { label: string; style: string }> = {
  NUEVA: { label: 'Nueva', style: 'bg-acid-300 text-cobalt-950' },
  CONTACTADA: { label: 'Contactada', style: 'bg-cobalt-100 text-cobalt-800' },
  CONVERTIDA: { label: 'Convertida', style: 'bg-cobalt-600 text-white' },
  DESCARTADA: { label: 'Descartada', style: 'bg-slate-100 text-slate-500' },
};

const FILTERS = ['TODAS', 'NUEVA', 'CONTACTADA', 'CONVERTIDA', 'DESCARTADA'] as const;

export function PreRequests({ canWrite }: { canWrite: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<PreRequestRow[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('TODAS');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<PreRequestFull | null>(null);
  const [discardRow, setDiscardRow] = useState<PreRequestRow | null>(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/pre-requests');
      const data = await res.json();
      setItems(data.preRequests ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function openDetail(row: PreRequestRow) {
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/pre-requests/${row.id}`);
      const data = await res.json();
      setDetail(data.preRequest ?? null);
    } finally {
      setBusyId(null);
    }
  }

  async function setStatus(row: PreRequestRow, status: string, discardReason?: string) {
    setBusyId(row.id);
    setError('');
    try {
      const res = await fetch(`/api/pre-requests/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, discardReason }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? 'No se pudo actualizar');
      else await load();
    } finally {
      setBusyId(null);
      setDiscardRow(null);
      setReason('');
    }
  }

  async function convert(row: PreRequestRow) {
    setBusyId(row.id);
    setError('');
    try {
      const res = await fetch(`/api/pre-requests/${row.id}/convert`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        if (data.quoteId) router.push(`/cotizador/${data.quoteId}`); // ya convertida: lleva al borrador
        else setError(data.error ?? 'No se pudo convertir');
        return;
      }
      router.push(`/cotizador/${data.quote.id}`);
    } finally {
      setBusyId(null);
    }
  }

  const shown = filter === 'TODAS' ? items : items.filter((i) => i.status === filter);
  const counts = Object.fromEntries(
    ['NUEVA', 'CONTACTADA', 'CONVERTIDA', 'DESCARTADA'].map((s) => [s, items.filter((i) => i.status === s).length]),
  ) as Record<string, number>;

  const fmtDate = (iso: string) => new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

  return (
    <div>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
        <div>
          <h1 className="text-xl font-bold text-cobalt-900 flex items-center gap-2">
            <Icon name="bug" className="w-6 h-6 text-cobalt-600" /> Pre-solicitudes
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Demanda capturada por el triage visual de SANIGRAIN BOT. El triage es preliminar: nunca identifica especie ni define tratamiento; la inspección técnica confirma.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}><Icon name="history" className="w-4 h-4" /> Actualizar</Button>
      </div>

      {/* Contadores */}
      <div className="flex flex-wrap gap-2 my-4">
        {FILTERS.map((f) => {
          const key = f === 'TODAS' ? null : f;
          const n = f === 'TODAS' ? items.length : counts[f] ?? 0;
          return (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                filter === f ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'
              }`}>
              {f === 'TODAS' ? 'Todas' : STATUS_META[f].label} · {n}
            </button>
          );
        })}
      </div>

      {error && <p className="mb-3 text-[12px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {loading ? (
        <p className="text-sm text-slate-400">Cargando pre-solicitudes…</p>
      ) : shown.length === 0 ? (
        <Card className="p-8 text-center">
          <Icon name="bot" className="w-10 h-10 text-cobalt-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-cobalt-900">Sin pre-solicitudes {filter !== 'TODAS' ? `en estado ${STATUS_META[filter]?.label ?? filter}` : 'por ahora'}</p>
          <p className="text-[12px] text-slate-500 mt-1 max-w-md mx-auto">
            Cuando alguien envíe una foto al SANIGRAIN BOT y genere la pre-solicitud, aparecerá aquí con su triage, ubicación y contacto.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {shown.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex flex-wrap items-start gap-3">
                {/* Miniatura / icono */}
                {r.hasPhoto ? (
                  <button onClick={() => openDetail(r)} className="shrink-0 rounded-lg overflow-hidden border border-slate-200 hover:border-cobalt-500" title="Ver foto del triage">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <MiniThumb id={r.id} />
                  </button>
                ) : (
                  <span className="w-12 h-12 rounded-lg bg-cobalt-50 border border-slate-200 flex items-center justify-center shrink-0">
                    <Icon name="bug" className="w-5 h-5 text-cobalt-400" />
                  </span>
                )}

                <div className="flex-1 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-cobalt-900 text-sm">{r.code}</span>
                    <Badge className={STATUS_META[r.status]?.style ?? 'bg-slate-100'}>{STATUS_META[r.status]?.label ?? r.status}</Badge>
                    <span className="rounded-full bg-cobalt-50 border border-cobalt-200 text-cobalt-800 text-[10px] font-bold px-2 py-0.5">{GROUP_LABELS[r.pestGroup] ?? r.pestGroup}</span>
                    <span className={`rounded-full text-[10px] font-bold px-2 py-0.5 ${URGENCY_STYLE[r.urgency] ?? URGENCY_STYLE.MEDIA}`}>Urgencia {r.urgency}</span>
                    <span className="rounded-full bg-white border border-slate-200 text-slate-400 text-[10px] font-semibold px-2 py-0.5">triage {r.confidence.toLowerCase()} · {r.source === 'BOT' ? 'bot' : 'manual'}</span>
                  </div>
                  <p className="text-[13px] text-slate-700 mt-1">{r.pestLabel}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-500 mt-1">
                    <span className="inline-flex items-center gap-1"><Icon name="history" className="w-3 h-3" />{fmtDate(r.createdAt)}</span>
                    {r.location && <span className="inline-flex items-center gap-1"><Icon name="pin" className="w-3 h-3" />{r.location}{r.lat != null && <span className="text-slate-400"> ({r.lat}, {r.lng})</span>}</span>}
                    {r.contactName && <span className="inline-flex items-center gap-1"><Icon name="users" className="w-3 h-3" />{r.contactName}{r.contactPhone ? ` · ${r.contactPhone}` : ''}</span>}
                    {r.quote && <span className="inline-flex items-center gap-1 font-semibold text-cobalt-700"><Icon name="quote" className="w-3 h-3" />{r.quote.folio}</span>}
                    {r.handledBy && <span className="inline-flex items-center gap-1"><Icon name="eye" className="w-3 h-3" />{r.handledBy.name}</span>}
                    {r.discardReason && <span className="text-slate-400">Motivo descarte: {r.discardReason}</span>}
                  </div>
                </div>

                {/* Acciones */}
                <div className="flex flex-wrap gap-1.5 items-start">
                  <Button variant="ghost" size="sm" disabled={busyId === r.id} onClick={() => openDetail(r)}>
                    <Icon name="eye" className="w-4 h-4" /> Ver
                  </Button>
                  {canWrite && r.status === 'NUEVA' && (
                    <Button variant="outline" size="sm" disabled={busyId === r.id} onClick={() => setStatus(r, 'CONTACTADA')}>
                      <Icon name="phone" className="w-4 h-4" /> Contactar
                    </Button>
                  )}
                  {canWrite && (r.status === 'NUEVA' || r.status === 'CONTACTADA') && (
                    <>
                      <Button variant="accent" size="sm" disabled={busyId === r.id} onClick={() => convert(r)}>
                        <Icon name="quote" className="w-4 h-4" /> Convertir
                      </Button>
                      <Button variant="ghost" size="sm" disabled={busyId === r.id} onClick={() => setDiscardRow(r)}>
                        <Icon name="trash" className="w-4 h-4" /> Descartar
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal de detalle con foto */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={`Pre-solicitud ${detail?.code ?? ''}`} wide>
        {detail && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge className={STATUS_META[detail.status]?.style ?? 'bg-slate-100'}>{STATUS_META[detail.status]?.label ?? detail.status}</Badge>
              <Badge className="bg-cobalt-50 text-cobalt-800 border border-cobalt-200">{GROUP_LABELS[detail.pestGroup] ?? detail.pestGroup}</Badge>
              <Badge className={URGENCY_STYLE[detail.urgency] ?? URGENCY_STYLE.MEDIA}>Urgencia {detail.urgency}</Badge>
              <Badge className="bg-white border border-slate-200 text-slate-500">confianza {detail.confidence}</Badge>
            </div>
            {detail.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={detail.photo} alt={`Foto del triage ${detail.code}`} className="rounded-xl border border-slate-200 max-h-80 w-auto" />
            ) : (
              <p className="text-[12px] text-slate-400 bg-slate-50 rounded-lg px-3 py-2">Sin foto adjunta (pre-solicitud manual o sin imagen).</p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
              <p><b className="text-cobalt-900">Triage:</b> {detail.pestLabel}</p>
              {detail.context && <p><b className="text-cobalt-900">Contexto aparente:</b> {detail.context}</p>}
              {detail.summary && <p className="md:col-span-2"><b className="text-cobalt-900">Resumen del bot:</b> {detail.summary}</p>}
              {detail.notes && <p className="md:col-span-2"><b className="text-cobalt-900">Nota del usuario:</b> {detail.notes}</p>}
              {detail.location && <p><b className="text-cobalt-900">Ubicación:</b> {detail.location}{detail.lat != null && ` (${detail.lat}, ${detail.lng})`}</p>}
              {(detail.contactName || detail.contactPhone) && (
                <p><b className="text-cobalt-900">Contacto:</b> {[detail.contactName, detail.contactPhone].filter(Boolean).join(' · ')}</p>
              )}
            </div>
            <p className="text-[11px] text-slate-400 border-t border-slate-100 pt-2">
              Triage preliminar generado por SANIGRAIN BOT — no es identificación de especie ni autorización de tratamiento. La evaluación técnica en sitio (GRAIN TECHNICAL ASSESSMENT) confirma el diagnóstico y la viabilidad.
            </p>
          </div>
        )}
      </Modal>

      {/* Modal de descarte */}
      <Modal open={!!discardRow} onClose={() => setDiscardRow(null)} title={`Descartar ${discardRow?.code ?? ''}`}>
        <p className="text-sm text-slate-600 mb-3">Registra el motivo para la bitácora comercial.</p>
        <Input placeholder="Motivo (ej. sin respuesta del contacto, fuera de zona…)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2 mt-3">
          <Button variant="ghost" onClick={() => setDiscardRow(null)}>Cancelar</Button>
          <Button variant="danger" disabled={!reason.trim() || busyId === discardRow?.id} onClick={() => discardRow && setStatus(discardRow, 'DESCARTADA', reason)}>
            Descartar
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/* Miniatura ligera: la lista no trae la foto; se carga en background por fila */
function MiniThumb({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/pre-requests/${id}`)
      .then((r) => r.json())
      .then((d) => { if (alive && d.preRequest?.photo) setSrc(d.preRequest.photo); })
      .catch(() => {});
    return () => { alive = false; };
  }, [id]);
  if (!src) return <span className="w-12 h-12 bg-cobalt-50 flex items-center justify-center block"><Icon name="camera" className="w-5 h-5 text-cobalt-300" /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Miniatura de la foto del triage" className="w-12 h-12 object-cover" />;
}
