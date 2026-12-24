'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, Icon, Button, Badge } from '@/components/ui';

interface SnapshotInfo {
  name: string;
  bytes: number;
  modifiedISO: string;
}

interface BackupStatus {
  cronConfigured: boolean;
  retention: number;
  snapshots: SnapshotInfo[];
}

const fmtBytes = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${(b / 1024).toFixed(0)} KB`);
const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

// Respaldo de base de datos — solo ADMIN en /seguridad.
// Copias consistentes de toda la operación con dos vías:
//  - Descarga (.db) a la máquina del ADMIN — la protección fuerte, fuera de la nube.
//  - Guardar en el servidor — rotación automática de N copias; el sistema también
//    crea una copia diaria por sí mismo (respaldos automáticos).
export function DataBackup() {
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const urlRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/backup', { cache: 'no-store' });
      if (res.ok) setStatus(await res.json());
    } catch { /* silencio: la lista es informativa */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function descargar() {
    setBusy(true);
    setError('');
    setOk('');
    try {
      const res = await fetch('/api/backup', { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? 'No se pudo generar el respaldo');
      }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') ?? '';
      const m = disp.match(/filename="?([^";]+)"?/);
      const nombre = m?.[1] ?? `sanigrain-respaldo-${new Date().toISOString().slice(0, 10)}.db`;

      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = urlRef.current;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setOk(`Respaldo descargado como ${nombre} (${fmtBytes(blob.size)}). Guárdalo en un lugar seguro.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el respaldo');
    }
    setBusy(false);
  }

  async function guardarEnServidor() {
    setSaving(true);
    setError('');
    setOk('');
    try {
      const res = await fetch('/api/backup?modo=guardar', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'No se pudo guardar el respaldo');
      setOk(`Copia guardada en el servidor: ${data.snapshot?.name} (${fmtBytes(data.snapshot?.bytes ?? 0)}). Rotación: ${data.kept} copias.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el respaldo');
    }
    setSaving(false);
  }

  const ultimas = status?.snapshots.slice(0, 5) ?? [];

  return (
    <Card className="p-5 border-acid-300">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-bold text-cobalt-900 flex items-center gap-2">
          <Icon name="shield" className="w-5 h-5 text-cobalt-600" /> Respaldo de datos
        </h3>
        {status && (
          <Badge className={status.cronConfigured ? 'bg-acid-300 text-cobalt-950' : 'bg-amber-100 text-amber-800'}>
            {status.cronConfigured ? 'Automáticos activos · diario' : 'Automáticos inactivos'}
          </Badge>
        )}
      </div>
      <p className="text-xs text-slate-500 mt-1 mb-3 leading-relaxed">
        Copia consistente de toda la operación: cotizaciones, clientes, programas anuales, catálogos,
        usuarios y bitácoras de seguridad. El sistema crea una copia diaria en el servidor con rotación
        de {status?.retention ?? 7} copias. Como el almacenamiento en línea es temporal, descarga un
        respaldo periódicamente y guárdalo fuera de la nube. Cada copia y descarga queda en la bitácora.
      </p>

      {ultimas.length > 0 && (
        <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 mb-3">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide px-3 pt-2 pb-1">Últimas copias en el servidor</p>
          {ultimas.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
              <span className="font-mono text-cobalt-800 truncate">{s.name}</span>
              <span className="text-slate-400 shrink-0">{fmtBytes(s.bytes)} · {fmtWhen(s.modifiedISO)}</span>
            </div>
          ))}
        </div>
      )}
      {status && ultimas.length === 0 && (
        <p className="text-xs text-slate-400 mb-3">Aún no hay copias en el servidor: la primera se crea automáticamente al día de hoy.</p>
      )}

      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</p>}
      {ok && <p className="text-sm text-cobalt-800 bg-cobalt-50 border border-cobalt-200 rounded-lg px-3 py-2 mb-3">{ok}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={descargar} disabled={busy}>
          <Icon name="download" className="w-4 h-4" /> {busy ? 'Generando copia…' : 'Descargar respaldo (.db)'}
        </Button>
        <Button variant="outline" onClick={guardarEnServidor} disabled={saving || busy}>
          <Icon name="dup" className="w-4 h-4" /> {saving ? 'Guardando…' : 'Guardar copia en el servidor'}
        </Button>
      </div>
    </Card>
  );
}
