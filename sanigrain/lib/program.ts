// SANIGRAIN MX — Programas anuales de conservación (idea #5)
// Reglas puras de ciclos y alertas — sin dependencias de servidor (seguras para cliente).
// El ciclo se fija entre 60 y 90 días según producto y plaga: la ventana de
// protección residual se acorta cuando hay infestación activa confirmada.

export const CYCLE_WINDOW_DAYS = 14; // días previos al vencimiento en que se dispara la alerta

export interface CycleRule {
  days: number;
  rationale: string;
}

// Regla de re-aplicación: producto + nivel de identificación de plaga
export function pickCycleDays(productCategory: string, pests: { idLevel: string }[]): CycleRule {
  const isMadera = productCategory === 'MADERA';
  const levels = pests.map((p) => p.idLevel);
  if (isMadera) {
    return {
      days: 90,
      rationale: 'Madera: los tratamientos preservantes liberan residuo de forma prolongada; re-aplicación de mantenimiento cada 90 días.',
    };
  }
  if (levels.includes('CONFIRMADA')) {
    return {
      days: 60,
      rationale: 'Plaga confirmada en el lote: el ciclo reproductivo exige cortar la ventana con re-aplicación cada 60 días.',
    };
  }
  if (levels.includes('PROBABLE') || levels.includes('SOSPECHA')) {
    return {
      days: 75,
      rationale: 'Plaga probable / sospecha de infestación: programa preventivo con re-aplicación cada 75 días.',
    };
  }
  return {
    days: 90,
    rationale: 'Programa preventivo sin infestación detectada: re-aplicación de conservación cada 90 días.',
  };
}

// Ciclos que caben en 365 días con holgura operativa
export function totalCyclesFor(cycleDays: number): number {
  return Math.max(1, Math.floor(365 / cycleDays));
}

export type CycleStateKey = 'APLICADO' | 'VENCIDO' | 'EN_VENTANA' | 'COTIZADO' | 'PENDIENTE';

export interface CycleDisplay {
  key: CycleStateKey;
  label: string;
  cls: string; // clases Tailwind para el badge
  daysLeft: number; // negativo = vencido hace N días
  alert: boolean; // requiere atención del vendedor
}

const DAY = 86400000;

// Estado derivado del ciclo a la lectura (VENCIDO / EN_VENTANA no se persisten)
export function cycleDisplay(
  cycle: { status: string; dueDate: string | Date },
  now: Date = new Date(),
): CycleDisplay {
  const due = typeof cycle.dueDate === 'string' ? new Date(cycle.dueDate) : cycle.dueDate;
  const daysLeft = Math.ceil((due.getTime() - now.getTime()) / DAY);
  if (cycle.status === 'APLICADO') {
    return { key: 'APLICADO', label: 'Re-aplicación aplicada', cls: 'bg-emerald-100 text-emerald-800', daysLeft, alert: false };
  }
  if (daysLeft < 0) {
    return {
      key: 'VENCIDO',
      label: `Protección residual vencida (${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'día' : 'días'})`,
      cls: 'bg-red-100 text-red-700',
      daysLeft,
      alert: true,
    };
  }
  if (daysLeft <= CYCLE_WINDOW_DAYS) {
    return {
      key: 'EN_VENTANA',
      label: `Expira en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`,
      cls: 'bg-amber-100 text-amber-800',
      daysLeft,
      alert: true,
    };
  }
  if (cycle.status === 'COTIZADO') {
    return { key: 'COTIZADO', label: 'Borrador generado', cls: 'bg-cobalt-100 text-cobalt-800', daysLeft, alert: false };
  }
  return { key: 'PENDIENTE', label: 'Programado', cls: 'bg-slate-100 text-slate-600', daysLeft, alert: false };
}

export const PROGRAM_STATUS_META: Record<string, { label: string; cls: string }> = {
  ACTIVO: { label: 'Activo', cls: 'bg-acid-300 text-cobalt-950' },
  PAUSADO: { label: 'Pausado', cls: 'bg-amber-100 text-amber-800' },
  FINALIZADO: { label: 'Finalizado', cls: 'bg-stone-200 text-stone-600' },
};

export function fmtDue(due: string | Date): string {
  const d = typeof due === 'string' ? new Date(due) : due;
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}
