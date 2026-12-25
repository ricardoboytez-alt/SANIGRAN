'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui';

interface Notif {
  id: string;
  type: string;
  severity: string;
  title: string;
  body: string;
  programId: string;
  readAt: string | null;
  createdAt: string;
}

const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

// Campana de notificaciones operativas — resultados del barrido del sistema
// (ciclos de programas anuales vencidos y por vencer). Consulta al abrir y cada 5 min.
export function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notificaciones', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setItems(d.items ?? []);
        setUnread(d.unread ?? 0);
      }
    } catch { /* offline: la campana se queda sin datos, sin ruido */ }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  async function marcarTodas() {
    setBusy(true);
    try {
      await fetch('/api/notificaciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) });
      await load();
    } finally {
      setBusy(false);
    }
  }

  function abrir(n: Notif) {
    setOpen(false);
    if (!n.readAt) {
      fetch('/api/notificaciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [n.id] }) }).catch(() => {});
    }
    router.push(`/programas/${n.programId}`);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => { const nv = !open; setOpen(nv); if (nv) load(); }}
        aria-label="Notificaciones"
        className="relative min-h-[44px] min-w-[44px] p-2.5 flex items-center justify-center rounded-lg text-cobalt-100 hover:bg-cobalt-800 transition-colors"
      >
        <Icon name="bell" className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-acid-400 text-cobalt-950 text-[10px] font-bold flex items-center justify-center shadow">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 sm:w-96 rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden sg-fade-up">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <p className="font-bold text-cobalt-900 text-sm">Notificaciones</p>
            {unread > 0 && (
              <button onClick={marcarTodas} disabled={busy} className="text-xs font-medium text-cobalt-600 hover:underline disabled:opacity-50">
                Marcar todas como leídas
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 && (
              <p className="px-4 py-8 text-sm text-slate-400 text-center">Sin notificaciones — ciclos de programas al día.</p>
            )}
            {items.map((n) => (
              <button key={n.id} onClick={() => abrir(n)} className={`w-full text-left px-4 py-3 hover:bg-slate-50 flex gap-2.5 ${!n.readAt ? 'bg-cobalt-50/60' : ''}`}>
                <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${n.severity === 'WARNING' ? 'bg-red-500' : 'bg-amber-400'} ${n.readAt ? 'opacity-30' : ''}`} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-cobalt-900">{n.title}</span>
                  <span className="block text-xs text-slate-500 leading-relaxed mt-0.5">{n.body}</span>
                  <span className="block text-[10px] text-slate-400 mt-1">{fmtWhen(n.createdAt)}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50">
            <p className="text-[11px] text-slate-400">Detección automática de ciclos de re-aplicación (ventana de 14 días).</p>
          </div>
        </div>
      )}
    </div>
  );
}
