'use client';

// SANIGRAIN MX — Asistente de medición de bodega con el celular (Alternativa 1)
// Flujo guiado: elegir geometría → por cada dimensión: foto (cámara o subir) →
// calibrar con línea de referencia de longitud conocida → dibujar línea a medir →
// metros estimados. Alternativa sin foto: captura manual (banda de confianza mayor).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Input, Badge, Field, Icon } from '@/components/ui';
import {
  DIM_LABELS, MEASURE_SHAPES, REFERENCE_PRESETS, computeMeasureVolume, confidenceFor, formatRange,
  type MeasureData, type MeasureDim, type MeasureDimKey, type MeasureShape,
} from '@/lib/measurement';

type Pt = { x: number; y: number }; // coordenadas en % del contenedor
type Line = { p1: Pt; p2: Pt } | null;

interface MeasureAssistantProps {
  open: boolean;
  onClose: () => void;
  initial: MeasureData | null;
  onApply: (data: MeasureData) => void;
}

export function MeasureAssistant({ open, onClose, initial, onApply }: MeasureAssistantProps) {
  const [shape, setShape] = useState<MeasureShape | null>(null);
  const [dims, setDims] = useState<Partial<Record<MeasureDimKey, MeasureDim>>>({});
  const [stepIdx, setStepIdx] = useState(0); // 0 = geometría; 1..n = dimensiones; n+1 = resumen
  const [camError, setCamError] = useState('');

  const shapeCfg = MEASURE_SHAPES.find((s) => s.key === shape) ?? null;
  const dimKeys = shapeCfg?.dims ?? [];
  const isSummary = stepIdx > dimKeys.length;
  const currentKey = stepIdx > 0 && stepIdx <= dimKeys.length ? dimKeys[stepIdx - 1] : null;

  // Reinicia el asistente cada vez que se abre (con datos previos si existen)
  useEffect(() => {
    if (!open) return;
    if (initial && initial.dims && Object.keys(initial.dims).length > 0) {
      setShape(initial.shape);
      setDims(initial.dims);
      setStepIdx(initial.dims ? (MEASURE_SHAPES.find((s) => s.key === initial.shape)?.dims.length ?? 0) + 1 : 0);
    } else {
      setShape(null);
      setDims({});
      setStepIdx(0);
    }
    setCamError('');
  }, [open, initial]);

  function pickShape(s: MeasureShape) {
    setShape(s);
    setDims({});
    setStepIdx(1);
  }

  function commitDim(key: MeasureDimKey, dim: MeasureDim | undefined) {
    setDims((p) => ({ ...p, [key]: dim }));
    setStepIdx((i) => i + 1);
  }

  function apply() {
    if (!shape) return;
    const filled: Partial<Record<MeasureDimKey, MeasureDim>> = {};
    for (const k of (MEASURE_SHAPES.find((s) => s.key === shape)?.dims ?? [])) {
      const d = dims[k];
      if (d && d.value > 0) filled[k] = d;
    }
    const { volume, formula } = computeMeasureVolume(shape, filled);
    if (volume <= 0) return;
    const confidence = confidenceFor(filled);
    onApply({
      shape, dims: filled, volumeM3: Math.round(volume * 100) / 100, formula, confidence, appliedAt: new Date().toISOString(),
    });
    onClose();
  }

  if (!open) return null;

  return (
    <ModalShell onClose={onClose} title="Medición con el celular">
      {/* Indicador de progreso */}
      {shape && !isSummary && (
        <div className="flex items-center gap-1.5 mb-4">
          {dimKeys.map((k, i) => (
            <span key={k} className={`h-1.5 flex-1 rounded-full ${i + 1 < stepIdx ? 'bg-acid-400' : i + 1 === stepIdx ? 'bg-cobalt-600' : 'bg-slate-200'}`} />
          ))}
          <span className="h-1.5 w-8 rounded-full bg-slate-200" />
        </div>
      )}

      {stepIdx === 0 && (
        <div>
          <h4 className="font-bold text-cobalt-900 mb-1">¿Cómo está almacenado el producto?</h4>
          <p className="text-sm text-slate-500 mb-4">La geometría define qué dimensiones medir y la fórmula del volumen.</p>
          <div className="space-y-2">
            {MEASURE_SHAPES.map((s) => (
              <button key={s.key} onClick={() => pickShape(s.key)}
                className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 hover:border-cobalt-500 hover:bg-cobalt-50 transition-colors">
                <p className="text-sm font-bold text-cobalt-900">{s.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">Mides: {s.dims.map((d) => DIM_LABELS[d]).join(', ')} · {s.formula}</p>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-4">
            El asistente nunca asume densidades ni volúmenes universales: cada valor proviene de una medición sobre foto calibrada o de una captura manual declarada.
          </p>
        </div>
      )}

      {currentKey && (
        <DimStep
          key={`${shape}-${currentKey}`}
          dimKey={currentKey}
          saved={dims[currentKey]}
          camError={camError}
          setCamError={setCamError}
          onBack={() => setStepIdx((i) => Math.max(0, i - 1))}
          onConfirm={(d) => commitDim(currentKey, d)}
        />
      )}

      {isSummary && shape && (
        <SummaryStep
          shape={shape}
          dims={dims}
          onBack={() => setStepIdx(dimKeys.length)}
          onRestart={() => { setShape(null); setDims({}); setStepIdx(0); }}
          onApply={apply}
        />
      )}
    </ModalShell>
  );
}

/* ---------- Capa del modal ---------- */
function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cobalt-950/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto sg-fade-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl z-10">
          <h3 className="font-bold text-cobalt-900 flex items-center gap-2"><Icon name="scale" className="w-5 h-5 text-cobalt-600" />{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><Icon name="close" className="w-5 h-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Paso por dimensión ---------- */
function DimStep({ dimKey, saved, onConfirm, onBack, camError, setCamError }: {
  dimKey: MeasureDimKey;
  saved?: MeasureDim;
  onConfirm: (d: MeasureDim | undefined) => void;
  onBack: () => void;
  camError: string;
  setCamError: (s: string) => void;
}) {
  // Estado local del paso: foto, líneas y calibración
  const [photo, setPhoto] = useState<string | null>(saved?.photo ?? null);
  const [refLine, setRefLine] = useState<Line>(null);
  const [refM, setRefM] = useState<string>(saved?.refM ? String(saved.refM) : '');
  const [measureLine, setMeasureLine] = useState<Line>(null);
  const [manualM, setManualM] = useState<string>(saved && saved.source === 'MANUAL' ? String(saved.value) : '');
  const [liveMeters, setLiveMeters] = useState<number>(saved && saved.source === 'FOTO' ? saved.value : 0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [camOpen, setCamOpen] = useState(false);

  // Detiene la cámara al desmontar / salir
  const stopCam = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOpen(false);
  }, []);
  useEffect(() => () => stopCam(), [stopCam]);

  async function startCam() {
    setCamError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCamOpen(true);
      // espera al siguiente tick para que el video exista
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => { /* autoplay silencioso */ });
        }
      }, 50);
    } catch {
      setCamError('No se pudo acceder a la cámara en este dispositivo. Usa «Subir / capturar foto» o la captura manual.');
    }
  }

  async function shoot() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    setPhoto(compressToDataUrl(v, v.videoWidth, v.videoHeight));
    stopCam();
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setPhoto(compressToDataUrl(img, img.naturalWidth, img.naturalHeight));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  }

  const refMNum = Number(refM) || 0;
  const canConfirmPhoto = liveMeters > 0;
  const canConfirmManual = Number(manualM) > 0;
  const value = canConfirmPhoto ? liveMeters : Number(manualM) || 0;
  const source: 'FOTO' | 'MANUAL' = canConfirmPhoto ? 'FOTO' : 'MANUAL';

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h4 className="font-bold text-cobalt-900">{DIM_LABELS[dimKey]}</h4>
        {saved && saved.value > 0 && <Badge className="bg-acid-300 text-cobalt-950">medido: {saved.value} m · {saved.source === 'FOTO' ? 'foto calibrada' : 'manual'}</Badge>}
      </div>
      <p className="text-sm text-slate-500 mb-4">Toma la foto desde un punto donde la dimensión sea visible. Calibra con un objeto de tamaño conocido y dibuja la línea sobre lo que mides.</p>

      {camError && <p className="mb-3 text-[12px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{camError}</p>}

      {/* Cámara en vivo */}
      {camOpen && (
        <div className="mb-4 rounded-xl overflow-hidden border border-slate-200 bg-black">
          <video ref={videoRef} playsInline muted className="w-full max-h-[320px] object-contain" />
          <div className="flex gap-2 p-3 bg-slate-900">
            <Button variant="accent" size="sm" onClick={shoot}><Icon name="scale" className="w-4 h-4" />Tomar foto</Button>
            <Button variant="outline" size="sm" onClick={stopCam}>Cancelar</Button>
          </div>
        </div>
      )}

      {/* Captura / carga */}
      <div className="flex flex-wrap gap-2 mb-4">
        <Button variant="primary" size="sm" onClick={startCam}><Icon name="phone" className="w-4 h-4" />Abrir cámara</Button>
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Icon name="plus" className="w-4 h-4" />Subir / capturar foto</Button>
        {photo && <Button variant="ghost" size="sm" onClick={() => { setPhoto(null); setRefLine(null); setMeasureLine(null); setLiveMeters(0); }}>Quitar foto</Button>}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      </div>

      {photo && (
        <MeasureCanvas
          photo={photo}
          refLine={refLine} setRefLine={setRefLine}
          measureLine={measureLine} setMeasureLine={setMeasureLine}
          refLocked={refMNum > 0}
          onMeters={setLiveMeters}
          refM={refMNum}
        />
      )}

      {photo ? (
        <Card className="p-4 mt-4 border-cobalt-100 bg-cobalt-50/60">
          <p className="text-sm font-bold text-cobalt-900 mb-2">1 · Calibra la referencia (línea verde)</p>
          <p className="text-[12px] text-slate-600 mb-2">Dibuja la línea verde sobre un objeto cuya longitud real conozcas y escribe sus metros.</p>
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {REFERENCE_PRESETS.map((p) => (
              <button key={p.label} onClick={() => setRefM(String(p.m))}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${Number(refM) === p.m ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-300 text-slate-600 hover:border-cobalt-400'}`}>
                {p.label} ({p.m} m)
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 items-end">
            <Field label="Longitud real de la referencia (m)">
              <Input type="number" min={0.01} step="0.01" value={refM} onChange={(e) => setRefM(e.target.value)} placeholder="3.0" />
            </Field>
            <p className="text-[12px] text-slate-600 pb-2">2 · Dibuja la línea azul sobre la dimensión a medir.</p>
          </div>
          <div className="flex items-center justify-between mt-3">
            <p className="text-sm font-bold text-cobalt-800">Medición: <span className="tabular-nums">{liveMeters > 0 ? `${liveMeters.toFixed(2)} m` : '—'}</span></p>
            <Button variant="primary" size="sm" disabled={!canConfirmPhoto} onClick={() => onConfirm({ value: Math.round(liveMeters * 100) / 100, source: 'FOTO', photo: photo ?? undefined, refM: refMNum || undefined })}>
              Confirmar medición
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-4 border-amber-200 bg-amber-50/60">
          <p className="text-sm font-bold text-amber-900 mb-2">Captura manual (sin foto)</p>
          <p className="text-[12px] text-slate-600 mb-3">Si ahora no puedes fotografiar la dimensión, escríbela a mano. El supervisor verá que esta dimensión no tiene respaldo fotográfico.</p>
          <div className="grid grid-cols-2 gap-3 items-end">
            <Field label={`${DIM_LABELS[dimKey]} (m)`}>
              <Input type="number" min={0} step="0.01" value={manualM} onChange={(e) => setManualM(e.target.value)} />
            </Field>
            <Button variant="outline" disabled={!canConfirmManual} onClick={() => onConfirm({ value: Math.round(Number(manualM) * 100) / 100, source: 'MANUAL' })}>
              Confirmar
            </Button>
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between mt-5">
        <Button variant="ghost" onClick={onBack}>← Volver</Button>
        {saved && saved.value > 0 && (
          <Button variant="outline" onClick={() => onConfirm(saved)}>Usar valor guardado ({saved.value} m) y continuar →</Button>
        )}
      </div>
      <p className="text-[11px] text-slate-400 mt-3">Valor en edición: {value > 0 ? `${value.toFixed(2)} m (${source === 'FOTO' ? 'foto calibrada' : 'manual'})` : 'sin confirmar'}</p>
    </div>
  );
}

/* ---------- Lienzo de medición (foto + líneas arrastrables) ---------- */
function MeasureCanvas({ photo, refLine, setRefLine, measureLine, setMeasureLine, refLocked, refM, onMeters }: {
  photo: string;
  refLine: Line; setRefLine: (l: Line) => void;
  measureLine: Line; setMeasureLine: (l: Line) => void;
  refLocked: boolean;
  refM: number;
  onMeters: (m: number) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragMode = useRef<'none' | 'ref' | 'measure' | 'ref-p1' | 'ref-p2' | 'm-p1' | 'm-p2'>('none');

  function pos(e: React.PointerEvent): Pt {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100)),
      y: Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100)),
    };
  }

  function down(e: React.PointerEvent) {
    const p = pos(e);
    if (!refLocked) { dragMode.current = 'ref'; setRefLine({ p1: p, p2: p }); }
    else { dragMode.current = 'measure'; setMeasureLine({ p1: p, p2: p }); }
    (e.target as Element).setPointerCapture?.(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (dragMode.current === 'none') return;
    const p = pos(e);
    if (dragMode.current === 'ref' && refLine) setRefLine({ p1: refLine.p1, p2: p });
    else if (dragMode.current === 'measure' && measureLine) setMeasureLine({ p1: measureLine.p1, p2: p });
  }
  function up() { dragMode.current = 'none'; }

  // Distancia en unidades consistentes (px del renderizado actual)
  function distPct(l: Line): number {
    if (!l || !wrapRef.current) return 0;
    const r = wrapRef.current.getBoundingClientRect();
    return Math.hypot(((l.p2.x - l.p1.x) / 100) * r.width, ((l.p2.y - l.p1.y) / 100) * r.height);
  }
  const refDist = distPct(refLine);
  const mDist = distPct(measureLine);
  const meters = refDist > 0 && mDist > 0 && refM > 0 ? (mDist / refDist) * refM : 0;

  useEffect(() => { onMeters(meters); }, [meters, onMeters]);

  const DragHandle = ({ line, which, color }: { line: Line; which: 'p1' | 'p2'; color: string }) => {
    if (!line) return null;
    const p = line[which];
    return (
      <div
        className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow cursor-move"
        style={{ left: `${p.x}%`, top: `${p.y}%`, background: color }}
        onPointerDown={(e) => {
          e.stopPropagation();
          dragMode.current = (line === refLine ? 'ref' : 'measure') === 'ref' ? (which === 'p1' ? 'ref-p1' : 'ref-p2') : (which === 'p1' ? 'm-p1' : 'm-p2');
          (e.target as Element).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const m = dragMode.current;
          if (!m.endsWith('p1') && !m.endsWith('p2')) return;
          const p2 = pos(e);
          const isRef = m.startsWith('ref');
          const key = m.endsWith('p1') ? 'p1' : 'p2';
          if (isRef && refLine) setRefLine({ ...refLine, [key]: p2 });
          else if (!isRef && measureLine) setMeasureLine({ ...measureLine, [key]: p2 });
        }}
        onPointerUp={up}
      />
    );
  };

  return (
    <div>
      <div ref={wrapRef} className="relative rounded-xl overflow-hidden border border-slate-300 select-none touch-none bg-slate-100"
        onPointerDown={down} onPointerMove={move} onPointerUp={up}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="Foto de la instalación para medición" className="w-full max-h-[380px] object-contain pointer-events-none" draggable={false} />
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {refLine && <line x1={`${refLine.p1.x}%`} y1={`${refLine.p1.y}%`} x2={`${refLine.p2.x}%`} y2={`${refLine.p2.y}%`} stroke="#a3e635" strokeWidth="2.5" strokeDasharray="7 4" />}
          {measureLine && <line x1={`${measureLine.p1.x}%`} y1={`${measureLine.p1.y}%`} x2={`${measureLine.p2.x}%`} y2={`${measureLine.p2.y}%`} stroke="#0047ab" strokeWidth="2.5" />}
        </svg>
        <DragHandle line={refLine} which="p1" color="#84cc16" />
        <DragHandle line={refLine} which="p2" color="#84cc16" />
        <DragHandle line={measureLine} which="p1" color="#0047ab" />
        <DragHandle line={measureLine} which="p2" color="#0047ab" />
        {!refLine && <p className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-cobalt-950/80 text-white text-[11px] font-semibold rounded-full px-3 py-1">Dibuja la línea de referencia (verde)</p>}
        {refLine && !refLocked && <p className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-cobalt-950/80 text-white text-[11px] font-semibold rounded-full px-3 py-1">Ahora escribe los metros reales de la referencia</p>}
        {refLocked && !measureLine && <p className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-acid-400 text-cobalt-950 text-[11px] font-bold rounded-full px-3 py-1">Dibuja la línea a medir (azul)</p>}
      </div>
      <div className="flex flex-wrap gap-3 mt-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="w-3 h-0.5 bg-lime-400 inline-block" />Referencia {refM > 0 ? `= ${refM} m` : '(define metros)'}</span>
        <span className="inline-flex items-center gap-1"><span className="w-3 h-0.5 bg-cobalt-600 inline-block" />Medición = {meters > 0 ? `${meters.toFixed(2)} m` : '—'}</span>
        <button className="underline hover:text-cobalt-700" onClick={() => { setRefLine(null); setMeasureLine(null); }}>borrar líneas</button>
      </div>
    </div>
  );
}

/* ---------- Resumen y aplicación ---------- */
function SummaryStep({ shape, dims, onBack, onRestart, onApply }: {
  shape: MeasureShape;
  dims: Partial<Record<MeasureDimKey, MeasureDim>>;
  onBack: () => void;
  onRestart: () => void;
  onApply: () => void;
}) {
  const cfg = MEASURE_SHAPES.find((s) => s.key === shape)!;
  const { volume, formula } = computeMeasureVolume(shape, dims);
  const confidence = confidenceFor(dims);
  const fmt = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(n);
  const photos = Object.values(dims).filter((d) => d?.source === 'FOTO').length;
  const total = Object.values(dims).filter((d) => d && d.value > 0).length;

  return (
    <div>
      <h4 className="font-bold text-cobalt-900 mb-1">Resumen de la medición</h4>
      <p className="text-sm text-slate-500 mb-4">Verifica los valores antes de aplicarlos al cotizador.</p>

      <div className="space-y-2 mb-4">
        {cfg.dims.map((k) => {
          const d = dims[k];
          return (
            <div key={k} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <span className="font-semibold text-cobalt-900">{DIM_LABELS[k]}</span>
              <span className="flex items-center gap-2">
                <span className="tabular-nums font-bold">{d && d.value > 0 ? `${fmt(d.value)} m` : 'sin medir'}</span>
                {d && <Badge className={d.source === 'FOTO' ? 'bg-acid-300 text-cobalt-950' : 'bg-amber-100 text-amber-800'}>{d.source === 'FOTO' ? 'foto calibrada' : 'manual'}</Badge>}
              </span>
            </div>
          );
        })}
      </div>

      {volume > 0 ? (
        <Card className="p-4 border-cobalt-200 bg-cobalt-50">
          <p className="text-sm font-bold text-cobalt-900">{formula}</p>
          <p className="text-2xl font-bold text-cobalt-600 tabular-nums mt-1">{fmt(volume)} m³</p>
          <p className="text-[12px] text-slate-600 mt-1">Rango esperado: {formatRange(volume, confidence)}</p>
          <p className="text-[11px] text-slate-500 mt-1">
            {photos === total ? `Todas las dimensiones con respaldo fotográfico calibrado (±${confidence} %).` : `${photos} de ${total} dimensiones con foto; el resto capturadas a mano (±${confidence} %).`}
          </p>
        </Card>
      ) : (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">Faltan dimensiones para calcular el volumen. Vuelve atrás y complétalas.</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mt-5">
        <Button variant="ghost" onClick={onBack}>← Volver</Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onRestart}>Cambiar geometría</Button>
          <Button variant="accent" onClick={onApply} disabled={volume <= 0}><Icon name="check" className="w-4 h-4" />Aplicar al cotizador</Button>
        </div>
      </div>
      <p className="text-[11px] text-slate-400 mt-3">Al aplicar: se llenan las dimensiones, el volumen geométrico y el volumen del producto; la cotización queda marcada como «medición asistida ±{confidence} %» para el supervisor.</p>
    </div>
  );
}

/* ---------- Compresión de imagen (máx 900 px, JPEG 0.55) ---------- */
function compressToDataUrl(src: HTMLVideoElement | HTMLImageElement, w: number, h: number): string {
  const MAX = 900;
  const scale = Math.min(1, MAX / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  if (ctx && src instanceof HTMLVideoElement) ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  else if (ctx) ctx.drawImage(src as HTMLImageElement, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.55);
}
