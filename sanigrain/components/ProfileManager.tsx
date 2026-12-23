'use client';

import { useState } from 'react';
import { PageHeader, Card, Badge, Button, Icon, Input, Field } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/constants';

export interface SellerProfile {
  id: string; name: string; email: string; role: string;
  phone: string | null; title: string | null; zone: string | null; certification: string | null;
}

// Campos del perfil del vendedor que se imprimen en cotizaciones / PDF / expediente.
// Si están vacíos se listan como pendientes: el sistema NO inventa datos.
const PROF_FIELDS: Array<[keyof SellerProfile, string, string]> = [
  ['title', 'Cargo', 'Ej. Ejecutivo comercial · Supervisor técnico'],
  ['phone', 'Teléfono directo / WhatsApp', 'Ej. +52 55 1234 5678'],
  ['zone', 'Zona / territorio asignado', 'Ej. Bajío (Gto., Qro., SLP)'],
  ['certification', 'Credencial o cédula técnica', 'Ej. Cédula profesional, certificado SENASA/OISA'],
];

function isPending(v: string | null | undefined): boolean {
  return !String(v ?? '').trim();
}

export function ProfileManager({ initialProfile }: { initialProfile: SellerProfile }) {
  const [form, setForm] = useState(initialProfile);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof SellerProfile, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const pending = PROF_FIELDS.filter(([k]) => isPending(form[k] as string | null));

  async function save() {
    setSaving(true); setError('');
    const res = await fetch('/api/profile', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (res.ok) {
      const d = await res.json();
      setForm(d.profile);
      setSaved(true); setTimeout(() => setSaved(false), 2500);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('sg-profile-updated'));
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Error al guardar');
    }
  }

  const contactLine = [
    form.title, form.phone, form.email,
  ].filter((s) => String(s ?? '').trim()).join(' · ');

  return (
    <div className="sg-fade-up">
      <PageHeader
        title="Mi perfil — datos del vendedor"
        subtitle="Información profesional que se imprime en tus cotizaciones, PDF, expediente y seguimiento"
        actions={saved && <Badge className="bg-acid-300 text-cobalt-950">Guardado</Badge>}
      />

      {pending.length > 0 ? (
        <Card className="p-4 mb-4 max-w-3xl border-amber-300 bg-amber-50">
          <div className="flex items-start gap-3">
            <Icon name="warn" className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-bold text-amber-900">Datos pendientes de capturar ({pending.length})</p>
              <p className="text-amber-800 text-[13px] mt-0.5">
                Cáptura aquí tus <b>datos reales</b> — el sistema no los inventa y no los imprimirá hasta que los escribas.
                Aparecen en la portada de la propuesta y en el bloque de contacto del PDF:
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {pending.map(([k, label]) => (
                  <span key={k} className="rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-semibold px-2.5 py-0.5">
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="p-4 mb-4 max-w-3xl border-emerald-200 bg-emerald-50">
          <div className="flex items-center gap-2 text-sm">
            <Icon name="check" className="w-4 h-4 text-emerald-600" />
            <p className="font-semibold text-emerald-900">Perfil completo — tus datos reales ya se imprimen en las cotizaciones.</p>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-full bg-cobalt-600 flex items-center justify-center text-sm font-bold text-acid-400 shrink-0">
              {form.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
            </div>
            <div>
              <p className="font-bold text-cobalt-900">{form.name}</p>
              <p className="text-xs text-slate-500">{ROLE_LABELS[form.role] ?? form.role} · {form.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Nombre completo *"><Input value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Correo (sesión, no editable)"><Input value={form.email} disabled className="opacity-70" /></Field>
            {PROF_FIELDS.map(([k, label, ph]) => (
              <Field key={k} label={label}>
                <Input value={String(form[k] ?? '')} placeholder={isPending(form[k] as string | null) ? ph : ''} onChange={(e) => set(k, e.target.value)} />
              </Field>
            ))}
          </div>
          {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
          <div className="flex items-center justify-between mt-5 flex-wrap gap-3">
            <p className="text-[11px] text-slate-500 max-w-sm">
              El correo y el rol se gestionan en Configuración → Usuarios (admin). Los datos aquí capturados son personales y reales.
            </p>
            <Button variant="accent" onClick={save} disabled={saving} className="min-w-[44px]">
              <Icon name="check" className="w-4 h-4" /> {saving ? 'Guardando…' : 'Guardar mis datos'}
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <p className="sg-label">Vista previa — así aparece en la propuesta</p>
          <div className="mt-2 rounded-lg border border-cobalt-100 bg-cobalt-50/60 p-4 text-sm">
            <p className="text-[11px] uppercase tracking-wide text-cobalt-700 font-bold mb-1">Elaborada por</p>
            <p className="font-bold text-cobalt-900">{form.name}</p>
            <p className="text-[12px] text-cobalt-800 mt-0.5">{contactLine || <span className="italic text-slate-400">Captura tus datos para mostrarlos aquí</span>}</p>
            {form.zone && <p className="text-[12px] text-cobalt-800 mt-0.5">Zona: {form.zone}</p>}
            {form.certification && <p className="text-[12px] text-cobalt-800 mt-0.5">Credencial: {form.certification}</p>}
          </div>
          <ul className="mt-4 space-y-2 text-[12px] text-slate-600">
            <li className="flex gap-2"><Icon name="check" className="w-4 h-4 text-acid-500 shrink-0 mt-0.5" /> Portada del PDF: bloque «Elaborada por»</li>
            <li className="flex gap-2"><Icon name="check" className="w-4 h-4 text-acid-500 shrink-0 mt-0.5" /> Detalle de cotización en la app</li>
            <li className="flex gap-2"><Icon name="check" className="w-4 h-4 text-acid-500 shrink-0 mt-0.5" /> Expediente público con QR</li>
            <li className="flex gap-2"><Icon name="check" className="w-4 h-4 text-acid-500 shrink-0 mt-0.5" /> Seguimiento comercial (llamadas)</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
