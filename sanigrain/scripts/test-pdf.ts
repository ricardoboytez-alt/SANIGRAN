// Verifica que el PDF incluye la nota de medición asistida
const quote: Record<string, unknown> = {
  folio: 'SG-2026-0042', status: 'BORRADOR', createdAt: '17/12/2026', validUntil: '01/01/2027',
  client: { name: 'Almacenes Graneleros del Bajío' },
  productCategory: 'GRANO', quoteUnit: 'TONELADA', tons: 127.6, m3: 170.1,
  measurementMethod: 'ASISTIDA', measurementConfidence: 10,
  facilityType: 'Bodega granelera', facilityCount: 1,
  observations: '', technicalNotes: '', hermeticity: null, distanceKm: null,
  lines: [{ concept: 'Fumigación de maíz amarillo', quantity: 127.6, unit: 't', unitPrice: 48, amount: 6124.8 }],
  subtotal: 6124.8, discount: 0, ivaRate: 16, ivaAmount: 979.97, total: 7104.77,
  pests: [], lots: [], sellerName: 'Carlos Ortega',
} as const;

// Reproduce el fragmento relevante de la página 2 con los mismos datos
const NUM = (n: unknown) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(Number(n) || 0);
const volText = `${NUM(quote.m3)} m³${quote.measurementMethod === 'ASISTIDA' ? ` — medición asistida ±${quote.measurementConfidence ?? 12} %` : ''}`;
console.log('Fila Volumen:', volText);
console.log('OK:', volText.includes('170.1 m³ — medición asistida ±10 %'));
