'use client';

import { useEffect, useState } from 'react';
import { PageHeader, Card, Badge, Button, Icon, Input, Select, Textarea, Field, Modal } from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/constants';

interface Product { id: string; name: string; category: string; densityKgM3: number | null; notes: string | null; }
interface Pest { id: string; commonName: string; scientificName: string | null; category: string; primary: boolean; description: string | null; }
interface Fumigant { id: string; commercialName: string; manufacturer: string | null; activeIngredient: string | null; formulation: string | null; presentation: string | null; registration: string | null; authorizedUses: string | null; authorizedGrains: string | null; targetPests: string | null; labelDoc: string | null; safetySheet: string | null; hazardClass: string | null; restrictions: string | null; docStatus: string; category: string; }

const TABS = [
  { key: 'products', label: 'Granos y madera', icon: 'grain' },
  { key: 'pests', label: 'Plagas', icon: 'bug' },
  { key: 'facilities', label: 'Instalaciones', icon: 'building' },
  { key: 'fumigants', label: 'Productos fumigantes', icon: 'scale' },
];

const FACILITY_INFO = [
  { name: 'Silo metálico', detail: 'Recinto cerrado — la fumigación requiere hermeticidad evaluada por personal competente.' },
  { name: 'Silo de concreto', detail: 'Recinto cerrado — verificar hermeticidad, aberturas y juntas.' },
  { name: 'Bodega granelera', detail: 'Volumen conforme a geometría; tratar por lote o por superficie según procedimiento autorizado.' },
  { name: 'Bodega convencional', detail: 'Producto encostalado o embalado; cotización por lote, superficie o instalación.' },
  { name: 'Almacenamiento encostalado', detail: 'Cotización por lote; revisar integridad de los costales y accesos.' },
  { name: 'Supersacos', detail: 'Cotización por número de supersacos o por lote.' },
  { name: 'Contenedor', detail: 'Fumigación de contenedor con hermeticidad documentada; uso frecuente en exportación.' },
  { name: 'Centro de acopio', detail: 'Combinación de estructuras; evaluar instalaciones comunicadas.' },
  { name: 'Otro', detail: 'Capturar dimensiones y condiciones específicas en el cotizador.' },
];

export function CatalogsManager() {
  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [pests, setPests] = useState<Pest[]>([]);
  const [fumigants, setFumigants] = useState<Fumigant[]>([]);
  const [admin, setAdmin] = useState(false);
  const [editing, setEditing] = useState<null | { type: string; item: Record<string, unknown> }>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    fetch('/api/catalog').then((r) => r.json()).then((d) => {
      setProducts(d.products ?? []);
      setPests(d.pests ?? []);
      setFumigants(d.fumigants ?? []);
    });
    fetch('/api/auth/session-role').catch(() => {});
    fetch('/api/catalog?role=1').catch(() => {});
    fetch('/api/settings').then((r) => r.json()).then((d) => {
      // determina si es admin por el endpoint de usuarios (403 = no admin)
      fetch('/api/users').then((r) => setAdmin(r.ok));
    });
  }, []);

  async function saveItem() {
    if (!editing) return;
    const { type, item } = editing;
    const isNew = !item.id;
    const res = await fetch(`/api/catalog/${type}${isNew ? '' : `?id=${item.id}`}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (res.ok) {
      const d = await res.json();
      if (type === 'products') setProducts((p) => (isNew ? [...p, d.item] : p.map((x) => (x.id === d.item.id ? d.item : x))));
      if (type === 'pests') setPests((p) => (isNew ? [...p, d.item] : p.map((x) => (x.id === d.item.id ? d.item : x))));
      if (type === 'fumigants') setFumigants((p) => (isNew ? [...p, d.item] : p.map((x) => (x.id === d.item.id ? d.item : x))));
      setEditing(null);
    } else {
      alert((await res.json()).error ?? 'Error al guardar');
    }
  }

  async function deactivate(type: string, id: string) {
    if (!confirm('¿Desactivar este elemento del catálogo?')) return;
    const res = await fetch(`/api/catalog/${type}?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (type === 'products') setProducts((p) => p.filter((x) => x.id !== id));
      if (type === 'pests') setPests((p) => p.filter((x) => x.id !== id));
      if (type === 'fumigants') setFumigants((p) => p.filter((x) => x.id !== id));
    }
  }

  const filter = (s: string) => s?.toLowerCase().includes(q.toLowerCase());

  return (
    <div className="sg-fade-up">
      <PageHeader
        title="Catálogos del sistema"
        subtitle="Granos, semillas, oleaginosas y madera · plagas · instalaciones · productos fumigantes"
        actions={admin && <Button variant="accent" size="sm" onClick={() => setEditing({ type: tab, item: {} })}><Icon name="plus" className="w-4 h-4" />Agregar</Button>}
      />

      <div className="flex flex-wrap gap-1.5 mb-4">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold border transition-colors ${
              tab === t.key ? 'bg-cobalt-600 text-white border-cobalt-600' : 'bg-white border-slate-200 text-slate-600 hover:border-cobalt-400'
            }`}>
            <Icon name={t.icon} className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      {tab !== 'facilities' && (
        <Input placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
      )}

      {/* PRODUCTOS */}
      {tab === 'products' && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-cobalt-900 text-white text-left text-xs"><th className="px-3 py-2.5 rounded-tl-xl">Producto</th><th className="px-3 py-2.5">Categoría</th><th className="px-3 py-2.5">Densidad aparente (kg/m³)</th><th className="px-3 py-2.5 rounded-tr-xl">Notas</th>{admin && <th className="px-3 py-2.5"></th>}</tr></thead>
            <tbody>
              {products.filter((p) => filter(`${p.name} ${p.category}`)).map((p) => (
                <tr key={p.id} className="border-t border-slate-100 hover:bg-cobalt-50/50">
                  <td className="px-3 py-2 font-semibold text-cobalt-900">{p.name}</td>
                  <td className="px-3 py-2"><Badge className={p.category === 'MADERA' ? 'bg-amber-100 text-amber-800' : 'bg-cobalt-50 text-cobalt-700'}>{CATEGORY_LABELS[p.category]}</Badge></td>
                  <td className="px-3 py-2 tabular-nums text-slate-600">{p.densityKgM3 ?? '— (medición)'}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{p.notes ?? ''}</td>
                  {admin && (
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => setEditing({ type: 'products', item: p as unknown as Record<string, unknown> })} className="text-cobalt-600 hover:text-cobalt-800 mr-2"><Icon name="edit" className="w-4 h-4" /></button>
                      <button onClick={() => deactivate('products', p.id)} className="text-red-500 hover:text-red-700"><Icon name="trash" className="w-4 h-4" /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* PLAGAS */}
      {tab === 'pests' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {pests.filter((p) => filter(`${p.commonName} ${p.scientificName}`)).map((p) => (
            <Card key={p.id} className="p-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-bold text-cobalt-900">{p.commonName}</p>
                  <p className="text-[11px] italic text-slate-500">{p.scientificName}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {p.primary && <Badge className="bg-cobalt-100 text-cobalt-800">primaria</Badge>}
                  <Badge className={p.category === 'MADERA' ? 'bg-amber-100 text-amber-800' : p.category === 'GRANO' ? 'bg-cobalt-50 text-cobalt-700' : 'bg-slate-100 text-slate-600'}>{CATEGORY_LABELS[p.category]}</Badge>
                  {admin && <button onClick={() => deactivate('pests', p.id)} className="text-red-500"><Icon name="trash" className="w-4 h-4" /></button>}
                </div>
              </div>
              {p.description && <p className="text-xs text-slate-500 mt-1.5">{p.description}</p>}
            </Card>
          ))}
        </div>
      )}

      {/* INSTALACIONES */}
      {tab === 'facilities' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {FACILITY_INFO.filter((f) => filter(f.name)).map((f) => (
            <Card key={f.name} className="p-4 flex gap-3">
              <div className="w-10 h-10 rounded-lg bg-cobalt-50 flex items-center justify-center shrink-0"><Icon name="building" className="w-5 h-5 text-cobalt-600" /></div>
              <div>
                <p className="text-sm font-bold text-cobalt-900">{f.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">{f.detail}</p>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* FUMIGANTES */}
      {tab === 'fumigants' && (
        <>
          <p className="text-xs text-cobalt-800 bg-cobalt-50 border border-cobalt-100 rounded-lg px-3 py-2 mb-4">
            Catálogo documental: valida elegibilidad de productos. <b>No genera dosis automáticas ni instrucciones de aplicación.</b> Las condiciones operativas se vinculan a la etiqueta vigente y al procedimiento autorizado.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {fumigants.filter((f) => filter(`${f.commercialName} ${f.activeIngredient} ${f.manufacturer}`)).map((f) => (
              <Card key={f.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-bold text-cobalt-900">{f.commercialName}</p>
                    <p className="text-[11px] text-slate-500">{f.manufacturer}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge className={f.docStatus === 'VERIFICADO' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>
                      {f.docStatus === 'VERIFICADO' ? 'Documentación verificada' : 'Registro por verificar'}
                    </Badge>
                    {admin && <button onClick={() => deactivate('fumigants', f.id)} className="text-red-500"><Icon name="trash" className="w-4 h-4" /></button>}
                  </div>
                </div>
                <dl className="text-xs text-slate-600 mt-2 space-y-1">
                  <div><dt className="inline font-semibold text-cobalt-800">Ingrediente activo: </dt><dd className="inline">{f.activeIngredient ?? '—'}</dd></div>
                  <div><dt className="inline font-semibold text-cobalt-800">Formulación: </dt><dd className="inline">{f.formulation ?? '—'}</dd></div>
                  <div><dt className="inline font-semibold text-cobalt-800">Usos autorizados: </dt><dd className="inline">{f.authorizedUses ?? '—'}</dd></div>
                  <div><dt className="inline font-semibold text-cobalt-800">Clasificación de peligro: </dt><dd className="inline">{f.hazardClass ?? '—'}</dd></div>
                  <div><dt className="inline font-semibold text-cobalt-800">Restricciones: </dt><dd className="inline">{f.restrictions ?? '—'}</dd></div>
                  <div><dt className="inline font-semibold text-cobalt-800">Registro: </dt><dd className="inline">{f.registration ?? 'Verificar en COFEPRIS antes de operar'}</dd></div>
                </dl>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Modal de edición */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.item.id ? 'Editar elemento' : 'Agregar elemento'} wide>
        {editing && <CatalogForm editing={editing} setEditing={setEditing} saveItem={saveItem} />}
      </Modal>
    </div>
  );
}

function CatalogForm({ editing, setEditing, saveItem }: { editing: { type: string; item: Record<string, unknown> }; setEditing: (v: null | { type: string; item: Record<string, unknown> }) => void; saveItem: () => void }) {
  const { type, item } = editing;
  const set = (k: string, v: unknown) => setEditing({ type, item: { ...item, [k]: v } });
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {type === 'products' && (
        <>
          <Field label="Nombre *" className="md:col-span-2"><Input value={String(item.name ?? '')} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="Categoría"><Select value={String(item.category ?? 'GRANO')} onChange={(e) => set('category', e.target.value)}>{Object.entries(CATEGORY_LABELS).filter(([k]) => ['GRANO', 'SEMILLA', 'OLEAGINOSA', 'MADERA', 'OTRO'].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Densidad aparente (kg/m³)"><Input type="number" value={String(item.densityKgM3 ?? '')} onChange={(e) => set('densityKgM3', e.target.value)} /></Field>
          <Field label="Notas" className="md:col-span-2"><Textarea rows={2} value={String(item.notes ?? '')} onChange={(e) => set('notes', e.target.value)} /></Field>
        </>
      )}
      {type === 'pests' && (
        <>
          <Field label="Nombre común *"><Input value={String(item.commonName ?? '')} onChange={(e) => set('commonName', e.target.value)} /></Field>
          <Field label="Nombre científico"><Input value={String(item.scientificName ?? '')} onChange={(e) => set('scientificName', e.target.value)} /></Field>
          <Field label="Categoría"><Select value={String(item.category ?? 'GRANO')} onChange={(e) => set('category', e.target.value)}>{['GRANO', 'MADERA', 'GENERAL'].map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</Select></Field>
          <Field label="Plaga primaria"><Select value={item.primary ? '1' : '0'} onChange={(e) => set('primary', e.target.value === '1')}><option value="0">Secundaria / general</option><option value="1">Primaria</option></Select></Field>
          <Field label="Descripción" className="md:col-span-2"><Textarea rows={2} value={String(item.description ?? '')} onChange={(e) => set('description', e.target.value)} /></Field>
        </>
      )}
      {type === 'fumigants' && (
        <>
          <Field label="Nombre comercial *"><Input value={String(item.commercialName ?? '')} onChange={(e) => set('commercialName', e.target.value)} /></Field>
          <Field label="Fabricante"><Input value={String(item.manufacturer ?? '')} onChange={(e) => set('manufacturer', e.target.value)} /></Field>
          <Field label="Ingrediente activo"><Input value={String(item.activeIngredient ?? '')} onChange={(e) => set('activeIngredient', e.target.value)} /></Field>
          <Field label="Formulación"><Input value={String(item.formulation ?? '')} onChange={(e) => set('formulation', e.target.value)} /></Field>
          <Field label="Presentación"><Input value={String(item.presentation ?? '')} onChange={(e) => set('presentation', e.target.value)} /></Field>
          <Field label="Registro / autorización" hint="Verificar vigencia en COFEPRIS"><Input value={String(item.registration ?? '')} onChange={(e) => set('registration', e.target.value)} /></Field>
          <Field label="Usos autorizados" className="md:col-span-2"><Textarea rows={2} value={String(item.authorizedUses ?? '')} onChange={(e) => set('authorizedUses', e.target.value)} /></Field>
          <Field label="Granos autorizados" className="md:col-span-2"><Input value={String(item.authorizedGrains ?? '')} onChange={(e) => set('authorizedGrains', e.target.value)} /></Field>
          <Field label="Plagas objetivo"><Input value={String(item.targetPests ?? '')} onChange={(e) => set('targetPests', e.target.value)} /></Field>
          <Field label="Clasificación de peligro"><Input value={String(item.hazardClass ?? '')} onChange={(e) => set('hazardClass', e.target.value)} /></Field>
          <Field label="Restricciones" className="md:col-span-2"><Textarea rows={2} value={String(item.restrictions ?? '')} onChange={(e) => set('restrictions', e.target.value)} /></Field>
          <Field label="Estado documental"><Select value={String(item.docStatus ?? 'PENDIENTE')} onChange={(e) => set('docStatus', e.target.value)}><option value="PENDIENTE">Pendiente de verificar</option><option value="VERIFICADO">Verificado</option></Select></Field>
          <Field label="Categoría"><Select value={String(item.category ?? 'GRANO')} onChange={(e) => set('category', e.target.value)}>{['GRANO', 'MADERA', 'GENERAL'].map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</Select></Field>
        </>
      )}
      <div className="md:col-span-2 flex justify-end gap-2 mt-2">
        <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
        <Button variant="primary" onClick={saveItem}>Guardar</Button>
      </div>
    </div>
  );
}
