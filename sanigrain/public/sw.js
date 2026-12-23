/* ============================================================
   SANIGRAIN MX — Service Worker del modo offline de campo
   Estrategia:
   - Navegación: red primero → copia de la última visita → página /offline
   - Estáticos inmutables (/_next/static, /icons, manifest): caché primero
   - API (POST/PATCH): no se intercepta; la cola de lib/offline.ts
     guarda los cambios en el dispositivo y los envía al reconectar.
   ============================================================ */
const VERSION = 'sanigrain-shell-v5';
const SHELL = ['/offline', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

// Precachea el shell y además los subrecursos (CSS/JS con hash) que el HTML de
// respaldo referencia: sin esto, la primera visita no deja el CSS cacheado y
// la página offline saldría sin estilos.
async function precache() {
  const cache = await caches.open(VERSION);
  await cache.addAll(SHELL);
  try {
    const res = await fetch('/offline', { cache: 'no-store' });
    const html = await res.text();
    const urls = [...html.matchAll(/(?:src|href)="(\/_next\/[^"]+)"/g)].map((m) => m[1]);
    const css = urls.filter((u) => u.includes('.css'));
    const rest = urls.filter((u) => !u.includes('.css'));
    for (const u of [...css, ...rest]) {
      try {
        const r = await fetch(u, { cache: 'no-store' });
        if (r && r.ok) await cache.put(u, r.clone());
      } catch { /* ese recurso se intentará en la próxima visita en línea */ }
    }
  } catch {
    /* sin red durante la instalación: se completa en la siguiente visita en línea */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navegaciones (páginas): red primero, respaldo en caché, última instancia /offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match('/offline')))
    );
    return;
  }

  // Estáticos con hash inmutable: caché primero
  if (
    url.pathname.startsWith('/_next/static') ||
    url.pathname.startsWith('/icons') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
            return res;
          })
      )
    );
  }
});
