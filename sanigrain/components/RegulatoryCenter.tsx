'use client';

import { useState } from 'react';
import { PageHeader, Card, Badge, Select, Textarea, Button, Icon } from '@/components/ui';
import { REG_STATUS } from '@/lib/constants';

interface Doc {
  id: string; code: string; name: string; institution: string; publishedAt: string | null; lastReview: string | null;
  status: string; scope: string; obligations: string; relevantSections: string; sourceUrl: string; notes: string | null; category: string;
}

const CATS = [
  { key: 'ALL', label: 'Todos' },
  { key: 'GRANO', label: 'Granos almacenados' },
  { key: 'MADERA', label: 'Madera y embalaje' },
  { key: 'GENERAL', label: 'Seguridad y general' },
];

export function RegulatoryCenter({ docs }: { docs: Doc[] }) {
  const [cat, setCat] = useState('ALL');
  const [open, setOpen] = useState<string | null>(docs[0]?.id ?? null);
  const [draft, setDraft] = useState<Record<string, { status: string; notes: string }>>({});

  async function updateStatus(id: string, status: string, notes: string) {
    await fetch(`/api/regulatory?id=${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, notes }) });
    window.location.reload();
  }

  const filtered = cat === 'ALL' ? docs : docs.filter((d) => d.category === cat);

  return (
    <div className="sg-fade-up">
      <PageHeader
        title="MEXICO GRAIN REGULATORY CENTER"
        subtitle="Centro normativo mexicano — información verificable, actualizable y diferenciada por ámbito de aplicación"
      />

      <div className="flex flex-wrap gap-1.5 mb-4">
        {CATS.map((c) => (
          <button key={c.key} onClick={() => setCat(c.key)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold border transition-colors ${
              cat === c.key ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'
            }`}>{c.label}</button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filtered.map((d) => {
          const st = REG_STATUS[d.status];
          const isOpen = open === d.id;
          return (
            <Card key={d.id} className="overflow-hidden">
              <button onClick={() => setOpen(isOpen ? null : d.id)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-cobalt-50/50">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${d.category === 'MADERA' ? 'bg-amber-50 text-amber-700' : d.category === 'GRANO' ? 'bg-cobalt-50 text-cobalt-600' : 'bg-slate-100 text-slate-600'}`}>
                  <Icon name="book" className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-cobalt-900">{d.code}</p>
                  <p className="text-xs text-slate-500 truncate">{d.name}</p>
                </div>
                <Badge className={st?.cls ?? 'bg-slate-200'}>{st?.label ?? d.status}</Badge>
                <Icon name={isOpen ? 'close' : 'plus'} className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {isOpen && (
                <div className="px-5 pb-4 pt-1 border-t border-slate-100 sg-fade-up">
                  <dl className="text-[13px] text-slate-600 space-y-2 mt-3">
                    <div><dt className="font-semibold text-cobalt-800 inline">Institución: </dt><dd className="inline">{d.institution}</dd></div>
                    {d.publishedAt && <div><dt className="font-semibold text-cobalt-800 inline">Publicación: </dt><dd className="inline">{d.publishedAt}</dd></div>}
                    <div><dt className="font-semibold text-cobalt-800 inline">Campo de aplicación: </dt><dd className="inline">{d.scope}</dd></div>
                    <div><dt className="font-semibold text-cobalt-800 inline">Obligaciones identificadas: </dt><dd className="inline">{d.obligations}</dd></div>
                    <div><dt className="font-semibold text-cobalt-800 inline">Apartados relevantes: </dt><dd className="inline">{d.relevantSections}</dd></div>
                    {d.sourceUrl && (
                      <div>
                        <dt className="font-semibold text-cobalt-800 inline">Fuente oficial: </dt>
                        <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-cobalt-600 hover:underline break-all">{d.sourceUrl}</a>
                      </div>
                    )}
                    {d.notes && <div><dt className="font-semibold text-cobalt-800 inline">Notas de revisión: </dt><dd className="inline">{d.notes}</dd></div>}
                  </dl>
                  {d.status === 'PENDIENTE_REVISION' && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mt-3">
                      Vigencia no verificada: el sistema no presenta esta disposición como vigente hasta que un administrador la valide.
                    </p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-400 mt-4">
        El chatbot no presenta como vigente ninguna disposición cuya vigencia no haya sido comprobada. Los administradores actualizan los estados de revisión en este módulo.
      </p>
    </div>
  );
}
