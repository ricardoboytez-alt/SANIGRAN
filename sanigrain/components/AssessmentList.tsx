'use client';

import Link from 'next/link';
import { PageHeader, Card, Badge } from '@/components/ui';
import { NUM, ASSESSMENT_STATUS, STATUS_META, fmtDateTime } from '@/lib/constants';

interface Row {
  id: string; folio: string; status: string; productCategory: string; tons: number; facilityType: string | null;
  client: { name: string };
  pests: { commonName: string }[];
  assessment: { status: string; updatedAt: string; validatedAt: string | null } | null;
}

export function AssessmentList({ quotes, canValidate }: { quotes: Row[]; canValidate: boolean }) {
  const pendientes = quotes.filter((q) => !q.assessment || ['PENDIENTE_INSPECCION', 'REQUIERE_ESPECIALIZADA'].includes(q.assessment.status));
  const listas = quotes.filter((q) => q.assessment?.status === 'COMPLETA');
  const bloqueadas = quotes.filter((q) => q.assessment && ['NO_APTA', 'NO_AUTORIZADA'].includes(q.assessment.status));

  return (
    <div className="sg-fade-up">
      <PageHeader
        title="GRAIN TECHNICAL ASSESSMENT"
        subtitle="Evaluación técnica inteligente — determina si hay información suficiente para una propuesta técnica preliminar"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
        <Card className="p-4"><p className="text-xs font-semibold text-slate-500 uppercase">Pendientes de información</p><p className="text-2xl font-bold text-amber-600">{pendientes.length}</p></Card>
        <Card className="p-4"><p className="text-xs font-semibold text-slate-500 uppercase">Información completa</p><p className="text-2xl font-bold text-emerald-600">{listas.length}</p></Card>
        <Card className="p-4"><p className="text-xs font-semibold text-slate-500 uppercase">No aptas / no autorizadas</p><p className="text-2xl font-bold text-red-600">{bloqueadas.length}</p></Card>
      </div>

      {canValidate && (
        <p className="text-xs text-cobalt-800 bg-cobalt-50 border border-cobalt-100 rounded-lg px-3 py-2 mb-4">
          Como supervisor técnico puedes completar la checklist documental, aprobar la validación técnica o marcar evaluaciones como NO AUTORIZADAS. Las dosis y condiciones operativas nunca se definen en este módulo.
        </p>
      )}

      <Card className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-cobalt-900 text-white text-left text-xs">
              <th className="px-3 py-2.5 rounded-tl-xl font-semibold">Folio</th>
              <th className="px-3 py-2.5 font-semibold">Cliente</th>
              <th className="px-3 py-2.5 font-semibold">Tonelaje</th>
              <th className="px-3 py-2.5 font-semibold">Plagas</th>
              <th className="px-3 py-2.5 font-semibold">Estado cotización</th>
              <th className="px-3 py-2.5 font-semibold">Evaluación</th>
              <th className="px-3 py-2.5 rounded-tr-xl font-semibold">Actualizada</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((q) => (
              <tr key={q.id} className="border-t border-slate-100 hover:bg-cobalt-50/50">
                <td className="px-3 py-2.5">
                  <Link href={`/evaluaciones/${q.id}`} className="font-bold text-cobalt-700 hover:underline">{q.folio}</Link>
                </td>
                <td className="px-3 py-2.5 text-slate-600">{q.client.name}</td>
                <td className="px-3 py-2.5 tabular-nums text-slate-600">{NUM(q.tons)} t</td>
                <td className="px-3 py-2.5 text-xs text-slate-500">{q.pests.map((p) => p.commonName).join(', ') || '—'}</td>
                <td className="px-3 py-2.5"><Badge className={STATUS_META[q.status]?.cls ?? 'bg-slate-200'}>{STATUS_META[q.status]?.label ?? q.status}</Badge></td>
                <td className="px-3 py-2.5">
                  <Badge className={q.assessment ? ASSESSMENT_STATUS[q.assessment.status]?.cls ?? 'bg-slate-200' : 'bg-stone-200 text-stone-600'}>
                    {q.assessment ? ASSESSMENT_STATUS[q.assessment.status]?.label ?? q.assessment.status : 'Sin evaluación'}
                  </Badge>
                </td>
                <td className="px-3 py-2.5 text-xs text-slate-500">{q.assessment ? fmtDateTime(q.assessment.updatedAt) : '—'}</td>
              </tr>
            ))}
            {quotes.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-slate-400">Sin cotizaciones para evaluar</td></tr>}
          </tbody>
        </table>
      </Card>

      {/* Tarjetas (móvil) */}
      <div className="md:hidden space-y-2.5">
        {quotes.length === 0 && <Card className="px-3 py-10 text-center text-slate-400">Sin cotizaciones para evaluar</Card>}
        {quotes.map((q) => (
          <Card key={q.id} className="p-3.5">
            <div className="flex items-start justify-between gap-2">
              <Link href={`/evaluaciones/${q.id}`} className="font-bold text-cobalt-700 text-base hover:underline">{q.folio}</Link>
              <Badge className={`shrink-0 ${q.assessment ? ASSESSMENT_STATUS[q.assessment.status]?.cls ?? 'bg-slate-200' : 'bg-stone-200 text-stone-600'}`}>
                {q.assessment ? ASSESSMENT_STATUS[q.assessment.status]?.label ?? q.assessment.status : 'Sin evaluación'}
              </Badge>
            </div>
            <p className="mt-1.5 font-semibold text-slate-700 truncate">{q.client.name}</p>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-500 tabular-nums">{NUM(q.tons)} t</span>
              <Badge className={`shrink-0 ${STATUS_META[q.status]?.cls ?? 'bg-slate-200'}`}>{STATUS_META[q.status]?.label ?? q.status}</Badge>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 min-w-0">
              <span className="font-semibold text-slate-600">Plagas: </span>
              {q.pests.map((p) => p.commonName).join(', ') || '—'}
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              Actualizada: {q.assessment ? fmtDateTime(q.assessment.updatedAt) : '—'}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
