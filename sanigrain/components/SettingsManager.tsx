'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageHeader, Card, Badge, Button, Icon, Input, Select, Field, Modal } from '@/components/ui';
import { MONEY, ROLE_LABELS } from '@/lib/constants';

interface Settings {
  id: string; nombreComercial: string; razonSocial: string | null; rfc: string | null; domicilio: string | null;
  phone: string | null; email: string | null; web: string | null; bankData: string | null;
  validityDays: number; ivaRate: number; terms: string | null; pdfIntro: string | null;
  signatureName: string | null; signatureTitle: string | null; responsibleTechnical: string | null;
}
interface Tariff { id: string; mode: string; scope: string | null; label: string; price: number; minService: number; active: boolean; }
interface UserRow { id: string; name: string; email: string; role: string; active: boolean; phone: string | null; title: string | null; zone: string | null; certification: string | null; }

// Campos comerciales del vendedor que se imprimen en cotizaciones, PDF y expediente.
// El admin puede configurarlos aquí; el sistema nunca los inventa.
const SELLER_FIELDS: Array<[keyof UserRow, string]> = [
  ['title', 'Cargo'],
  ['phone', 'Teléfono directo / WhatsApp'],
  ['zone', 'Zona / territorio'],
  ['certification', 'Credencial o cédula'],
];

function missingSellerFields(u: UserRow): string[] {
  return SELLER_FIELDS.filter(([k]) => !String(u[k] ?? '').trim()).map(([, label]) => label);
}

const MODES = ['TONELADA', 'M3', 'SILO', 'BODEGA', 'LOTE', 'INSPECCION', 'MONITOREO', 'VISITA', 'KM'];

// Campos de empresa que se imprimen en el PDF: se consideran pendientes si están
// vacíos o si aún contienen el marcador demo («(dato demo — corregir)»). No se
// inventa ningún dato: el banner solo lista lo que el administrador debe capturar.
const DEMO_MARKER = /(dato|datos) demo|corregir/i;
const PENDING_FIELDS: Array<[keyof Settings, string]> = [
  ['razonSocial', 'Razón social'],
  ['rfc', 'RFC'],
  ['domicilio', 'Domicilio fiscal'],
  ['phone', 'Teléfono'],
  ['email', 'Correo de contacto'],
  ['bankData', 'Datos bancarios / CLABE'],
  ['signatureName', 'Nombre de firma'],
  ['signatureTitle', 'Cargo de firma'],
  ['responsibleTechnical', 'Responsable técnico'],
];

function isPending(v: string | number | null | undefined): boolean {
  const s = String(v ?? '').trim();
  return !s || DEMO_MARKER.test(s);
}

export function SettingsManager({ initialSettings }: { initialSettings: Settings }) {
  const [tab, setTab] = useState<'empresa' | 'tarifas' | 'usuarios'>('empresa');
  const [form, setForm] = useState(initialSettings);
  const [saved, setSaved] = useState(false);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [tariffModal, setTariffModal] = useState<null | Record<string, unknown>>(null);
  const [userModal, setUserModal] = useState<null | Record<string, unknown>>(null);

  useEffect(() => {
    fetch('/api/tariffs').then((r) => r.json()).then((d) => setTariffs(d.tariffs ?? []));
    fetch('/api/users').then((r) => r.json()).then((d) => setUsers(d.users ?? []));
  }, []);

  const set = useCallback((k: keyof Settings, v: unknown) => setForm((f) => ({ ...f, [k]: v })), []);

  const pendingFiscal = PENDING_FIELDS.filter(([k]) => isPending(form[k]));

  const demoHint = (v: string | null | undefined) =>
    isPending(v) && String(v ?? '').trim() ? 'Contiene un dato demo — corrígelo con la información real' : undefined;

  async function saveCompany() {
    const res = await fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    if (res.ok) { setSaved(true); setTimeout(() => setSaved(false), 2500); }
    else alert((await res.json()).error ?? 'Error al guardar');
  }

  async function saveTariff(item: Record<string, unknown>) {
    const isNew = !item.id;
    const res = await fetch(`/api/tariffs${isNew ? '' : `?id=${item.id}`}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (res.ok) {
      const d = await res.json();
      setTariffs((p) => (isNew ? [...p, d.tariff] : p.map((x) => (x.id === d.tariff.id ? d.tariff : x))));
      setTariffModal(null);
    } else alert((await res.json()).error ?? 'Error');
  }

  async function deleteTariff(id: string) {
    if (!confirm('¿Eliminar esta tarifa?')) return;
    const res = await fetch(`/api/tariffs?id=${id}`, { method: 'DELETE' });
    if (res.ok) setTariffs((p) => p.filter((x) => x.id !== id));
  }

  async function saveUser(item: Record<string, unknown>) {
    const isNew = !item.id;
    const res = await fetch(`/api/users${isNew ? '' : `?id=${item.id}`}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (res.ok) {
      const d = await res.json();
      setUsers((p) => (isNew ? [...p, d.user] : p.map((x) => (x.id === d.user.id ? d.user : x))));
      setUserModal(null);
    } else alert((await res.json()).error ?? 'Error');
  }

  async function toggleUser(u: UserRow) {
    const res = await fetch(`/api/users?id=${u.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !u.active }) });
    if (res.ok) setUsers((p) => p.map((x) => (x.id === u.id ? { ...x, active: !u.active } : x)));
  }

  return (
    <div className="sg-fade-up">
      <PageHeader
        title="Configuración empresarial"
        subtitle="Identidad, motor de precios, vigencia, IVA, firmas y usuarios"
        actions={saved && <Badge className="bg-acid-300 text-cobalt-950">Guardado</Badge>}
      />

      {/* Pendientes fiscales: estos valores se imprimen en las cotizaciones PDF */}
      {pendingFiscal.length > 0 ? (
        <Card className="p-4 mb-4 max-w-3xl border-amber-300 bg-amber-50">
          <div className="flex items-start gap-3">
            <Icon name="warn" className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-bold text-amber-900">Datos de empresa pendientes de captura ({pendingFiscal.length})</p>
              <p className="text-amber-800 text-[13px] mt-0.5">
                Estos campos se imprimen en las cotizaciones y el PDF de propuesta; hoy contienen valores demo o están vacíos.
                Cáptura la información real de la empresa (RFC, CLABE bancaria y demás) — el sistema no la inventa:
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {pendingFiscal.map(([k, label]) => (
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
            <p className="font-semibold text-emerald-900">Datos de empresa completos — listos para imprimir en las cotizaciones PDF.</p>
          </div>
        </Card>
      )}

      <div className="flex gap-1.5 mb-4">
        {([['empresa', 'Empresa y PDF'], ['tarifas', 'Motor de precios'], ['usuarios', 'Vendedores y equipo']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`rounded-full px-4 py-2 text-sm font-semibold border ${tab === k ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'empresa' && (
        <Card className="p-5 max-w-3xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Nombre comercial *"><Input value={form.nombreComercial} onChange={(e) => set('nombreComercial', e.target.value)} /></Field>
            <Field label="Razón social"><Input value={form.razonSocial ?? ''} onChange={(e) => set('razonSocial', e.target.value)} /></Field>
            <Field label="RFC" hint={demoHint(form.rfc)}><Input value={form.rfc ?? ''} onChange={(e) => set('rfc', e.target.value)} /></Field>
            <Field label="Teléfono"><Input value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Correo"><Input value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Página web"><Input value={form.web ?? ''} onChange={(e) => set('web', e.target.value)} /></Field>
            <Field label="Domicilio" className="md:col-span-2"><Input value={form.domicilio ?? ''} onChange={(e) => set('domicilio', e.target.value)} /></Field>
            <Field label="Datos bancarios" className="md:col-span-2" hint={demoHint(form.bankData)}><Input value={form.bankData ?? ''} onChange={(e) => set('bankData', e.target.value)} /></Field>
            <Field label="Vigencia de propuestas (días)"><Input type="number" min={1} value={form.validityDays} onChange={(e) => set('validityDays', Number(e.target.value))} /></Field>
            <Field label="IVA (%)"><Input type="number" min={0} max={100} value={form.ivaRate} onChange={(e) => set('ivaRate', Number(e.target.value))} /></Field>
            <Field label="Firma — nombre"><Input value={form.signatureName ?? ''} onChange={(e) => set('signatureName', e.target.value)} /></Field>
            <Field label="Firma — cargo"><Input value={form.signatureTitle ?? ''} onChange={(e) => set('signatureTitle', e.target.value)} /></Field>
            <Field label="Responsable técnico"><Input value={form.responsibleTechnical ?? ''} onChange={(e) => set('responsibleTechnical', e.target.value)} /></Field>
            <Field label="Introducción del PDF"><Input value={form.pdfIntro ?? ''} onChange={(e) => set('pdfIntro', e.target.value)} /></Field>
            <Field label="Términos y condiciones del PDF" className="md:col-span-2"><textarea className="sg-input" rows={5} value={form.terms ?? ''} onChange={(e) => set('terms', e.target.value)} /></Field>
          </div>
          <div className="flex justify-end mt-4">
            <Button variant="accent" onClick={saveCompany}><Icon name="check" className="w-4 h-4" />Guardar configuración</Button>
          </div>
        </Card>
      )}

      {tab === 'tarifas' && (
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-slate-500">El motor de precios toma estas tarifas. No hay precios escritos dentro de los componentes.</p>
            <Button variant="accent" size="sm" onClick={() => setTariffModal({})}><Icon name="plus" className="w-4 h-4" />Nueva tarifa</Button>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="bg-cobalt-900 text-white text-left text-xs"><th className="px-3 py-2 rounded-lg">Modalidad</th><th className="px-3 py-2">Ámbito</th><th className="px-3 py-2">Descripción</th><th className="px-3 py-2 text-right">Precio</th><th className="px-3 py-2 text-right">Mínimo servicio</th><th className="px-3 py-2">Activa</th><th className="px-3 py-2"></th></tr></thead>
            <tbody>
              {tariffs.map((t) => (
                <tr key={t.id} className="border-t border-slate-100">
                  <td className="px-3 py-2"><Badge className="bg-cobalt-50 text-cobalt-800">{t.mode}</Badge></td>
                  <td className="px-3 py-2 text-slate-600 text-xs">{t.scope ?? 'General'}</td>
                  <td className="px-3 py-2 text-slate-600 text-xs">{t.label}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-cobalt-800">{MONEY(t.price)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-500">{t.minService ? MONEY(t.minService) : '—'}</td>
                  <td className="px-3 py-2">{t.active ? <Badge className="bg-emerald-100 text-emerald-800">Sí</Badge> : <Badge className="bg-slate-200">No</Badge>}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => setTariffModal({ ...t })} className="text-cobalt-600 mr-2"><Icon name="edit" className="w-4 h-4" /></button>
                    <button onClick={() => deleteTariff(t.id)} className="text-red-500"><Icon name="trash" className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'usuarios' && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-sm text-slate-500">
              Configura las cuentas y el perfil comercial del equipo — el cargo, teléfono, zona y credencial se imprimen en las cotizaciones, PDF y expediente público.
            </p>
            <Button variant="accent" size="sm" onClick={() => setUserModal({})}><Icon name="plus" className="w-4 h-4" />Nuevo vendedor / usuario</Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead><tr className="bg-cobalt-900 text-white text-left text-xs"><th className="px-3 py-2 rounded-lg">Nombre</th><th className="px-3 py-2">Correo</th><th className="px-3 py-2">Rol</th><th className="px-3 py-2">Perfil comercial</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2"></th></tr></thead>
              <tbody>
                {users.map((u) => {
                  const missing = missingSellerFields(u);
                  return (
                    <tr key={u.id} className="border-t border-slate-100">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-cobalt-900">{u.name}</p>
                        {u.zone && <p className="text-[11px] text-slate-400">{u.zone}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{u.email}</td>
                      <td className="px-3 py-2.5"><Badge className="bg-cobalt-50 text-cobalt-800">{ROLE_LABELS[u.role] ?? u.role}</Badge></td>
                      <td className="px-3 py-2.5">
                        {missing.length === 0 ? (
                          <Badge className="bg-emerald-100 text-emerald-800">Completo</Badge>
                        ) : (
                          <span className="inline-flex flex-wrap gap-1 items-center">
                            <Badge className="bg-amber-100 text-amber-800">Incompleto · {missing.length}</Badge>
                            {missing.slice(0, 2).map((m) => <span key={m} className="text-[10px] text-slate-400">{m}</span>)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">{u.active ? <Badge className="bg-emerald-100 text-emerald-800">Activo</Badge> : <Badge className="bg-slate-200">Inactivo</Badge>}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button onClick={() => setUserModal({ ...u })} title="Editar" className="p-2 text-cobalt-600 hover:bg-cobalt-50 rounded"><Icon name="edit" className="w-4 h-4" /></button>
                        <button onClick={() => toggleUser(u)} className="p-2 rounded text-amber-600 hover:bg-amber-50 text-xs font-semibold">{u.active ? 'Desactivar' : 'Activar'}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!tariffModal} onClose={() => setTariffModal(null)} title={tariffModal?.id ? 'Editar tarifa' : 'Nueva tarifa'}>
        {tariffModal && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Modalidad"><Select value={String(tariffModal.mode ?? 'TONELADA')} onChange={(e) => setTariffModal({ ...tariffModal, mode: e.target.value })}>{MODES.map((m) => <option key={m}>{m}</option>)}</Select></Field>
            <Field label="Ámbito (opcional)"><Select value={String(tariffModal.scope ?? '')} onChange={(e) => setTariffModal({ ...tariffModal, scope: e.target.value || null })}>
              <option value="">General</option><option value="GRANO">Granos</option><option value="MADERA">Madera</option><option value="Silo metálico">Silo metálico</option><option value="Silo de concreto">Silo de concreto</option><option value="Bodega convencional">Bodega convencional</option><option value="Bodega granelera">Bodega granelera</option>
            </Select></Field>
            <Field label="Descripción" className="col-span-2"><Input value={String(tariffModal.label ?? '')} onChange={(e) => setTariffModal({ ...tariffModal, label: e.target.value })} /></Field>
            <Field label="Precio (MXN)"><Input type="number" min={0} value={String(tariffModal.price ?? '')} onChange={(e) => setTariffModal({ ...tariffModal, price: e.target.value })} /></Field>
            <Field label="Precio mínimo de servicio"><Input type="number" min={0} value={String(tariffModal.minService ?? 0)} onChange={(e) => setTariffModal({ ...tariffModal, minService: e.target.value })} /></Field>
            <div className="col-span-2 flex justify-end gap-2"><Button variant="outline" onClick={() => setTariffModal(null)}>Cancelar</Button><Button variant="primary" onClick={() => saveTariff(tariffModal)}>Guardar</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!userModal} onClose={() => setUserModal(null)} title={userModal?.id ? 'Configurar vendedor / usuario' : 'Nuevo vendedor / usuario'}>
        {userModal && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Nombre"><Input value={String(userModal.name ?? '')} onChange={(e) => setUserModal({ ...userModal, name: e.target.value })} /></Field>
            <Field label="Correo"><Input type="email" value={String(userModal.email ?? '')} onChange={(e) => setUserModal({ ...userModal, email: e.target.value })} /></Field>
            <Field label="Rol"><Select value={String(userModal.role ?? 'VENDEDOR')} onChange={(e) => setUserModal({ ...userModal, role: e.target.value })}>{Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label={userModal.id ? 'Nueva contraseña (opcional)' : 'Contraseña'} hint={userModal.id ? 'Déjala vacía para conservar la actual — el vendedor puede cambiarla en Mi perfil' : undefined}><Input type="password" value="" onChange={(e) => setUserModal({ ...userModal, password: e.target.value })} /></Field>
            <p className="col-span-1 sm:col-span-2 text-[11px] text-slate-400 pt-1">Perfil comercial — se imprime en la propuesta, PDF y expediente. Captura datos reales; el sistema no los inventa.</p>
            {SELLER_FIELDS.map(([k, label]) => (
              <Field key={k} label={label}>
                <Input value={String(userModal[k] ?? '')} onChange={(e) => setUserModal({ ...userModal, [k]: e.target.value })} />
              </Field>
            ))}
            <div className="col-span-1 sm:col-span-2 flex justify-end gap-2"><Button variant="outline" onClick={() => setUserModal(null)}>Cancelar</Button><Button variant="primary" onClick={() => saveUser(userModal)}>Guardar</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
