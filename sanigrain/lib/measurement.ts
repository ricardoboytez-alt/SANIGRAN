// SANIGRAIN MX — Medición de instalaciones asistida por cámara (m³)
// Lógica compartida entre el asistente de medición (wizard) y las vistas de revisión.

export type MeasureShape = 'RECTANGULO' | 'CILINDRO' | 'MONTICULO';

export type MeasureDimKey = 'largo' | 'ancho' | 'alto' | 'diametro' | 'altura' | 'base' | 'alturaPico';

// Una dimensión medida: valor en metros, origen (foto calibrada o captura manual),
// miniatura de la foto y metros reales de la línea de referencia usada para calibrar.
export interface MeasureDim {
  value: number;
  source: 'FOTO' | 'MANUAL';
  photo?: string; // dataURL JPEG comprimido (opcional)
  refM?: number; // longitud real (m) de la referencia en la foto
}

export interface MeasureData {
  shape: MeasureShape;
  dims: Partial<Record<MeasureDimKey, MeasureDim>>;
  volumeM3: number;
  formula: string;
  confidence: number; // banda de confianza ±% sobre el volumen
  appliedAt: string; // ISO
}

export const MEASURE_SHAPES: { key: MeasureShape; label: string; formula: string; dims: MeasureDimKey[] }[] = [
  { key: 'RECTANGULO', label: 'Bodega rectangular', formula: 'V = largo × ancho × altura', dims: ['largo', 'ancho', 'alto'] },
  { key: 'CILINDRO', label: 'Silo cilíndrico', formula: 'V = π × (diámetro/2)² × altura', dims: ['diametro', 'altura'] },
  { key: 'MONTICULO', label: 'Montículo a granel', formula: 'V ≈ ½ × base × altura del pico × largo', dims: ['base', 'alturaPico', 'largo'] },
];

export const DIM_LABELS: Record<MeasureDimKey, string> = {
  largo: 'Largo',
  ancho: 'Ancho',
  alto: 'Altura / nivel del grano',
  diametro: 'Diámetro',
  altura: 'Altura',
  base: 'Base del montículo',
  alturaPico: 'Altura del pico',
};

// Referencias típicas para calibrar (objetos de tamaño conocido en una bodega)
export const REFERENCE_PRESETS = [
  { label: 'Puerta metálica estándar', m: 3 },
  { label: 'Tarima / pallet (lado largo)', m: 1.2 },
  { label: 'Persona adulta', m: 1.7 },
  { label: 'Lámina de techo (salida)', m: 2.44 },
];

/** Volumen según geometría. Devuelve 0 si faltan dimensiones. */
export function computeMeasureVolume(shape: MeasureShape, dims: Partial<Record<MeasureDimKey, MeasureDim>>): { volume: number; formula: string } {
  const v = (k: MeasureDimKey) => dims[k]?.value ?? 0;
  if (shape === 'RECTANGULO') {
    const { largo, ancho, alto } = { largo: v('largo'), ancho: v('ancho'), alto: v('alto') };
    return { volume: largo > 0 && ancho > 0 && alto > 0 ? largo * ancho * alto : 0, formula: 'V = largo × ancho × altura' };
  }
  if (shape === 'CILINDRO') {
    const d = v('diametro'), h = v('altura');
    return { volume: d > 0 && h > 0 ? Math.PI * (d / 2) * (d / 2) * h : 0, formula: 'V = π × (diámetro/2)² × altura' };
  }
  const { base, alturaPico, largo } = { base: v('base'), alturaPico: v('alturaPico'), largo: v('largo') };
  return { volume: base > 0 && alturaPico > 0 && largo > 0 ? 0.5 * base * alturaPico * largo : 0, formula: 'V ≈ ½ × base × altura del pico × largo' };
}

/**
 * Banda de confianza del volumen estimado:
 *  - Todas las dimensiones medidas sobre foto calibrada → ±6 %
 *  - Combinación foto + captura manual → ±10 %
 *  - Todas capturadas a mano → ±12 %
 */
export function confidenceFor(dims: Partial<Record<MeasureDimKey, MeasureDim>>): number {
  const list = Object.values(dims).filter((d): d is MeasureDim => !!d && d.value > 0);
  if (list.length === 0) return 12;
  const photos = list.filter((d) => d.source === 'FOTO').length;
  if (photos === list.length) return 6;
  if (photos === 0) return 12;
  return 10;
}

/** Rango estimado del volumen dada la banda de confianza ±%. */
export function volumeRange(volume: number, confidence: number): [number, number] {
  const f = confidence / 100;
  return [volume * (1 - f), volume * (1 + f)];
}

export function formatRange(volume: number, confidence: number): string {
  const [lo, hi] = volumeRange(volume, confidence);
  const fmt = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(n);
  return `${fmt(lo)} – ${fmt(hi)} m³ (±${confidence} %)`;
}
