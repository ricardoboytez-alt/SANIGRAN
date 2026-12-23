'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader, Card, Badge, Icon, StatCard } from '@/components/ui';
import { MONEY, NUM, fmtDate } from '@/lib/constants';
import { PROGRAM_STATUS_META, fmtDue } from '@/lib/program';

interface ProgramRow {
  id: string; code: string; status: string;
  client: { name: string; city: string | null; state: string | null };
  seller: string; originFolio: string;
  cycleDays: number; cycleRule: string | null; totalCycles: number;
  lockedSubtotal: number; lockedTotal: number;
  startDate: string; endDate: string;
  productLabel: string | null; pestLabel: string | null; facilityLabel: string | null;
  tons: number; volumeM3: number;
  currentSeq: number; nextDue: string | null; openAlerts: number; projectedAnnual: number;
  cycles: { id: string; seq: number; dueDate: string; status: string; display: { key: string; label: string; cls: string; daysLeft: number; alert: boolean } }[];
}

export function ProgramsView() {
  const [programs, setPrograms] = useState<ProgramRow[] | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch('/api/programs').then((r) => r.json())
      .then((d) => (d.error ? setErr(d.error) : setPrograms(d.programs ?? [])))
      .catch(() => setErr('No se pudieron cargar los programas'));
  }, []);

  if (err) return <p className="text-red-600">{err}</p>;
  if (!programs) return <div className="py-20 text-center text-slate-400 text-sm sg-pulse">Cargando programas anuales…</div>;

  const activos = programs.filter((p) => p.status === 'ACTIVO');
  const proyectado = activos.reduce((s, p) => s + p.projectedAnnual, 0);
  const alertas = programs.reduce((s, p) => s + p.openAlerts, 0);
  const tonsBase = activos.reduce((s, p) => s + p.tons, 0);

  return (
    <div className="space-y-6 sg-fade-up">
      <PageHeader
        title="Programas anuales de conservación"
        subtitle="Contratos marco derivados de cotizaciones aceptadas — re-aplicación planificada cada 60–90 días con precio bloqueado"
        actions={<Link href="/cotizador" className="inline-flex items-center min-h-[44px]"><Badge className="bg-cobalt-100 text-cobalt-800">Origen: cotizaciones aceptadas</Badge></Link>}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard title="Programas activos" value={NUM(activos.length)} icon="grain" accent />
        <StatCard title="Ingresos recurrentes proyectados" value={MONEY(proyectado)} sub="próximos 12 meses" icon="chart" />
        <StatCard title="Alertas abiertas" value={NUM(alertas)} sub="ventana de protección o vencidas" icon="warn" />
        <StatCard title="Toneladas en línea base" value={`${NUM(tonsBase)} t`} sub="volumen bajo renovación" icon="scale" />
      </div>

      {programs.length === 0 && (
        <Card className="p-10 text-center">
          <Icon name="history" className="w-10 h-10 mx-auto text-slate-300 mb-3" />
          <p className="font-semibold text-cobalt-900">Aún no hay programas anuales</p>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Cuando el cliente acepta una cotización, el sistema genera automáticamente el contrato marco
            con los ciclos de re-aplicación y el borrador de la siguiente cotización a precio bloqueado.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {programs.map((p) => {
          const meta = PROGRAM_STATUS_META[p.status] ?? { label: p.status, cls: 'bg-slate-200 text-slate-700' };
          const vencidos = p.cycles.filter((c) => c.display.key === 'VENCIDO').length;
          return (
            <Link key={p.id} href={`/programas/${p.id}`}>
              <Card className={`p-5 hover:border-cobalt-400 transition-colors ${p.openAlerts > 0 ? 'border-amber-300' : ''}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="font-bold text-cobalt-900">{p.code}</p>
                    <p className="text-sm text-slate-500">{p.client.name} · {p.client.city ?? ''} {p.client.state ?? ''}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge className={meta.cls}>{meta.label}</Badge>
                    {p.openAlerts > 0 && <Badge className="bg-red-100 text-red-700">{p.openAlerts} alerta{p.openAlerts > 1 ? 's' : ''}</Badge>}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[12px] my-3">
                  <div><p className="text-slate-400 font-semibold uppercase text-[10px]">Ciclo</p><p className="text-cobalt-900 font-semibold">{p.currentSeq} / {p.totalCycles} · cada {p.cycleDays} d</p></div>
                  <div><p className="text-slate-400 font-semibold uppercase text-[10px]">Próximo vencimiento</p><p className="text-cobalt-900 font-semibold">{p.nextDue ? fmtDue(p.nextDue) : 'Completado'}</p></div>
                  <div><p className="text-slate-400 font-semibold uppercase text-[10px]">Precio bloqueado</p><p className="text-cobalt-900 font-semibold">{MONEY(p.lockedTotal)} / ciclo</p></div>
                  <div><p className="text-slate-400 font-semibold uppercase text-[10px]">Proyección 12 m</p><p className="text-cobalt-600 font-semibold">{MONEY(p.projectedAnnual)}</p></div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <Badge className="bg-cobalt-50 text-cobalt-800 border border-cobalt-100">{p.productLabel ?? 'Producto —'}</Badge>
                  {p.pestLabel && <Badge className="bg-amber-50 text-amber-800 border border-amber-200">{p.pestLabel}</Badge>}
                  {p.facilityLabel && <Badge className="bg-slate-100 text-slate-600">{p.facilityLabel}</Badge>}
                  <Badge className="bg-slate-100 text-slate-600">{NUM(p.tons)} t · {NUM(p.volumeM3)} m³</Badge>
                  <Badge className="bg-slate-100 text-slate-600">Origen {p.originFolio}</Badge>
                  {vencidos > 0 && <Badge className="bg-red-100 text-red-700">{vencidos} ciclo{vencidos > 1 ? 's' : ''} vencido{vencidos > 1 ? 's' : ''}</Badge>}
                </div>

                {p.cycleRule && <p className="text-[11px] text-slate-400 mt-2 leading-snug">{p.cycleRule}</p>}
                <p className="text-[11px] text-slate-400 mt-1">Vendedor: {p.seller} · vigencia {fmtDate(p.startDate)} — {fmtDate(p.endDate)}</p>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
