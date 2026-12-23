'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader, Card, Badge, Button, Icon, Input, Select, Modal, Field, Textarea } from '@/components/ui';
import { MONEY, NUM, STATUS_META, STATUS_FLOW, fmtDate } from '@/lib/constants';

interface Row {
  id: string; folio: string; status: string; productCategory: string; serviceType: string | null;
  tons: number; m3: number; total: number; facilityType: string | null; facilityCount: number;
  createdAt: string; updatedAt: string; validUntil: string;
  client: { name: string; city: string | null; state: string | null };
  user: { name: string };
  pests: { commonName: string }[];
  lots: { productName: string }[];
}

export function HistoryTable({ canWrite }: { canWrite?: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [rejectModal, setRejectModal] = useState<Row | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (mine) params.set('mine', '1');
    const res = await fetch(`/api/quotes?${params}`);
    const data = await res.json();
    setRows(data.quotes ?? []);
    setLoading(false);
  }, [q, status, mine]);

  useEffect(() => {
    const t = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  async function changeStatus(row: Row, newStatus: string, notes?: string) {
    const res = await fetch(`/api/quotes/${row.id}/status`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, notes }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error ?? 'No se pudo actualizar el estado');
      return;
    }
    setRejectModal(null);
    setRejectNote('');
    load();
  }

  async function duplicate(row: Row) {
    const res = await fetch(`/api/quotes/${row.id}/duplicate`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) router.push(`/cotizador/${data.id}`);
  }

  async function remove(row: Row) {
    if (!confirm(`¿Eliminar la cotización ${row.folio}? Esta acción no puede deshacerse.`)) return;
    const res = await fetch(`/api/quotes/${row.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) { alert(data.error ?? 'No se pudo eliminar'); return; }
    load();
  }

  return (
    <div className="sg-fade-up">
      <PageHeader
        title="Historial de cotizaciones"
        subtitle="Busca, filtra, abre, duplica y descarga propuestas — conserva versiones aceptadas"
        actions={
          canWrite && (
            <Link href="/cotizador"><Button variant="accent"><Icon name="plus" className="w-4 h-4" />Nueva cotización</Button></Link>
          )
        }
      />

      <Card className="p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Icon name="search" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input placeholder="Buscar folio, cliente o razón social…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full md:max-w-[240px]">
          <option value="">Todos los estados</option>
          {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        <button
          onClick={() => setMine((m) => !m)}
          className={`rounded-lg px-3 py-2 text-xs font-semibold border ${mine ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-300 text-slate-600'}`}
        >
          Solo mías
        </button>
        <span className="text-xs text-slate-400 ml-auto">{rows.length} cotizaciones</span>
      </Card>

      {/* Tabla (desktop) */}
      <Card className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-cobalt-900 text-white text-left">
              <th className="px-3 py-2.5 rounded-tl-xl font-semibold text-xs">Folio</th>
              <th className="px-3 py-2.5 font-semibold text-xs">Cliente</th>
              <th className="px-3 py-2.5 font-semibold text-xs">Producto</th>
              <th className="px-3 py-2.5 font-semibold text-xs text-right">Cantidad</th>
              <th className="px-3 py-2.5 font-semibold text-xs">Instalación</th>
              <th className="px-3 py-2.5 font-semibold text-xs">Plaga</th>
              <th className="px-3 py-2.5 font-semibold text-xs text-right">Importe</th>
              <th className="px-3 py-2.5 font-semibold text-xs">Estado</th>
              <th className="px-3 py-2.5 font-semibold text-xs">Fecha</th>
              <th className="px-3 py-2.5 rounded-tr-xl font-semibold text-xs text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={10} className="px-3 py-10 text-center text-slate-400 sg-pulse">Cargando cotizaciones…</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={10} className="px-3 py-10 text-center text-slate-400">Sin resultados</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 hover:bg-cobalt-50/50">
                <td className="px-3 py-2.5">
                  <Link href={`/historial/${r.id}`} className="font-bold text-cobalt-700 hover:underline">{r.folio}</Link>
                  <p className="text-[10px] text-slate-400">{r.user.name}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-slate-700">{r.client.name}</p>
                  <p className="text-[10px] text-slate-400">{r.client.city}, {r.client.state}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p className="text-slate-600">{r.lots[0]?.productName ?? '—'}</p>
                  <Badge className={`mt-0.5 ${r.productCategory === 'MADERA' ? 'bg-amber-100 text-amber-800' : 'bg-cobalt-50 text-cobalt-700'}`}>{r.productCategory === 'MADERA' ? 'Madera' : 'Grano'}</Badge>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                  {r.productCategory === 'MADERA' ? `${NUM(r.m3)} m³` : `${NUM(r.tons)} t`}
                </td>
                <td className="px-3 py-2.5 text-slate-600 text-xs">{r.facilityType ?? '—'}{r.facilityCount > 1 ? ` ×${r.facilityCount}` : ''}</td>
                <td className="px-3 py-2.5 text-slate-600 text-xs">{r.pests[0]?.commonName ?? '—'}</td>
                <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-cobalt-800">{MONEY(r.total)}</td>
                <td className="px-3 py-2.5"><Badge className={STATUS_META[r.status]?.cls ?? 'bg-slate-200'}>{STATUS_META[r.status]?.label ?? r.status}</Badge></td>
                <td className="px-3 py-2.5 text-xs text-slate-500">{fmtDate(r.createdAt)}</td>
                <td className="px-3 py-2.5">
                  <div className="flex justify-end gap-1">
                    <Link href={`/cotizador/${r.id}`} title="Editar"><Button variant="ghost" size="sm" className="px-2"><Icon name="edit" className="w-4 h-4" /></Button></Link>
                    <Link href={`/historial/${r.id}`} title="Ver detalle"><Button variant="ghost" size="sm" className="px-2"><Icon name="eye" className="w-4 h-4" /></Button></Link>
                    <button onClick={() => duplicate(r)} title="Duplicar" className="p-1.5 rounded text-cobalt-600 hover:bg-cobalt-50"><Icon name="dup" className="w-4 h-4" /></button>
                    <button onClick={() => remove(r)} title="Eliminar" className="p-1.5 rounded text-red-500 hover:bg-red-50"><Icon name="trash" className="w-4 h-4" /></button>
                    {canWrite && (STATUS_FLOW[r.status]?.length ?? 0) > 0 && (
                      <select
                        onChange={(e) => {
                          const s = e.target.value;
                          if (s === 'RECHAZADA') { setRejectModal(r); return; }
                          if (s) changeStatus(r, s);
                        }}
                        value=""
                        className="text-xs border border-slate-300 rounded px-1.5 py-1 text-cobalt-700 bg-white"
                        title="Cambiar estado"
                      >
                        <option value="">Estado →</option>
                        {STATUS_FLOW[r.status].map((s) => <option key={s} value={s}>{STATUS_META[s]?.label ?? s}</option>)}
                      </select>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Tarjetas (móvil) */}
      <div className="md:hidden space-y-2.5">
        {loading && <Card className="px-3 py-10 text-center text-slate-400 sg-pulse">Cargando cotizaciones…</Card>}
        {!loading && rows.length === 0 && <Card className="px-3 py-10 text-center text-slate-400">Sin resultados</Card>}
        {rows.map((r) => (
          <Card key={r.id} className="p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/historial/${r.id}`} className="inline-flex items-center min-h-[44px] font-bold text-cobalt-700 text-base hover:underline">{r.folio}</Link>
                <p className="text-[10px] text-slate-400">{r.user.name} · {fmtDate(r.createdAt)}</p>
              </div>
              <Badge className={`shrink-0 ${STATUS_META[r.status]?.cls ?? 'bg-slate-200'}`}>{STATUS_META[r.status]?.label ?? r.status}</Badge>
            </div>
            <div className="mt-2 min-w-0">
              <p className="font-semibold text-slate-700 truncate">{r.client.name}</p>
              <p className="text-[11px] text-slate-400 truncate">{r.client.city}, {r.client.state}</p>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <Badge className={r.productCategory === 'MADERA' ? 'bg-amber-100 text-amber-800' : 'bg-cobalt-50 text-cobalt-700'}>{r.productCategory === 'MADERA' ? 'Madera' : 'Grano'}</Badge>
                <span className="text-xs text-slate-500 tabular-nums">{r.productCategory === 'MADERA' ? `${NUM(r.m3)} m³` : `${NUM(r.tons)} t`}</span>
                <span className="text-xs text-slate-400 truncate">{r.facilityType ?? ''}{r.facilityCount > 1 ? ` ×${r.facilityCount}` : ''}</span>
              </div>
              <span className="font-bold text-cobalt-800 tabular-nums shrink-0">{MONEY(r.total)}</span>
            </div>
            <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
              <div className="flex items-center gap-0.5 flex-wrap">
                <Link href={`/cotizador/${r.id}`} title="Editar"><Button variant="ghost" size="sm" className="h-11 w-11 p-0"><Icon name="edit" className="w-4 h-4" /></Button></Link>
                <Link href={`/historial/${r.id}`} title="Ver detalle"><Button variant="ghost" size="sm" className="h-11 w-11 p-0"><Icon name="eye" className="w-4 h-4" /></Button></Link>
                <button onClick={() => duplicate(r)} title="Duplicar" className="h-11 w-11 flex items-center justify-center rounded text-cobalt-600 hover:bg-cobalt-50"><Icon name="dup" className="w-4 h-4" /></button>
                <button onClick={() => remove(r)} title="Eliminar" className="h-11 w-11 flex items-center justify-center rounded text-red-500 hover:bg-red-50"><Icon name="trash" className="w-4 h-4" /></button>
              </div>
              {canWrite && (STATUS_FLOW[r.status]?.length ?? 0) > 0 && (
                <select
                  onChange={(e) => {
                    const s = e.target.value;
                    if (s === 'RECHAZADA') { setRejectModal(r); return; }
                    if (s) changeStatus(r, s);
                  }}
                  value=""
                  className="text-xs border border-slate-300 rounded px-2.5 py-2 min-h-[44px] text-cobalt-700 bg-white"
                  title="Cambiar estado"
                >
                  <option value="">Estado →</option>
                  {STATUS_FLOW[r.status].map((s) => <option key={s} value={s}>{STATUS_META[s]?.label ?? s}</option>)}
                </select>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title={`Rechazar ${rejectModal?.folio ?? ''}`}>
        <Field label="Motivo del rechazo">
          <Textarea rows={3} value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="Precio fuera de presupuesto, posposición, servicio interno…" />
        </Field>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => setRejectModal(null)}>Cancelar</Button>
          <Button variant="danger" onClick={() => rejectModal && changeStatus(rejectModal, 'RECHAZADA', rejectNote)}>Registrar rechazo</Button>
        </div>
      </Modal>
    </div>
  );
}
