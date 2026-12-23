import Link from 'next/link';

export const metadata = { title: 'Sin conexión — SANIGRAIN MX' };

// Página de respaldo precacheada por el service worker:
// se muestra cuando no hay señal y la ruta solicitada no está en caché.
export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-cobalt-950 text-white flex items-center justify-center p-6">
      <div className="max-w-md w-full sg-fade-up">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-acid-400 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-cobalt-950" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h.01" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
              <path d="M5 12.55a11 11 0 0 1 14.08 0" />
              <path d="M1.42 9a16 16 0 0 1 21.16 0" />
              <path d="m2 2 20 20" />
            </svg>
          </div>
          <div>
            <p className="font-bold leading-tight">SANIGRAIN MX</p>
            <p className="text-[11px] text-cobalt-300">Fumigación · Granos · Madera</p>
          </div>
        </div>

        <div className="rounded-2xl bg-cobalt-900 border border-cobalt-800 p-8">
          <h1 className="text-2xl font-bold text-white">Modo de campo sin conexión</h1>
          <p className="mt-3 text-sm text-cobalt-200 leading-relaxed">
            No hay señal en este momento. La app sigue disponible con lo último que se descargó en este
            dispositivo y tus cambios se conservan de forma local.
          </p>

          <ul className="mt-5 space-y-3 text-sm">
            <li className="flex gap-3">
              <span className="mt-1.5 w-2 h-2 rounded-full bg-acid-400 shrink-0" />
              <span className="text-cobalt-100">Los borradores que editas se guardan automáticamente en el dispositivo.</span>
            </li>
            <li className="flex gap-3">
              <span className="mt-1.5 w-2 h-2 rounded-full bg-acid-400 shrink-0" />
              <span className="text-cobalt-100">Al reconectar, la sincronización con el servidor ocurre sola.</span>
            </li>
            <li className="flex gap-3">
              <span className="mt-1.5 w-2 h-2 rounded-full bg-acid-400 shrink-0" />
              <span className="text-cobalt-100">Instala SANIGRAIN MX desde tu navegador para abrirlo directo en bodega.</span>
            </li>
          </ul>

          <Link
            href="/"
            className="mt-7 inline-flex items-center justify-center rounded-lg bg-acid-400 px-5 py-2.5 text-sm font-bold text-cobalt-950 hover:bg-acid-300 transition-colors"
          >
            Reintentar conexión
          </Link>
        </div>

        <p className="mt-4 text-[11px] text-cobalt-400 text-center">
          Cobalt Blue 60% · Snow White 30% · Acid Lime 10%
        </p>
      </div>
    </div>
  );
}
