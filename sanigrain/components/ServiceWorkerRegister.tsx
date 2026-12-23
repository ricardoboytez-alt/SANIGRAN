'use client';

import { useEffect } from 'react';

// Registra el service worker que habilita el modo offline de campo.
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* sin soporte o contexto no seguro: la app sigue funcionando en línea */
      });
    }
  }, []);
  return null;
}
