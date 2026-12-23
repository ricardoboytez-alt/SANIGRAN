'use client';

import { useCallback, useEffect, useState } from 'react';
import { flushQueue, queueCount, useOffline, useQueueCount } from '@/lib/offline';

// Barra global de estado de conexión: avisa en campo sin señal,
// cuenta los guardados pendientes y sincroniza al reconectar.
export function OfflineBar() {
  const online = useOffline();
  const pending = useQueueCount();
  const [syncing, setSyncing] = useState(false);
  const [flash, setFlash] = useState('');

  const doFlush = useCallback(async () => {
    setSyncing(true);
    try {
      const r = await flushQueue();
      if (r.sent > 0) {
        setFlash(
          `Sincronizado${r.sent === 1 ? '' : 's'} ${r.sent} guardado${r.sent === 1 ? '' : 's'} del modo de campo`
        );
        window.setTimeout(() => setFlash(''), 4000);
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  // Al reconectar: envía lo pendiente en automático
  useEffect(() => {
    if (online && queueCount() > 0) void doFlush();
  }, [online, pending, doFlush]);

  if (flash) {
    return (
      <div className="sg-no-print flex items-center justify-center gap-2 bg-cobalt-600 px-4 py-1.5 text-xs font-semibold text-white sg-fade-up">
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-acid-400" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
        {flash}
      </div>
    );
  }

  if (!online) {
    return (
      <div className="sg-no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-cobalt-950 px-4 py-2 text-xs font-medium text-white sg-fade-up">
        <span className="flex items-center gap-2 font-semibold">
          <span className="sg-pulse inline-block w-2 h-2 rounded-full bg-acid-400" />
          Sin conexión — modo de campo activo
        </span>
        <span className="text-cobalt-200">
          Los cambios se guardan en este dispositivo
          {pending > 0 ? ` (${pending} pendiente${pending === 1 ? '' : 's'} de sincronizar)` : ''} y se envían al reconectar.
        </span>
      </div>
    );
  }

  if (pending > 0 || syncing) {
    return (
      <div className="sg-no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-acid-400 px-4 py-2 text-xs font-semibold text-cobalt-950 sg-fade-up">
        <span>
          {syncing
            ? 'Sincronizando guardados del modo de campo…'
            : `${pending} guardado${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'} de sincronizar`}
        </span>
        <button
          onClick={() => void doFlush()}
          className="rounded-full bg-cobalt-950 px-3 py-1 text-[11px] font-bold text-acid-400 hover:bg-cobalt-900 transition-colors"
        >
          Sincronizar ahora
        </button>
      </div>
    );
  }

  return null;
}
