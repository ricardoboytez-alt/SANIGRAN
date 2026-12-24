'use client';

import { useRef, useState } from 'react';
import { Card, Icon, Button } from '@/components/ui';

// Respaldo de base de datos — solo ADMIN en /seguridad.
// Descarga una copia consistente de toda la operación (cotizaciones, clientes,
// programas, bitácoras, catálogos) como archivo SQLite.
export function DataBackup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const urlRef = useRef<string | null>(null);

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

      setOk(`Respaldo descargado como ${nombre} (${(blob.size / 1024).toFixed(0)} KB). Guárdalo en un lugar seguro.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el respaldo');
    }
    setBusy(false);
  }

  return (
    <Card className="p-5 border-acid-300">
      <h3 className="font-bold text-cobalt-900 flex items-center gap-2">
        <Icon name="shield" className="w-5 h-5 text-cobalt-600" /> Respaldo de datos
      </h3>
      <p className="text-xs text-slate-500 mt-1 mb-3 leading-relaxed">
        Copia consistente de toda la operación: cotizaciones, clientes, programas anuales, catálogos,
        usuarios y bitácoras de seguridad. El almacenamiento del despliegue en línea es temporal:
        descarga un respaldo antes de cada actualización del sistema y guárdalo fuera de la nube.
        Cada descarga queda registrada en la bitácora.
      </p>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</p>}
      {ok && <p className="text-sm text-cobalt-800 bg-cobalt-50 border border-cobalt-200 rounded-lg px-3 py-2 mb-3">{ok}</p>}
      <Button onClick={descargar} disabled={busy}>
        <Icon name="download" className="w-4 h-4" /> {busy ? 'Generando copia…' : 'Descargar respaldo (.db)'}
      </Button>
    </Card>
  );
}
