'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader, StatCard, Card, Icon, Badge } from '@/components/ui';
import { MONEY, NUM, STATUS_META, fmtDate, fmtDateTime } from '@/lib/constants';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';

const COBALT = '#0047ab';
const COBALT_LT = '#3d7ad4';
const ACID = '#b8e000';
const PALETTE = ['#0047ab', '#1d5fc2', '#3d7ad4', '#7aa5e3', '#b8e000', '#a8d400', '#64748b', '#94a3b8'];

interface DashData {
  kpis: {
    elaboradas: number; enviadas: number; aceptadas: number; rechazadas: number;
    tonCotizadas: number; tonContratadas: number; importeCotizado: number; importeVendido: number;
    ticketPromedio: number; conversion: number; clientesNuevos: number; pendientesEval: number; margenPromedio: number;
    programasActivos?: number; recurringProjected?: number; recurringCycles?: number; recurringAlerts?: number;
  };
  alerts?: { programId: string; code: string; client: string; seq: number; dueDate: string; daysLeft: number; key: string; draftFolio: string | null }[];
  recurringMonthly?: { month: string; proyectado: number }[];
  monthly: { month: string; toneladas: number; ingresos: number; cotizaciones: number }[];
  porCategoria: { name: string; value: number }[];
  porInstalacion: { name: string; value: number }[];
  porEstado: { name: string; value: number }[];
  porVendedor: { name: string; value: number }[];
  plagasTop: { name: string; value: number }[];
  servicios: { name: string; value: number }[];
  pipeline?: { stage: string; label: string; count: number; importe: number }[];
  vendedores?: { name: string; elaboradas: number; aceptadas: number; cotizado: number; vendido: number; tons: number; conversion: number }[];
  clientesTop?: { name: string; cotizaciones: number; vendido: number; ultima: string }[];
  operativas?: { tipo: string; folio: string; titulo: string; detalle: string; dias: number; href: string; severidad: 'alta' | 'media' }[];
  edadPipeline?: { stage: string; label: string; count: number; diasPromedio: number }[];
}

const tooltipStyle = { borderRadius: 10, border: '1px solid #dbe7fb', fontSize: 12 };
const MONEY_C = (n: number) => (Math.abs(n) >= 1_000_000 ? `$${NUM(n / 1_000_000, 2)} M` : Math.abs(n) >= 10_000 ? `$${NUM(n / 1000, 1)} k` : MONEY(n));

function ChartCard({ title, icon, children }: { title: string; icon?: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        {icon && <Icon name={icon} className="w-4 h-4 text-cobalt-600" />}
        <h3 className="text-sm font-bold text-cobalt-900">{title}</h3>
      </div>
      {children}
    </Card>
  );
}

export function DashboardView() {
  const [data, setData] = useState<DashData | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d) => (d.error ? setErr(d.error) : setData(d)))
      .catch(() => setErr('No se pudo cargar el dashboard'));
  }, []);

  if (err) return <p className="text-red-600">{err}</p>;
  if (!data) return <div className="py-20 text-center text-slate-400 text-sm sg-pulse">Cargando indicadores…</div>;

  const k = data.kpis;

  return (
    <div className="space-y-6 sg-fade-up">
      <PageHeader
        title="Dashboard ejecutivo"
        subtitle="Indicadores comerciales y técnicos del sistema — información real de cotizaciones"
        actions={<Badge className="bg-acid-300 text-cobalt-950">Datos actualizados en vivo</Badge>}
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard title="Cotizaciones elaboradas" value={NUM(k.elaboradas)} icon="quote" />
        <StatCard title="Enviadas / seguimiento" value={NUM(k.enviadas)} icon="send" />
        <StatCard title="Aceptadas" value={NUM(k.aceptadas)} icon="check" accent />
        <StatCard title="Rechazadas" value={NUM(k.rechazadas)} icon="warn" />
        <StatCard title="Toneladas cotizadas" value={`${NUM(k.tonCotizadas)} t`} icon="scale" />
        <StatCard title="Toneladas contratadas" value={`${NUM(k.tonContratadas)} t`} icon="grain" />
        <StatCard title="Importe cotizado" value={MONEY_C(k.importeCotizado)} icon="chart" />
        <StatCard title="Importe vendido" value={MONEY_C(k.importeVendido)} icon="chart" accent />
        <StatCard title="Ticket promedio" value={MONEY_C(k.ticketPromedio)} icon="scale" />
        <StatCard title="Tasa de conversión" value={`${NUM(k.conversion, 1)} %`} icon="check" />
        <StatCard title="Clientes nuevos (90 días)" value={NUM(k.clientesNuevos)} icon="users" />
        <StatCard title="Pendientes de evaluación técnica" value={NUM(k.pendientesEval)} icon="clipboard" />
        <StatCard title="Ingresos recurrentes proyectados" value={MONEY_C(k.recurringProjected ?? 0)} sub={`${NUM(k.recurringCycles ?? 0)} re-aplicaciones en 12 meses`} icon="history" accent />
        <StatCard title="Programas anuales activos" value={NUM(k.programasActivos ?? 0)} sub="contratos marco" icon="grain" />
        <StatCard title="Alertas de re-aplicación" value={NUM(k.recurringAlerts ?? 0)} sub="ventana o vencidas" icon="warn" />
      </div>

      {/* Idea #5 — alertas de re-aplicación */}
      {(data.alerts?.length ?? 0) > 0 && (
        <Card className="p-4 border-amber-300 bg-amber-50/60">
          <div className="flex items-center gap-2 mb-3">
            <Icon name="warn" className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-bold text-cobalt-900">Alertas de re-aplicación — protección residual por expirar</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {data.alerts!.map((a, i) => (
              <Link key={i} href={`/programas/${a.programId}`} className="flex items-center justify-between gap-3 min-w-0 rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm hover:border-amber-400">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-cobalt-900 truncate">{a.code} · ciclo {a.seq} — {a.client}</p>
                  <p className="text-[12px] text-slate-500">Vence {fmtDate(a.dueDate)}{a.draftFolio ? ` · borrador ${a.draftFolio} listo` : ' · sin borrador de cotización'}</p>
                </div>
                <Badge className={a.daysLeft < 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}>
                  {a.daysLeft < 0 ? `vencido ${Math.abs(a.daysLeft)} d` : `en ${a.daysLeft} d`}
                </Badge>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Gráficas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChartCard title="Toneladas cotizadas por mes" icon="scale">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={data.monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${NUM(Number(v))} t`} />
              <Bar dataKey="toneladas" fill={COBALT} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Ingresos por mes (MXN)" icon="chart">
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={data.monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => MONEY(Number(v))} />
              <Line type="monotone" dataKey="ingresos" stroke={COBALT} strokeWidth={2.5} dot={{ fill: ACID, r: 4, strokeWidth: 0 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Servicios por categoría de producto" icon="catalog">
          <ResponsiveContainer width="100%" height={230}>
            <PieChart>
              <Pie data={data.porCategoria} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>
                {data.porCategoria.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Servicios por tipo de instalación" icon="building">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={data.porInstalacion} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Cotizaciones" fill={COBALT_LT} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Plagas más reportadas" icon="bug">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={data.plagasTop} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Reportes" fill={ACID} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Cotizaciones por vendedor" icon="users">
          <ResponsiveContainer width="100%" height={230}>
            <PieChart>
              <Pie data={data.porVendedor} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>
                {data.porVendedor.map((_, i) => <Cell key={i} fill={[COBALT, ACID][i % 2]} />)}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Cotizaciones por estado" icon="history">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={data.porEstado}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} tickFormatter={(v) => (STATUS_META[v]?.label ?? v).split(' ')[0]} />
              <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [NUM(Number(v)), STATUS_META[String(n)]?.label ?? n]} />
              <Bar dataKey="value" fill={COBALT} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Ingresos recurrentes proyectados (12 meses)" icon="history">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={data.recurringMonthly ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => MONEY(Number(v))} />
              <Bar dataKey="proyectado" fill={ACID} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Conversión comercial (pipeline enviado)" icon="send">
          <div className="h-[230px] flex flex-col justify-center items-center">
            <div className="relative">
              <ResponsiveContainer width={230} height={190}>
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Aceptadas', value: k.aceptadas },
                      { name: 'Restante', value: Math.max(k.elaboradas - k.aceptadas, 0) },
                    ]}
                    dataKey="value"
                    innerRadius={62}
                    outerRadius={85}
                    startAngle={90}
                    endAngle={-270}
                  >
                    <Cell fill={ACID} />
                    <Cell fill="#dbe7fb" />
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-3xl font-bold text-cobalt-900">{NUM(k.conversion, 1)}%</span>
                <span className="text-[11px] text-slate-500">conversión</span>
              </div>
            </div>
            <p className="text-xs text-slate-500">Sobre el pipeline enviado, en seguimiento y cerrado</p>
          </div>
        </ChartCard>
      </div>

      {/* FASE 5 — embudo comercial por etapa y edad del pipeline */}
      {(data.pipeline?.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChartCard title="Embudo comercial por etapa (importe cotizado)" icon="chart">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.pipeline} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                <YAxis type="category" dataKey="stage" width={110} tick={{ fontSize: 10 }} interval={0}
                  tickFormatter={(v) => (STATUS_META[String(v)]?.label ?? String(v)).split(' ').slice(0, 2).join(' ')} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v, _n, p) => [`${NUM(Number(v))} · ${MONEY_C((p?.payload as { importe: number }).importe)}`, STATUS_META[String((p?.payload as { stage: string }).stage)]?.label ?? '']} />
                <Bar dataKey="count" name="Cotizaciones" radius={[0, 6, 6, 0]}>
                  {data.pipeline!.map((s, i) => <Cell key={i} fill={s.stage === 'ACEPTADA' ? ACID : COBALT_LT} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p className="text-[11px] text-slate-400 mt-1">Barras: número de cotizaciones por etapa · tooltip: folios e importe acumulado en MXN</p>
          </ChartCard>

          <ChartCard title="Edad promedio del pipeline abierto por etapa" icon="history">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.edadPipeline} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
                <YAxis type="category" dataKey="stage" width={110} tick={{ fontSize: 10 }} interval={0}
                  tickFormatter={(v) => (STATUS_META[String(v)]?.label ?? String(v)).split(' ').slice(0, 2).join(' ')} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${NUM(Number(v))} días promedio`, 'Antigüedad']} />
                <Bar dataKey="diasPromedio" name="Días promedio" fill={COBALT} radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <p className="text-[11px] text-slate-400 mt-1">Detecta etapas donde las oportunidades se estancan y requieren gestión activa</p>
          </ChartCard>
        </div>
      )}

      {/* FASE 5 — rendimiento por vendedor y top de clientes */}
      {(data.vendedores?.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChartCard title="Rendimiento por vendedor" icon="users">
            <div className="overflow-x-auto sg-scroll-x">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-2 font-semibold">Vendedor</th>
                    <th className="py-2 px-2 font-semibold text-right">Cotiz.</th>
                    <th className="py-2 px-2 font-semibold text-right">Acep.</th>
                    <th className="py-2 px-2 font-semibold text-right">Conv.</th>
                    <th className="py-2 px-2 font-semibold text-right">Vendido</th>
                  </tr>
                </thead>
                <tbody>
                  {data.vendedores!.map((v, i) => (
                    <tr key={i} className={`border-b border-slate-100 ${i === 0 && v.vendido > 0 ? 'bg-acid-300/25' : ''}`}>
                      <td className="py-2 pr-2 font-medium text-cobalt-900">{v.name}{i === 0 && v.vendido > 0 ? ' ★' : ''}</td>
                      <td className="py-2 px-2 text-right">{NUM(v.elaboradas)}</td>
                      <td className="py-2 px-2 text-right">{NUM(v.aceptadas)}</td>
                      <td className="py-2 px-2 text-right">{NUM(v.conversion, 1)}%</td>
                      <td className="py-2 px-2 text-right font-semibold">{MONEY_C(v.vendido)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">Ordenado por importe vendido · ★ mejor desempeño · conversion sobre cotizaciones elaboradas</p>
          </ChartCard>

          {(data.clientesTop?.length ?? 0) > 0 && (
            <ChartCard title="Top clientes por importe vendido" icon="building">
              <div className="overflow-x-auto sg-scroll-x">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-2 font-semibold">Cliente</th>
                      <th className="py-2 px-2 font-semibold text-right">Cotiz.</th>
                      <th className="py-2 px-2 font-semibold text-right">Vendido</th>
                      <th className="py-2 px-2 font-semibold text-right">Última</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.clientesTop!.map((c, i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-2 pr-2 font-medium text-cobalt-900 max-w-[180px] truncate">{c.name}</td>
                        <td className="py-2 px-2 text-right">{NUM(c.cotizaciones)}</td>
                        <td className="py-2 px-2 text-right font-semibold">{c.vendido > 0 ? MONEY_C(c.vendido) : '—'}</td>
                        <td className="py-2 px-2 text-right text-slate-500">{fmtDate(c.ultima)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-400 mt-2">Base para prioridad de visita y ofertas de programa anual de conservación</p>
            </ChartCard>
          )}
        </div>
      )}

      {/* FASE 5 — alertas operativas de seguimiento, vigencia, validación y pre-solicitudes */}
      {(data.operativas?.length ?? 0) > 0 && (
        <Card className="p-4 border-cobalt-200 bg-cobalt-50/40">
          <div className="flex items-center gap-2 mb-3">
            <Icon name="warn" className="w-4 h-4 text-cobalt-600" />
            <h3 className="text-sm font-bold text-cobalt-900">Alertas operativas — acción comercial requerida</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {data.operativas!.map((o, i) => (
              <Link key={i} href={o.href} className="flex items-center justify-between gap-3 min-w-0 rounded-lg border border-cobalt-100 bg-white px-3 py-2 text-sm hover:border-cobalt-400">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-cobalt-900 truncate">
                    <span className="text-[10px] font-bold tracking-wide text-slate-500 mr-1.5">{o.tipo}</span>{o.folio} — {o.titulo}
                  </p>
                  <p className="text-[12px] text-slate-500 capitalize">{o.detalle}</p>
                </div>
                <Badge className={o.severidad === 'alta' ? 'bg-red-100 text-red-700' : 'bg-cobalt-100 text-cobalt-800'}>
                  {o.dias < 0 ? `${Math.abs(o.dias)} d vencido` : `${o.dias} d`}
                </Badge>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <p className="text-[11px] text-slate-400">
        Margen promedio ponderado (módulo de rentabilidad, visible para roles autorizados): {NUM(k.margenPromedio, 1)}%
        · Última sincronización: {fmtDateTime(new Date())}
      </p>
    </div>
  );
}
