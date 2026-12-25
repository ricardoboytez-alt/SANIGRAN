// SANIGRAIN MX — Notificaciones operativas de programas anuales (fase notificaciones).
// Núcleo PURO de detección (seguro para cliente y suite) + barrido de persistencia
// idempotente (server-side). El hecho "ciclo vencido" / "ciclo por vencer" genera
// UNA notificación por ciclo (dedupKey), aunque el barrido corra muchas veces.
import { CYCLE_WINDOW_DAYS } from './program';

export type NotifyType = 'CICLO_VENCIDO' | 'CICLO_POR_VENCER';

export interface CycleSignal {
  cycleId: string;
  seq: number;
  dueDate: string | Date;
  status: string; // PENDIENTE | COTIZADO (APLICADO nunca notifica)
  programId: string;
  programCode: string;
  programStatus: string; // ACTIVO | PAUSADO | FINALIZADO
  userId: string; // vendedor responsable
  clientName: string;
}

export interface NotificationDraft {
  userId: string;
  type: NotifyType;
  severity: 'WARNING' | 'INFO'; // WARNING = vencido (protección ya perdida)
  title: string;
  body: string;
  programId: string;
  cycleId: string;
  dedupKey: string; // tipo:cicloId — una notificación por hecho
}

const DAY = 86400000;
const fmt = (d: Date) =>
  new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);

// Núcleo puro: señales de ciclos → borradores de notificación (testeado en la suite)
export function detectCycleNotifications(signals: CycleSignal[], now: Date = new Date()): NotificationDraft[] {
  const out: NotificationDraft[] = [];
  for (const s of signals) {
    if (s.status === 'APLICADO') continue; // ciclo cumplido: nunca notifica
    if (s.programStatus !== 'ACTIVO') continue; // pausado/finalizado: sin alertas
    const due = typeof s.dueDate === 'string' ? new Date(s.dueDate) : s.dueDate;
    const daysLeft = Math.ceil((due.getTime() - now.getTime()) / DAY);
    if (daysLeft < 0) {
      const dias = Math.abs(daysLeft);
      out.push({
        userId: s.userId,
        type: 'CICLO_VENCIDO',
        severity: 'WARNING',
        title: `Ciclo ${s.seq} vencido — ${s.programCode}`,
        body: `La protección residual del ciclo ${s.seq} (${s.clientName}) venció hace ${dias} ${dias === 1 ? 'día' : 'días'} (${fmt(due)}). Coordina la re-aplicación con el cliente.`,
        programId: s.programId,
        cycleId: s.cycleId,
        dedupKey: `CICLO_VENCIDO:${s.cycleId}`,
      });
    } else if (daysLeft <= CYCLE_WINDOW_DAYS) {
      out.push({
        userId: s.userId,
        type: 'CICLO_POR_VENCER',
        severity: 'INFO',
        title: `Ciclo ${s.seq} por vencer — ${s.programCode}`,
        body: `La protección del ciclo ${s.seq} (${s.clientName}) expira en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'} (${fmt(due)}). Anticipa la re-aplicación con el cliente.`,
        programId: s.programId,
        cycleId: s.cycleId,
        dedupKey: `CICLO_POR_VENCER:${s.cycleId}`,
      });
    }
  }
  return out;
}

// ---------- Server-side (no se importa desde cliente ni suite) ----------

/**
 * Barrido: detecta el estado de todos los ciclos de programas ACTIVOS y
 * persiste las notificaciones nuevas (idempotente por dedupKey).
 * Además: limpia alertas de ciclos ya aplicados y poda leídas > 60 días.
 * Devuelve cuántas notificaciones nuevas se crearon.
 */
export async function sweepNotifications(): Promise<number> {
  const { db } = await import('./db');
  const cycles = await db.programCycle.findMany({
    where: { program: { status: 'ACTIVO' } },
    select: {
      id: true,
      seq: true,
      dueDate: true,
      status: true,
      program: { select: { id: true, code: true, status: true, userId: true, client: { select: { name: true } } } },
    },
  });
  const signals: CycleSignal[] = cycles.map((c) => ({
    cycleId: c.id,
    seq: c.seq,
    dueDate: c.dueDate,
    status: c.status,
    programId: c.program.id,
    programCode: c.program.code,
    programStatus: c.program.status,
    userId: c.program.userId,
    clientName: c.program.client.name,
  }));
  const drafts = detectCycleNotifications(signals);

  let created = 0;
  if (drafts.length) {
    const keys = drafts.map((d) => d.dedupKey);
    const existing = await db.notification.findMany({ where: { dedupKey: { in: keys } }, select: { dedupKey: true } });
    const have = new Set(existing.map((e) => e.dedupKey));
    const fresh = drafts.filter((d) => !have.has(d.dedupKey));
    if (fresh.length) {
      const r = await db.notification.createMany({ data: fresh });
      created = r.count;
    }
  }

  // Ciclos ya aplicados: sus alertas no leídas dejan de hacer ruido (las leídas
  // quedan como historial hasta la poda)
  const appliedIds = cycles.filter((c) => c.status === 'APLICADO').map((c) => c.id);
  if (appliedIds.length) {
    await db.notification.deleteMany({ where: { cycleId: { in: appliedIds }, readAt: null } });
  }
  // Poda: nada de notificaciones con más de 60 días
  const cutoff = new Date(Date.now() - 60 * 86400000);
  await db.notification.deleteMany({ where: { createdAt: { lt: cutoff } } });

  return created;
}

// Barrido programado: primero ~45 s tras el arranque, luego cada 6 h
let scheduled = false;

export function scheduleNotifySweeps(): void {
  if (scheduled) return;
  scheduled = true;
  const run = async () => {
    try {
      const n = await sweepNotifications();
      if (n > 0) console.log(`[notificaciones] barrido: ${n} nueva(s)`);
    } catch (e) {
      console.error('[notificaciones] barrido falló:', e instanceof Error ? e.message : e);
    }
  };
  setTimeout(run, 45_000).unref?.();
  setInterval(run, 6 * 3600_000).unref?.();
}
