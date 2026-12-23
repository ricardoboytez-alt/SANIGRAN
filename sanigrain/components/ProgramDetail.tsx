'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader, Card, Badge, Button, Icon } from '@/components/ui';
import { MONEY, NUM, fmtDate, fmtDateTime } from '@/lib/constants';
import { PROGRAM_STATUS_META, cycleDisplay, fmtDue, CYCLE_WINDOW_DAYS } from '@/lib/program';

interface CycleRow {
  id: string; seq: number; dueDate: string; status: string;
  notes: string | null; appliedAt: string | null;
  draft: { id: string; folio: string; status: string } | null;
  display: { key: string; label: string; cls: string; daysLeft: number; alert: boolean };
}

interface ProgramFull {
  id: string; code: string; status: string;
  client: { name: string; razonSocial: string | null; city: string | null; state: string | null; contact: string | null; phone: string | null; email: string | null };
  seller: string;
  cycleDays: number; cycleRule: string | null; totalCycles: number;
  lockedSubtotal: number; lockedTotal: number;
  startDate: string; endDate: string;
  productLabel: string | null; pestLabel: string | null; facilityLabel: string | null;
  tons: number; volumeM3: number;
  origin: { id: string; folio: string; total: number; serviceType: string | null };
  cycles: CycleRow[];
  currentSeq: number; nextDue: string | null; openAlerts: number; projectedAnnual: number;
}

export function ProgramDetail({ programId, canWrite }: { programId: string; canWrite: boolean }) {
  const router = useRouter();
  const [p, setP] = useState<ProgramFull | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  async function load() {
    const d = await fetch(`/api/programs/${programId}`).then((r) => r.json());
    if (d.error) setErr(d.error);
    else setP(d.program);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [programId]);

  if (err) return <p className="text-red-600">{err}</p>;
  if (!p) return <div className="py-20 text-center text-slate-400 sg-pulse">Cargando programa…</div>;

  const meta = PROGRAM_STATUS_META[p.status] ?? { label: p.status, cls: 'bg-slate-200 text-slate-700' };

  async function generateDraft(cycleId: string) {
    setBusy(cycleId);
    try {
      const res = await fetch(`/api/programs/${p!.id}/cycles/${cycleId}/draft`, { method: 'POST' });
      const d = await res.json();
      if (!res.ok) alert(d.error);
      await load();
      router.refresh();
    } finally { setBusy(''); }
  }

  async function markApplied(cycleId: string) {
    setBusy(cycleId);
    try {
      const res = await fetch(`/api/programs/${p!.id}/cycles/${cycleId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: 'Re-aplicación registrada por operaciones' }),
      });
      const d = await res.json();
      if (!res.ok) alert(d.error);
      await load();
      router.refresh();
    } finally { setBusy(''); }
  }

  async function changeStatus(status: string) {
    setBusy('status');
    try {
      const res = await fetch(`/api/programs/${p!.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      });
      const d = await res.json();
      if (!res.ok) alert(d.error);
      await load();
      router.refresh();
    } finally { setBusy(''); }
  }

  const aplicados = p.cycles.filter((c) => c.display.key === 'APLICADO').length;
  const progress = Math.round((aplicados / p.totalCycles) * 100);

  return (
    <div className="space-y-5 sg-fade-up">
      <PageHeader
        title={`Programa anual ${p.code}`}
        subtitle={`${p.client.name} · contrato marco desde ${fmtDate(p.startDate)} hasta ${fmtDate(p.endDate)} · vendedor responsable: ${p.seller}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={meta.cls}>{meta.label}</Badge>
            {canWrite && p.status === 'ACTIVO' && (
              <Button variant="outline" size="sm" onClick={() => changeStatus('PAUSADO')} disabled={busy === 'status'}>
                <Icon name="warn" className="w-4 h-4" />Pausar
              </Button>
            )}
            {canWrite && p.status === 'PAUSADO' && (
              <Button variant="primary" size="sm" onClick={() => changeStatus('ACTIVO')} disabled={busy === 'status'}>
                <Icon name="check" className="w-4 h-4" />Reactivar
              </Button>
            )}
            {canWrite && p.status !== 'FINALIZADO' && (
              <Button variant="ghost" size="sm" onClick={() => changeStatus('FINALIZADO')} disabled={busy === 'status'}>
                <Icon name="close" className="w-4 h-4" />Finalizar
              </Button>
            )}
            <Link href={`/cotizador/${p.origin.id}`}><Button variant="outline" size="sm"><Icon name="quote" className="w-4 h-4" />Cotización origen {p.origin.folio}</Button></Link>
          </div>
        }
      />

      {p.openAlerts > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex gap-2">
          <Icon name="warn" className="w-5 h-5 shrink-0" />
          <span>
            <b>{p.openAlerts} ciclo(s) requieren acción:</b> la protección residual vence en los próximos {CYCLE_WINDOW_DAYS} días
            (o ya venció). Genera el borrador de cotización y coordina la re-aplicación con operaciones.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Timeline de ciclos */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-cobalt-900">Ciclos de re-aplicación</h3>
            <p className="text-[12px] text-slate-500">{aplicados} de {p.totalCycles} aplicados · {progress}%</p>
          </div>
          <div className="h-2 rounded-full bg-slate-100 mb-4">
            <div className="h-2 rounded-full bg-acid-400" style={{ width: `${progress}%` }} />
          </div>

          <ol className="space-y-3">
            {p.cycles.map((c) => {
              const disp = cycleDisplay(c, new Date());
              return (
                <li key={c.id} className={`rounded-xl border p-3.5 ${disp.alert ? 'border-amber-300 bg-amber-50/50' : c.display.key === 'APLICADO' ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${c.display.key === 'APLICADO' ? 'bg-emerald-500 text-white' : disp.alert ? 'bg-amber-400 text-cobalt-950' : 'bg-cobalt-100 text-cobalt-800'}`}>
                        {c.seq}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-cobalt-900">
                          Re-aplicación {c.seq} de {p.totalCycles} · objetivo {fmtDue(c.dueDate)}
                        </p>
                        <p className="text-[12px] text-slate-500">
                          {c.display.key === 'APLICADO' && c.appliedAt ? `Aplicada el ${fmtDateTime(c.appliedAt)}` : disp.label}
                          {c.notes ? ` · ${c.notes}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge className={disp.cls}>{c.display.key === 'APLICADO' ? 'Aplicado' : c.display.key === 'VENCIDO' ? 'Vencido' : c.display.key === 'EN_VENTANA' ? 'En ventana' : c.display.key === 'COTIZADO' ? 'Cotizado' : 'Programado'}</Badge>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
                    {c.draft ? (
                      <>
                        <Link href={`/cotizador/${c.draft.id}`}>
                          <Button variant="outline" size="sm"><Icon name="quote" className="w-4 h-4" />Borrador {c.draft.folio} ({c.draft.status})</Button>
                        </Link>
                        {canWrite && (
                          <Button variant="accent" size="sm" onClick={() => markApplied(c.id)} disabled={busy === c.id}>
                            <Icon name="check" className="w-4 h-4" />Marcar aplicado
                          </Button>
                        )}
                      </>
                    ) : c.display.key === 'APLICADO' ? (
                      <p className="text-slate-400">Ciclo cerrado sin cotización previa (aplicación directa).</p>
                    ) : canWrite ? (
                      <Button variant="primary" size="sm" onClick={() => generateDraft(c.id)} disabled={busy === c.id}>
                        <Icon name="plus" className="w-4 h-4" />{busy === c.id ? 'Generando…' : 'Generar borrador a precio bloqueado'}
                      </Button>
                    ) : (
                      <p className="text-slate-400">Sin borrador de cotización todavía.</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <p className="text-[11px] text-slate-400 mt-4 leading-snug">
            El programa comercial agenda y presupuesta las re-aplicaciones; la ejecución operativa, la selección de producto
            y las dosis corresponden al personal técnico competente conforme a etiqueta y normativa vigente.
          </p>
        </Card>

        {/* Panel derecho */}
        <div className="space-y-4">
          <Card className="p-4 border-cobalt-200 bg-cobalt-50/50">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Contrato marco</h3>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div><p className="text-[10px] text-slate-500 font-semibold uppercase">Precio / ciclo</p><p className="text-sm font-bold text-cobalt-900">{MONEY(p.lockedTotal)}</p></div>
              <div><p className="text-[10px] text-slate-500 font-semibold uppercase">Proyección 12 m</p><p className="text-sm font-bold text-cobalt-600">{MONEY(p.projectedAnnual)}</p></div>
            </div>
            <p className="text-[12px] text-slate-500 mt-2">Precio bloqueado ({MONEY(p.lockedSubtotal)} sin IVA): las líneas de la cotización origen se conservan íntegras en cada borrador.</p>
          </Card>

          <Card className="p-4">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Regla de re-aplicación</h3>
            <p className="text-sm font-semibold text-cobalt-800">Cada {p.cycleDays} días · {p.totalCycles} ciclos en 365</p>
            {p.cycleRule && <p className="text-[12px] text-slate-500 mt-1 leading-snug">{p.cycleRule}</p>}
          </Card>

          <Card className="p-4">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Línea base congelada al aceptar</h3>
            <div className="text-[13px] text-slate-600 space-y-1">
              <p><span className="text-slate-400 text-[11px] font-semibold uppercase">Producto: </span>{p.productLabel ?? '—'}</p>
              <p><span className="text-slate-400 text-[11px] font-semibold uppercase">Plaga: </span>{p.pestLabel ?? 'Sin infestación detectada'}</p>
              <p><span className="text-slate-400 text-[11px] font-semibold uppercase">Instalación: </span>{p.facilityLabel ?? '—'}</p>
              <p><span className="text-slate-400 text-[11px] font-semibold uppercase">Volumen: </span>{NUM(p.tons)} t · {NUM(p.volumeM3)} m³</p>
              <p><span className="text-slate-400 text-[11px] font-semibold uppercase">Servicio: </span>{p.origin.serviceType ?? '—'}</p>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="font-bold text-cobalt-900 text-sm mb-2">Cliente</h3>
            <div className="text-[13px] text-slate-600 space-y-0.5">
              <p className="font-semibold text-cobalt-800">{p.client.name}</p>
              <p>{p.client.razonSocial ?? ''}</p>
              <p>{p.client.city ?? ''} {p.client.state ?? ''}</p>
              <p>Contacto: {p.client.contact ?? '—'} · {p.client.phone ?? '—'}</p>
              <p>{p.client.email ?? ''}</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
