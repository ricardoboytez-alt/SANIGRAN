'use client';

import { useEffect, useState } from 'react';

// ============================================================
// Modo offline de campo — SANIGRAIN MX
// Cola local (localStorage) de acciones de guardado que se
// sincronizan automáticamente al reconectar. El wizard encola
// autoguardados; la barra de estado dispara el flush.
// ============================================================

const QUEUE_KEY = 'sg_offline_queue_v1';
export const QUEUE_EVENT = 'sg-queue-changed';
export const CREATED_EVENT = 'sg-quote-created';

export type QueuedAction = {
  id: string;
  kind: 'create' | 'patch';
  /** URL destino (/api/quotes o /api/quotes/:id) */
  url: string;
  /** id local de una creación aún sin id de servidor */
  ref?: string;
  /** PATCH que depende de una creación local pendiente */
  localRef?: string;
  body: unknown;
  label: string;
  createdAt: string;
};

export type CreatedMapping = { localRef: string; realId: string; folio?: string };

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readQueue(): QueuedAction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QueuedAction[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedAction[]) {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    /* almacenamiento lleno — se ignora */
  }
  window.dispatchEvent(new CustomEvent(QUEUE_EVENT, { detail: queue.length }));
}

export function queueCount(): number {
  return readQueue().length;
}

/** Encola (o consolida) el autoguardado de una cotización existente: gana el último payload. */
export function enqueuePatch(ref: string, body: unknown, label: string) {
  const rest = readQueue().filter((a) => !(a.kind === 'patch' && a.ref === ref));
  rest.push({
    id: newId(), kind: 'patch', url: `/api/quotes/${ref}`, ref, body, label,
    createdAt: new Date().toISOString(),
  });
  writeQueue(rest);
}

/** Encola (o consolida) la creación de una cotización capturada sin señal. */
export function enqueueCreate(localRef: string, body: unknown, label: string) {
  const rest = readQueue().filter((a) => !(a.kind === 'create' && a.ref === localRef));
  rest.push({
    id: newId(), kind: 'create', url: '/api/quotes', ref: localRef, body, label,
    createdAt: new Date().toISOString(),
  });
  writeQueue(rest);
}

let flushing = false;

/**
 * Envía la cola al servidor en orden. Los 5xx/429/408 y los fallos de red se
 * reintentan en la siguiente reconexión; los 4xx definitivos se descartan.
 * Si una creación se concreta, avisa al wizard para que adopte el id real.
 */
export async function flushQueue(): Promise<{ sent: number; dropped: number; pending: number }> {
  if (flushing) return { sent: 0, dropped: 0, pending: queueCount() };
  flushing = true;
  const idMap = new Map<string, string>();
  const created: CreatedMapping[] = [];
  const remaining: QueuedAction[] = [];
  let sent = 0;
  let dropped = 0;
  try {
    for (const item of readQueue()) {
      const target =
        item.localRef && idMap.has(item.localRef) ? `/api/quotes/${idMap.get(item.localRef)}` : item.url;
      try {
        const res = await fetch(target, {
          method: item.kind === 'create' ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.body),
        });
        if (res.ok) {
          sent += 1;
          if (item.kind === 'create' && item.ref) {
            const data = (await res.json().catch(() => null)) as { quote?: { id?: string; folio?: string } } | null;
            if (data?.quote?.id) {
              idMap.set(item.ref, data.quote.id);
              created.push({ localRef: item.ref, realId: data.quote.id, folio: data.quote.folio });
            }
          }
        } else if (res.status >= 500 || res.status === 429 || res.status === 408) {
          remaining.push(item);
        } else {
          dropped += 1; // 4xx definitivo: la acción ya no es válida en el servidor
        }
      } catch {
        remaining.push(item); // sin red: reintenta en la próxima reconexión
      }
    }
  } finally {
    writeQueue(remaining);
    flushing = false;
  }
  if (created.length) {
    window.dispatchEvent(new CustomEvent<CreatedMapping[]>(CREATED_EVENT, { detail: created }));
  }
  return { sent, dropped, pending: remaining.length };
}

// ---------- Hooks ----------

export function useOffline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function useQueueCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(queueCount());
    update();
    window.addEventListener(QUEUE_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(QUEUE_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return count;
}
