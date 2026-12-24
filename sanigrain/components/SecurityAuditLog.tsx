'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, Badge, Icon, Button } from '@/components/ui';

interface Ev {
  id: string; module: string; type: string; severity: string;
  description: string; context: string | null; createdAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  LOGIN_OK: 'Acceso concedido',
  LOGIN_FAIL: 'Acceso fallido',
  LOGOUT: 'Cierre de sesión',
  PASSWORD_CHANGE: 'Cambio de contraseña',
  PROFILE_UPDATE: 'Perfil actualizado',
  QUOTE_CREATE: 'Cotización creada',
  QUOTE_STATUS: 'Cambio de estado',
  QUOTE_DELETE: 'Cotización eliminada',
  QUOTE_VALIDATE: 'Validación técnica',
  PROGRAM_STATUS: 'Programa anual',
  CONFIG_CHANGE: 'Configuración',
  BACKUP_DOWNLOAD: 'Respaldo de BD',
};

const SEV_CLS: Record<string, string> = {
  INFO: 'bg-cobalt-50 text-cobalt-700',
  WARNING: 'bg-amber-100 text-amber-800',
  ERROR: 'bg-red-100 text-red-700',
  CRITICAL: 'bg-red-600 text-white',
};

function fmt(d: string): string {
  return new Date(d).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
}

function ctxChips(context: string | null): string[] {
  return String(context ?? '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 4);
}

// Bitácora de seguridad del sistema — visible solo para ADMIN en /seguridad
export function SecurityAuditLog() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [module, setModule] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/seguridad/bitacora${module ? `?module=${module}` : ''}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'No se pudo cargar la bitácora');
        setEvents([]);
      } else {
        setEvents(data.events ?? []);
      }
    } catch {
      setError('Sin conexión — la bitácora requiere estar en línea');
    }
    setLoading(false);
  }, [module]);

  useEffect(() => { load(); }, [load]);

  return (
    <Card className="p-5 border-cobalt-200">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h3 className="font-bold text-cobalt-900 flex items-center gap-2">
          <Icon name="shield" className="w-5 h-5 text-cobalt-600" /> Bitácora de seguridad
        </h3>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <Icon name="history" className="w-4 h-4" /> Actualizar
        </Button>
      </div>
      <p className="text-xs text-slate-500 mb-3">
        Accesos, fallos de acceso, cambios de contraseña y acciones críticas — registro de los últimos 120 eventos (retención 45 días).
      </p>

      <div className="flex flex-wrap gap-2 mb-3">
        {[
          ['', 'Todo'],
          ['SECURITY', 'Sistema'],
          ['AUTH', 'Accesos'],
        ].map(([key, label]) => (
          <button
            key={key || 'all'}
            onClick={() => setModule(key)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
              module === key ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-slate-400 sg-pulse py-6 text-center">Cargando bitácora…</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-slate-400 py-6 text-center">Sin eventos registrados aún.</p>
      ) : (
        <div className="space-y-2">
          {events.map((e) => (
            <div key={e.id} className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge className={SEV_CLS[e.severity] ?? 'bg-slate-100 text-slate-600'}>{e.severity}</Badge>
                <span className="text-[13px] font-bold text-cobalt-900">{TYPE_LABEL[e.type] ?? e.type}</span>
                <span className="text-[10px] uppercase tracking-wide text-slate-400">{e.module}</span>
                <span className="ml-auto text-[11px] text-slate-400 tabular-nums">{fmt(e.createdAt)}</span>
              </div>
              <p className="text-[13px] text-slate-700 mt-1">{e.description}</p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {ctxChips(e.context).map((c, i) => (
                  <span key={i} className="rounded bg-white border border-slate-200 text-slate-500 text-[10px] font-medium px-1.5 py-0.5 max-w-full truncate">{c}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
