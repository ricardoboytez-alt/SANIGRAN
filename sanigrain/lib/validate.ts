// SANIGRAIN MX — Validación de entrada en el borde de la API (sin dependencias).
// Toda cadena que entra a la BD pasa por límite de longitud; todo número, por rango.
// Evita basura corruptora (strings kilométricos, IVA de 500%, NaN) proveniente
// del cliente aunque la sesión sea legítima.

/** Cadena acotada: null si viene vacía, truncada a `max` caracteres. */
export function cstr(v: unknown, max = 500): string | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

/** Número finito acotado a [min, max]; cae a `d` si no es numérico. */
export function cnum(v: unknown, min: number, max: number, d = 0): number {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  if (typeof n !== 'number' || !Number.isFinite(n)) return d;
  return Math.min(Math.max(n, min), max);
}

/** Entero acotado (conteos, cantidades) — redondea y cae a `d` si no es numérico. */
export function cint(v: unknown, min: number, max: number, d = 1): number {
  return Math.round(cnum(v, min, max, d));
}

/** Cadena que debe pertenecer a un conjunto cerrado (enum); si no → null. */
export function oneOf(v: unknown, allowed: readonly string[]): string | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v);
  return allowed.includes(s) ? s : null;
}

/** JSON serializable acotado en tamaño (para blobs como scenarios/dimensions). */
export function cjson(v: unknown, maxBytes = 20_000): string | null {
  const s = cstr(v, maxBytes);
  return s;
}
