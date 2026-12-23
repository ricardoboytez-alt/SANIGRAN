// Constantes compartidas cliente/servidor — sin importaciones de servidor

export const ROLES = ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  VENDEDOR: 'Vendedor',
  SUPERVISOR: 'Supervisor técnico',
  OPERACIONES: 'Operaciones',
};

export const PRODUCT_CATEGORIES = ['GRANO', 'SEMILLA', 'OLEAGINOSA', 'MADERA', 'OTRO'] as const;
export const CATEGORY_LABELS: Record<string, string> = {
  GRANO: 'Grano', SEMILLA: 'Semilla', OLEAGINOSA: 'Oleaginosa', MADERA: 'Madera', OTRO: 'Otro', MIXTO: 'Mixto', GENERAL: 'General',
};

export const FACILITY_TYPES = [
  'Silo metálico', 'Silo de concreto', 'Bodega granelera', 'Bodega convencional',
  'Almacenamiento encostalado', 'Supersacos', 'Contenedor', 'Centro de acopio', 'Otro',
] as const;

export const QUOTE_UNITS = ['TONELADA', 'KG', 'M3', 'SILO', 'BODEGA', 'LOTE'] as const;
export const UNIT_LABELS: Record<string, string> = {
  TONELADA: 'Toneladas', KG: 'Kilogramos', M3: 'Metros cúbicos', SILO: 'Número de silos', BODEGA: 'Número de bodegas', LOTE: 'Número de lotes',
};

export const SERVICE_TYPES = [
  'Fumigación de grano almacenado', 'Tratamiento de lote a granel', 'Tratamiento de silo',
  'Tratamiento de bodega', 'Tratamiento de producto encostalado', 'Fumigación de instalaciones vacías',
  'Evaluación técnica previa', 'Programa de monitoreo', 'Manejo integrado de plagas', 'Servicio periódico de inspección',
] as const;

export const FREQUENCIES = [
  'Servicio único', 'Programa periódico', 'Monitoreo mensual', 'Inspección programada', 'Programa integral de conservación',
] as const;

export const HERMETICITY_OPTIONS = [
  { value: 'EVALUADA_DOCUMENTADA', label: 'Evaluada y documentada' },
  { value: 'EVALUADA_OBSERVACIONES', label: 'Evaluada con observaciones' },
  { value: 'NO_EVALUADA', label: 'No evaluada' },
  { value: 'NO_APTA', label: 'No apta' },
  { value: 'PENDIENTE_INSPECCION', label: 'Pendiente de inspección' },
] as const;

export const PEST_LEVELS = [
  { value: 'CONFIRMADA', label: 'Plaga confirmada' },
  { value: 'PROBABLE', label: 'Plaga probable' },
  { value: 'SOSPECHA', label: 'Sospecha de infestación' },
  { value: 'SIN_IDENTIFICAR', label: 'Sin identificación todavía' },
] as const;

export const STATUS_META: Record<string, { label: string; cls: string; badge: 'PRELIMINAR' | 'VALIDADA' | 'AUTORIZADA' }> = {
  BORRADOR: { label: 'Borrador', cls: 'bg-slate-200 text-slate-700', badge: 'PRELIMINAR' },
  ESTIMACION_PRELIMINAR: { label: 'Estimación preliminar', cls: 'bg-amber-100 text-amber-800', badge: 'PRELIMINAR' },
  PENDIENTE_INSPECCION: { label: 'Pendiente de inspección', cls: 'bg-sky-100 text-sky-800', badge: 'PRELIMINAR' },
  PENDIENTE_VALIDACION: { label: 'Pendiente de validación técnica', cls: 'bg-violet-100 text-violet-800', badge: 'PRELIMINAR' },
  VALIDADA: { label: 'Propuesta validada', cls: 'bg-cobalt-100 text-cobalt-800', badge: 'VALIDADA' },
  ENVIADA: { label: 'Enviada', cls: 'bg-cobalt-100 text-cobalt-900', badge: 'VALIDADA' },
  EN_SEGUIMIENTO: { label: 'En seguimiento', cls: 'bg-teal-100 text-teal-800', badge: 'VALIDADA' },
  ACEPTADA: { label: 'Aceptada', cls: 'bg-acid-300 text-cobalt-950', badge: 'AUTORIZADA' },
  RECHAZADA: { label: 'Rechazada', cls: 'bg-red-100 text-red-700', badge: 'PRELIMINAR' },
  VENCIDA: { label: 'Vencida', cls: 'bg-stone-200 text-stone-600', badge: 'PRELIMINAR' },
};

// Estados de seguimiento permitidos (flujo comercial)
export const STATUS_FLOW: Record<string, string[]> = {
  BORRADOR: ['ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION', 'PENDIENTE_VALIDACION'],
  ESTIMACION_PRELIMINAR: ['PENDIENTE_INSPECCION', 'PENDIENTE_VALIDACION', 'ENVIADA', 'RECHAZADA', 'VENCIDA'],
  PENDIENTE_INSPECCION: ['ESTIMACION_PRELIMINAR', 'PENDIENTE_VALIDACION'],
  PENDIENTE_VALIDACION: ['VALIDADA', 'ESTIMACION_PRELIMINAR'],
  VALIDADA: ['ENVIADA', 'PENDIENTE_VALIDACION'],
  ENVIADA: ['EN_SEGUIMIENTO', 'ACEPTADA', 'RECHAZADA', 'VENCIDA'],
  EN_SEGUIMIENTO: ['ACEPTADA', 'RECHAZADA', 'VENCIDA', 'ENVIADA'],
  ACEPTADA: [],
  RECHAZADA: ['ESTIMACION_PRELIMINAR'],
  VENCIDA: ['ESTIMACION_PRELIMINAR', 'BORRADOR'],
};

export const ASSESSMENT_STATUS: Record<string, { label: string; cls: string }> = {
  COMPLETA: { label: 'Información completa', cls: 'bg-emerald-100 text-emerald-800' },
  PENDIENTE_INSPECCION: { label: 'Pendiente de inspección', cls: 'bg-sky-100 text-sky-800' },
  REQUIERE_ESPECIALIZADA: { label: 'Requiere evaluación especializada', cls: 'bg-amber-100 text-amber-800' },
  NO_APTA: { label: 'Condiciones no aptas', cls: 'bg-red-100 text-red-700' },
  NO_AUTORIZADA: { label: 'No autorizado para cotización técnica definitiva', cls: 'bg-red-100 text-red-700' },
};

export const REG_STATUS: Record<string, { label: string; cls: string }> = {
  VIGENTE_VERIFICADA: { label: 'Vigente verificada', cls: 'bg-emerald-100 text-emerald-800' },
  PENDIENTE_REVISION: { label: 'Pendiente de revisión', cls: 'bg-amber-100 text-amber-800' },
  MODIFICADA: { label: 'Modificada', cls: 'bg-sky-100 text-sky-800' },
  SUSTITUIDA: { label: 'Sustituida', cls: 'bg-violet-100 text-violet-800' },
  NO_APLICABLE: { label: 'No aplicable', cls: 'bg-stone-200 text-stone-600' },
};

export const MONEY = (n: number | null | undefined) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 }).format(n ?? 0);

export const NUM = (n: number | null | undefined, d = 0) =>
  new Intl.NumberFormat('es-MX', { maximumFractionDigits: d, minimumFractionDigits: d }).format(n ?? 0);

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}
