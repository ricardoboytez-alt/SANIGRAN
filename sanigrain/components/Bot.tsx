'use client';

// SANIGRAIN BOT — asistente técnico-comercial con triage visual por foto (idea #2).
// El triage es SIEMPRE preliminar: clasifica a nivel de grupo, nunca identifica especie
// con certeza, nunca sugiere dosis. Puede generar una pre-solicitud al pipeline del vendedor.

import { useEffect, useRef, useState } from 'react';
import { Button, Card, Icon, Input } from '@/components/ui';

interface Triage {
  pestGroup: string;
  pestLabel: string;
  urgency: 'ALTA' | 'MEDIA' | 'BAJA' | string;
  confidence: 'ALTA' | 'MEDIA' | 'BAJA' | string;
  context: string;
  summary: string;
}

interface Msg {
  role: 'USER' | 'BOT';
  content: string;
  image?: string;          // miniatura (mensaje del usuario con foto)
  triage?: Triage;         // tarjeta de triage (mensaje del bot)
  preReqCode?: string;     // código de la pre-solicitud ya generada
}

// Renderiza negritas (**texto**) y viñetas (- item) sin dependencias externas
function renderMd(text: string): React.ReactNode[] {
  return text.split('\n').map((line, li) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((p, pi) => {
      if (p.startsWith('**') && p.endsWith('**')) return <strong key={pi}>{p.slice(2, -2)}</strong>;
      return <span key={pi}>{p}</span>;
    });
    return (
      <span key={li}>
        {line.startsWith('- ') || line.startsWith('• ') ? (
          <span className="inline-flex gap-1.5"><span>•</span><span>{parts.slice(line.startsWith('- ') ? 1 : 0)}</span></span>
        ) : (
          parts
        )}
        {li < text.split('\n').length - 1 && <br />}
      </span>
    );
  });
}

const QUICK_QUESTIONS = [
  '¿Qué plagas afectan al maíz almacenado?',
  '¿Qué información necesito para cotizar un silo?',
  '¿Qué diferencia existe entre fumigación y monitoreo?',
  '¿Qué es la hermeticidad?',
  '¿Qué información debe contener una bitácora?',
  '¿Cómo explico el beneficio económico del servicio?',
  '¿Cómo puedo vender un programa anual?',
  '¿Qué factores pueden impedir una fumigación?',
];

const GROUP_LABELS: Record<string, string> = {
  COLEOPTERA: 'Coleoptera (gorgojo / carcoma)',
  LEPIDOPTERA: 'Lepidoptera (palomilla / gusano)',
  HONGOS: 'Hongos / moho',
  ACAROS: 'Ácaros',
  ROEDOR: 'Roedores',
  SIN_EVIDENCIA: 'Sin evidencia visible',
  INDETERMINADO: 'Indeterminado',
};

const URGENCY_STYLE: Record<string, string> = {
  ALTA: 'bg-red-100 text-red-800',
  MEDIA: 'bg-amber-100 text-amber-800',
  BAJA: 'bg-slate-100 text-slate-600',
};

export function Bot({ quoteId }: { quoteId?: string }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: 'BOT',
      content:
        'Soy SANIGRAIN BOT, asistente técnico y comercial de granos almacenados y madera. Puedo ayudarte con plagas, hermeticidad, muestreo, argumentos de venta y datos de la cotización activa. También puedes **enviarme una foto** del grano o de la bodega: haré un triage preliminar y, si quieres, genero una pre-solicitud para el equipo comercial. Las dosis y condiciones operativas de fumigantes las decide el personal técnico competente conforme a etiqueta.',
    },
  ]);
  const [input, setInput] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showQuick, setShowQuick] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, loading]);

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Compresión igual que el asistente de medición: máx 900 px, JPEG 0.55
        const MAX = 900;
        const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhoto(canvas.toDataURL('image/jpeg', 0.55));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  }

  async function send(text: string) {
    const message = text.trim();
    if ((!message && !photo) || loading) return;
    setInput('');
    setShowQuick(false);

    if (photo) {
      await sendVision(message, photo);
      setPhoto(null);
      return;
    }

    const history = msgs
      .filter((m) => m.role !== 'BOT' || !m.content.startsWith('Soy SANIGRAIN BOT'))
      .slice(-8)
      .map((m) => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content }));
    setMsgs((m) => [...m, { role: 'USER', content: message }]);
    setLoading(true);
    try {
      const res = await fetch('/api/bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, quoteId, history }),
      });
      const data = await res.json();
      setMsgs((m) => [...m, { role: 'BOT', content: data.reply || data.error || 'No pude procesar la consulta, intenta de nuevo.' }]);
    } catch {
      setMsgs((m) => [...m, { role: 'BOT', content: 'Error de conexión con el asistente. Intenta nuevamente.' }]);
    } finally {
      setLoading(false);
    }
  }

  async function sendVision(note: string, image: string) {
    setMsgs((m) => [...m, { role: 'USER', content: note || 'Foto para triage', image }]);
    setLoading(true);
    try {
      const res = await fetch('/api/bot/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsgs((m) => [...m, { role: 'BOT', content: data.error || 'El análisis visual no está disponible en este momento.' }]);
      } else {
        setMsgs((m) => [...m, { role: 'BOT', content: data.reply, triage: data.triage }]);
      }
    } catch {
      setMsgs((m) => [...m, { role: 'BOT', content: 'Error de conexión con el análisis visual. Intenta nuevamente.' }]);
    } finally {
      setLoading(false);
    }
  }

  function onPreRequestCreated(msgIndex: number, code: string) {
    setMsgs((m) => m.map((msg, i) => (i === msgIndex ? { ...msg, preReqCode: code } : msg)));
    setMsgs((m) => [
      ...m,
      { role: 'BOT', content: `Pre-solicitud **${code}** creada. Quedó en el módulo Pre-solicitudes del pipeline comercial; el vendedor responsable la contactará. Recuerda: el triage es preliminar y la evaluación técnica en sitio es la que confirma el diagnóstico y la viabilidad del servicio.` },
    ]);
  }

  return (
    <>
      {/* Botón flotante */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-40 w-14 h-14 rounded-full bg-cobalt-600 shadow-lg shadow-cobalt-600/40 flex items-center justify-center hover:bg-cobalt-700 transition-colors sg-no-print"
        aria-label="SANIGRAIN BOT"
      >
        {open ? <Icon name="close" className="w-6 h-6 text-white" /> : <Icon name="bot" className="w-7 h-7 text-acid-400" />}
        {!open && <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-acid-400 border-2 border-white" />}
      </button>

      {/* Ventana flotante */}
      {open && (
        <div className="fixed bottom-24 right-5 z-40 w-[92vw] max-w-sm h-[520px] max-h-[70vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden sg-fade-up sg-no-print">
          <div className="bg-cobalt-900 text-white px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-cobalt-600 flex items-center justify-center">
              <Icon name="bot" className="w-5 h-5 text-acid-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm leading-tight">SANIGRAIN BOT</p>
              <p className="text-[10px] text-cobalt-300">Asistente técnico-comercial · Triage visual por foto</p>
            </div>
            <button onClick={() => setShowQuick((s) => !s)} className="text-[10px] bg-cobalt-800 hover:bg-cobalt-700 rounded-full px-2.5 py-1 text-acid-400">
              FAQ
            </button>
          </div>

          {showQuick && (
            <div className="border-b border-slate-100 p-2.5 bg-cobalt-50 flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="text-[10.5px] text-cobalt-800 bg-white border border-cobalt-200 rounded-full px-2.5 py-1 hover:bg-cobalt-100 text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-snow">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'USER' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed ${
                    m.role === 'USER' ? 'bg-cobalt-600 text-white rounded-br-md' : 'bg-white border border-slate-200 text-slate-700 rounded-bl-md'
                  }`}
                >
                  {m.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.image} alt="Foto enviada al bot para triage" className="rounded-lg mb-1.5 max-h-36 w-auto" />
                  )}
                  <div className="whitespace-pre-wrap">{m.role === 'USER' ? m.content : renderMd(m.content)}</div>
                  {m.triage && !m.preReqCode && (
                    <TriageCard triage={m.triage} photo={msgs[i - 1]?.image} onCreated={(code) => onPreRequestCreated(i, code)} />
                  )}
                  {m.preReqCode && (
                    <div className="mt-2 rounded-lg bg-acid-300/40 border border-acid-500 px-2.5 py-1.5 text-[11px] font-bold text-cobalt-900 flex items-center gap-1.5">
                      <Icon name="check" className="w-3.5 h-3.5" /> Pre-solicitud {m.preReqCode} en el pipeline
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-md px-3.5 py-2.5 flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="w-2 h-2 rounded-full bg-cobalt-400 sg-pulse" style={{ animationDelay: `${i * 0.2}s` }} />
                  ))}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {photo && (
            <div className="px-3 pt-2 bg-white flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="Vista previa de la foto para triage" className="w-12 h-12 object-cover rounded-lg border border-slate-200" />
              <p className="text-[11px] text-slate-500 flex-1">Foto lista para triage. Agrega una nota opcional y envía.</p>
              <button onClick={() => setPhoto(null)} className="text-slate-400 hover:text-red-600" aria-label="Quitar foto">
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="p-2.5 border-t border-slate-100 bg-white flex gap-2"
          >
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-10 h-10 rounded-full border border-slate-300 text-slate-500 flex items-center justify-center hover:border-cobalt-500 hover:text-cobalt-600 shrink-0"
              aria-label="Adjuntar foto para triage"
              title="Foto del grano o bodega para triage preliminar"
            >
              <Icon name="camera" className="w-5 h-5" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pickPhoto} />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu pregunta o adjunta una foto…"
              className="flex-1 rounded-full border border-slate-300 px-4 py-2 text-sm focus:outline-none focus:border-cobalt-600"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !photo)}
              className="w-10 h-10 rounded-full bg-acid-400 text-cobalt-950 flex items-center justify-center disabled:opacity-40 hover:bg-acid-500"
              aria-label="Enviar"
            >
              <Icon name="send" className="w-[18px] h-[18px]" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/* ---------- Tarjeta de triage + generación de pre-solicitud ---------- */
function TriageCard({ triage, photo, onCreated }: { triage: Triage; photo?: string; onCreated: (code: string) => void }) {
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [location, setLocation] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [geoBusy, setGeoBusy] = useState(false);

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: Math.round(p.coords.latitude * 10000) / 10000, lng: Math.round(p.coords.longitude * 10000) / 10000 });
        setGeoBusy(false);
      },
      () => setGeoBusy(false),
      { timeout: 8000 },
    );
  }

  async function createPreRequest() {
    setSaving(true);
    try {
      const res = await fetch('/api/pre-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'BOT',
          pestGroup: triage.pestGroup,
          pestLabel: triage.pestLabel,
          urgency: triage.urgency,
          confidence: triage.confidence,
          context: triage.context,
          summary: triage.summary,
          photo: photo ?? undefined,
          location,
          lat: coords?.lat,
          lng: coords?.lng,
          contactName,
          contactPhone,
        }),
      });
      const data = await res.json();
      if (res.ok && data.preRequest?.code) onCreated(data.preRequest.code);
    } finally {
      setSaving(false);
    }
  }

  if (!creating) {
    return (
      <Card className="mt-2 p-2.5 border-cobalt-200 bg-cobalt-50/70">
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
          <span className="rounded-full bg-cobalt-600 text-white text-[10px] font-bold px-2 py-0.5">{GROUP_LABELS[triage.pestGroup] ?? triage.pestGroup}</span>
          <span className={`rounded-full text-[10px] font-bold px-2 py-0.5 ${URGENCY_STYLE[triage.urgency] ?? URGENCY_STYLE.MEDIA}`}>Urgencia {triage.urgency}</span>
          <span className="rounded-full bg-white border border-slate-200 text-slate-500 text-[10px] font-semibold px-2 py-0.5">confianza {triage.confidence}</span>
        </div>
        {triage.context && <p className="text-[11px] text-slate-600">{triage.context}</p>}
        <p className="text-[10px] text-slate-400 mt-1">Triage preliminar — no es identificación de especie ni evaluación técnica.</p>
        <div className="flex justify-end mt-1.5">
          <Button variant="accent" size="sm" onClick={() => setCreating(true)}>
            <Icon name="send" className="w-3.5 h-3.5" /> Generar pre-solicitud
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="mt-2 p-2.5 border-acid-500 bg-white">
      <p className="text-[11px] font-bold text-cobalt-900 mb-1.5">Pre-solicitud al pipeline comercial</p>
      <div className="space-y-1.5">
        <Input placeholder="Ubicación de la bodega (dirección o referencia)" value={location} onChange={(e) => setLocation(e.target.value)} className="text-[12px]" />
        <div className="flex items-center gap-2">
          <button type="button" onClick={useMyLocation} className="text-[11px] font-semibold text-cobalt-700 underline hover:text-cobalt-900">
            <Icon name="pin" className="w-3 h-3 inline" /> {geoBusy ? 'obteniendo…' : 'usar mi ubicación'}
          </button>
          {coords && <span className="text-[10px] text-slate-400 tabular-nums">{coords.lat}, {coords.lng}</span>}
        </div>
        <Input placeholder="Nombre de contacto" value={contactName} onChange={(e) => setContactName(e.target.value)} className="text-[12px]" />
        <Input placeholder="Teléfono de contacto" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="text-[12px]" />
      </div>
      <div className="flex justify-between items-center mt-2">
        <button type="button" onClick={() => setCreating(false)} className="text-[11px] text-slate-400 hover:text-slate-600">Cancelar</button>
        <Button variant="primary" size="sm" disabled={saving || !location.trim()} onClick={createPreRequest}>
          {saving ? 'Creando…' : 'Enviar al pipeline'}
        </Button>
      </div>
      <p className="text-[10px] text-slate-400 mt-1.5">La pre-solicitud registra el triage como preliminar; el vendedor confirmará datos en la inspección.</p>
    </Card>
  );
}
