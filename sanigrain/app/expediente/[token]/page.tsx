// Expediente digital público (idea #4) — SIN autenticación, vía token
// El cliente escanea el QR del PDF y aterriza aquí: estado, bitácora de avance,
// resumen técnico y propuesta económica. Sin dosis ni protocolos operativos.
import { headers } from 'next/headers';
import Link from 'next/link';
import { publicExpediente, type PublicExpediente } from '@/lib/expediente';
import { MONEY, NUM, fmtDate, fmtDateTime, STATUS_META, HERMETICITY_OPTIONS } from '@/lib/constants';

export const metadata = { title: 'Expediente digital — SANIGRAIN MX' };

const TYPE_DOT: Record<string, string> = {
  CREATED: 'bg-cobalt-400',
  STATUS: 'bg-cobalt-600',
  NOTE: 'bg-acid-400',
  DOC: 'bg-amber-400',
  SERVICE: 'bg-teal-400',
};

function BrandHeader({ folio }: { folio?: string }) {
  return (
    <header className="bg-cobalt-950 text-white">
      <div className="mx-auto max-w-3xl px-5 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-acid-300">
            <svg viewBox="0 0 24 24" className="h-6 w-6 fill-cobalt-950" aria-hidden>
              <rect x="10.4" y="5" width="3.2" height="11" rx="1.4" />
              <path d="M12 3.4 15 7H9l3-3.6Z" />
              <path d="M12 20.6 9 17h6l-3 3.6Z" />
            </svg>
          </span>
          <div>
            <p className="font-extrabold tracking-tight text-lg leading-tight">SANIGRAIN MX</p>
            <p className="text-[12px] text-cobalt-200">Expediente digital · Granos almacenados y madera</p>
          </div>
        </div>
        {folio && (
          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wide text-cobalt-200">Folio</p>
            <p className="font-bold text-acid-300">{folio}</p>
          </div>
        )}
      </div>
      <div className="h-1 bg-acid-300" />
    </header>
  );
}

export default async function ExpedientePublicPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  const data: PublicExpediente = await publicExpediente(token, `${proto}://${host}`);

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-100">
        <BrandHeader />
        <main className="mx-auto max-w-3xl px-5 py-14">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-4xl font-extrabold text-cobalt-900">404</p>
            <h1 className="mt-2 text-lg font-bold text-cobalt-900">Expediente no encontrado</h1>
            <p className="mt-2 text-sm text-slate-600">
              El enlace es inválido o el expediente fue reemitido con un nuevo código. Contacta a tu ejecutivo comercial de SANIGRAIN MX para recibir el QR vigente.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const meta = STATUS_META[data.status] ?? { label: data.status, cls: 'bg-slate-200 text-slate-700', badge: 'PRELIMINAR' as const };
  const herm = HERMETICITY_OPTIONS.find((o) => o.value === data.hermeticity)?.label;
  const events = [...(data.events ?? [])].reverse(); // más recientes al final → timeline ascendente

  return (
    <div className="min-h-screen bg-slate-100">
      <BrandHeader folio={data.folio} />

      <main className="mx-auto max-w-3xl space-y-4 px-5 py-6">
        {/* Estado + cliente */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-cobalt-900">Expediente de servicio</h1>
              <p className="text-sm text-slate-500">
                {data.client.name} · {data.client.city ?? ''} {data.client.state ?? ''}
              </p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}>{meta.label}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <Kpi label="Emitida" value={fmtDate(data.createdAt)} />
            <Kpi label="Vigente hasta" value={fmtDate(data.validUntil)} />
            <Kpi label="Alcance" value={data.serviceType ?? '—'} />
            <Kpi label="Frecuencia" value={data.frequency ?? '—'} />
          </div>
          <div className="mt-4">
            <a
              href={data.pdfUrl}
              className="inline-flex items-center gap-2 rounded-lg bg-cobalt-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cobalt-700"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2" aria-hidden><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
              Descargar propuesta PDF
            </a>
          </div>
        </section>

        {/* Resumen técnico */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-bold text-cobalt-900">Resumen del servicio</h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
            <Kpi label="Producto" value={data.lots[0]?.productName ?? data.productCategory} />
            <Kpi label="Cantidad" value={`${NUM(data.tons)} t · ${NUM(data.m3, 2)} m³`} />
            <Kpi label="Medición" value={data.measurementMethod === 'ASISTIDA' ? `Asistida por cámara ±${data.measurementConfidence ?? 12} %` : 'Captura manual'} />
            <Kpi label="Instalación" value={`${data.facilityType ?? '—'} × ${data.facilityCount}`} />
            <Kpi label="Hermeticidad" value={herm ?? 'Sin evaluar'} />
            <Kpi label="Desplazamiento" value={data.distanceKm ? `${NUM(data.distanceKm)} km` : 'Por definir'} />
          </div>

          {data.lots.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase text-slate-400">Lotes declarados</p>
              <div className="space-y-1 text-sm text-slate-600">
                {data.lots.map((l, i) => (
                  <p key={i}>
                    <span className="font-semibold text-cobalt-800">{l.productName}</span>
                    {l.variety ? ` · ${l.variety}` : ''} · {NUM(l.tons)} t
                    {l.presentation ? ` · ${l.presentation}` : ''}
                    {l.lotCode ? ` · Lote ${l.lotCode}` : ''}
                    {l.storedAt ? ` · ${l.storedAt}` : ''}
                  </p>
                ))}
              </div>
            </div>
          )}

          {data.pests.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase text-slate-400">Plagas objetivo</p>
              <div className="flex flex-wrap gap-1.5">
                {data.pests.map((p, i) => (
                  <span key={i} className="rounded-full border border-cobalt-100 bg-cobalt-50 px-2.5 py-1 text-xs font-semibold text-cobalt-800">
                    {p.commonName}{p.scientificName ? ` · ${p.scientificName}` : ''} · {p.idLevel}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                Los niveles de identificación (sospecha / probable / confirmada) son preliminares hasta la inspección técnica en sitio.
              </p>
            </div>
          )}
        </section>

        {/* Propuesta económica */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-bold text-cobalt-900">Propuesta económica</h2>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span className="tabular-nums">{MONEY(data.subtotal)}</span></div>
            {data.discount > 0 && <div className="flex justify-between text-red-600"><span>Descuento</span><span className="tabular-nums">- {MONEY(data.discount)}</span></div>}
            <div className="flex justify-between text-slate-600"><span>IVA {NUM(data.ivaRate)}%</span><span className="tabular-nums">{MONEY(data.ivaAmount)}</span></div>
            <div className="flex justify-between border-t-2 border-cobalt-600 pt-1.5 text-base font-bold text-cobalt-900">
              <span>Total</span><span className="tabular-nums">{MONEY(data.total)}</span>
            </div>
          </div>
          <p className="mt-3 text-[12px] text-slate-500">Montos en MXN. Vigencia sujeta a las condiciones comerciales de la propuesta PDF.</p>
        </section>

        {/* Bitácora */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-bold text-cobalt-900">Bitácora de avance</h2>
          <ol className="relative ml-2 border-l-2 border-cobalt-100 space-y-4">
            {events.map((ev) => (
              <li key={ev.id} className="ml-4">
                <span className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full ring-4 ring-white ${TYPE_DOT[ev.type] ?? 'bg-slate-400'}`} />
                <p className="text-sm font-semibold text-cobalt-900">{ev.title}</p>
                {ev.detail && <p className="mt-0.5 text-sm text-slate-600">{ev.detail}</p>}
                <p className="mt-0.5 text-[12px] text-slate-400">
                  {fmtDateTime(ev.createdAt)}{ev.by ? ` · ${ev.by}` : ''}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Contacto */}
        <section className="rounded-2xl border border-cobalt-200 bg-cobalt-50/60 p-5 shadow-sm">
          <h2 className="mb-2 font-bold text-cobalt-900">Contacto</h2>
          <div className="grid gap-2 text-sm text-slate-600 md:grid-cols-2">
            <p><span className="font-semibold text-cobalt-800">Ejecutivo asignado:</span> {data.seller}{data.sellerTitle ? ` · ${data.sellerTitle}` : ''}</p>
            <p><span className="font-semibold text-cobalt-800">Contacto directo:</span> {data.sellerPhone ?? '—'}{data.sellerEmail ? ` · ${data.sellerEmail}` : ''}</p>
            <p><span className="font-semibold text-cobalt-800">{data.company.nombreComercial}:</span> {data.company.phone ?? '—'} · {data.company.email ?? '—'}</p>
            {data.sellerZone && <p><span className="font-semibold text-cobalt-800">Zona de cobertura:</span> {data.sellerZone}</p>}
          </div>
        </section>

        <footer className="px-1 pb-6 pt-2 text-center text-[12px] leading-relaxed text-slate-500">
          Este enlace es el expediente personal de seguimiento de la cotización {data.folio}. No incluye dosis, mezclas ni protocolos operativos:
          la identificación definitiva de plagas y la autorización de aplicación corresponden a la inspección técnica y al personal competente,
          conforme a la normativa mexicana aplicable (STPS / COFEPRIS).
        </footer>
      </main>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase text-slate-400">{label}</p>
      <p className="text-slate-700">{value}</p>
    </div>
  );
}
