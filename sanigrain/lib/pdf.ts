// PDF ejecutivo — SANIGRAIN MX (jsPDF, lado cliente)
// 5 páginas: portada · servicio · propuesta económica (+ comparativa de escenarios) · consideraciones técnicas · condiciones comerciales
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NUM } from '@/lib/constants';
import type { ScenarioSnapshot } from '@/lib/scenarios';

export const COBALT: [number, number, number] = [0, 71, 171];
export const COBALT_DARK: [number, number, number] = [6, 38, 84];
export const ACID: [number, number, number] = [195, 240, 0];
export const SLATE: [number, number, number] = [71, 85, 105];

const MXN = (n: number) => `$${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)}`;

export interface PdfQuote {
  folio: string;
  status: string;
  createdAt: string;
  validUntil: string;
  client: { name?: string; razonSocial?: string | null; rfc?: string | null; address?: string | null; city?: string | null; state?: string | null; contact?: string | null; phone?: string | null; email?: string | null };
  serviceType?: string | null;
  frequency?: string | null;
  productCategory: string;
  quoteUnit: string;
  tons: number;
  m3: number;
  measurementMethod?: string | null;
  measurementConfidence?: number | null;
  scenarios?: ScenarioSnapshot | null; // comparativa de escenarios (idea #3)
  scenarioApplied?: string | null;
  facilityType?: string | null;
  facilityCount: number;
  observations?: string | null;
  technicalNotes?: string | null;
  hermeticity?: string | null;
  distanceKm?: number | null;
  lines: { concept: string; quantity: number; unit: string; unitPrice: number; amount: number }[];
  subtotal: number;
  discount: number;
  ivaRate: number;
  ivaAmount: number;
  total: number;
  pests: { commonName: string; idLevel: string }[];
  lots: { productName: string; tons: number; presentation?: string | null; lotCode?: string | null }[];
  sellerName: string;
  sellerTitle?: string | null;
  sellerPhone?: string | null;
  sellerEmail?: string | null;
  sellerZone?: string | null;
  sellerCertification?: string | null;
  expediente?: { url: string; qr: string } | null; // idea #4: bloque QR de expediente digital
}

export interface PdfSettings {
  nombreComercial: string;
  razonSocial?: string | null;
  rfc?: string | null;
  domicilio?: string | null;
  phone?: string | null;
  email?: string | null;
  web?: string | null;
  bankData?: string | null;
  terms?: string | null;
  pdfIntro?: string | null;
  signatureName?: string | null;
  signatureTitle?: string | null;
  responsibleTechnical?: string | null;
  validityDays?: number;
}

function header(doc: jsPDF, settings: PdfSettings, folio: string, page: string) {
  // Banda cobalt
  doc.setFillColor(...COBALT_DARK);
  doc.rect(0, 0, 210, 24, 'F');
  // Acento acid lime
  doc.setFillColor(...ACID);
  doc.rect(0, 24, 210, 1.6, 'F');
  // Logo vectorial: grano dentro de círculo
  doc.setFillColor(...ACID);
  doc.circle(16, 12, 7, 'F');
  doc.setFillColor(...COBALT_DARK);
  doc.rect(14.6, 7.5, 2.8, 9, 'F');
  doc.triangle(14.6, 7.5, 16, 5.2, 17.4, 7.5, 'F');
  doc.triangle(14.6, 16.5, 16, 18.8, 17.4, 16.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(settings.nombreComercial || 'SANIGRAIN MX', 27, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 226, 250);
  doc.text('Cotizador de fumigación · Granos almacenados y madera · México', 27, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(`Folio ${folio}`, 195, 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(page, 195, 16, { align: 'right' });
}

function footer(doc: jsPDF, settings: PdfSettings, n: number) {
  doc.setDrawColor(219, 231, 251);
  doc.setLineWidth(0.5);
  doc.line(14, 285, 196, 285);
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.text(`${settings.razonSocial ?? settings.nombreComercial ?? ''} — ${settings.phone ?? ''} · ${settings.email ?? ''} · ${settings.web ?? ''}`, 14, 289);
  doc.text(`Página ${n} de 5`, 196, 289, { align: 'right' });
}

function badge(doc: jsPDF, status: string) {
  const isAutorizada = status === 'ACEPTADA';
  const isValidada = ['VALIDADA', 'ENVIADA', 'EN_SEGUIMIENTO'].includes(status);
  const label = isAutorizada ? 'SERVICIO AUTORIZADO PARA PROGRAMACIÓN' : isValidada ? 'PROPUESTA TÉCNICA VALIDADA' : 'PROPUESTA ECONÓMICA PRELIMINAR — PENDIENTE DE VALIDACIÓN TÉCNICA';
  const color: [number, number, number] = isAutorizada ? [132, 168, 0] : isValidada ? COBALT : [180, 83, 9];
  const bg: [number, number, number] = isAutorizada ? ACID : isValidada ? [219, 231, 251] : [254, 243, 199];
  doc.setFillColor(...bg);
  const w = 150;
  doc.roundedRect(30, 34, w, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...color);
  doc.text(label, 30 + w / 2, 40, { align: 'center' });
}

export function generateQuotePdf(quote: PdfQuote, settings: PdfSettings): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  /* ---------- PÁGINA 1 — PORTADA ---------- */
  header(doc, settings, quote.folio, 'PORTADA');
  // Marca de agua
  doc.setFontSize(46);
  doc.setTextColor(238, 244, 253);
  doc.setFont('helvetica', 'bold');
  doc.text(quote.status === 'BORRADOR' || quote.status === 'ESTIMACION_PRELIMINAR' ? 'PRELIMINAR' : '', 105, 160, { align: 'center' });

  badge(doc, quote.status);

  doc.setTextColor(...COBALT_DARK);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('Propuesta técnica y económica', 14, 58);
  doc.setTextColor(...COBALT);
  doc.text('Fumigación de granos almacenados y madera', 14, 67);
  doc.setDrawColor(...ACID);
  doc.setLineWidth(2);
  doc.line(14, 72, 60, 72);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE);
  doc.text(settings.pdfIntro || 'Propuesta para el control de plagas en productos almacenados e instalaciones.', 14, 80);

  // Bloque «Elaborada por» — datos reales del perfil del vendedor (nunca inventados):
  // solo se imprimen las líneas que el usuario capturó en Mi perfil.
  const sellerLines = [
    quote.sellerName,
    quote.sellerTitle,
    [quote.sellerPhone, quote.sellerEmail].filter(Boolean).join(' · '),
    quote.sellerZone ? `Zona: ${quote.sellerZone}` : '',
    quote.sellerCertification ? `Credencial: ${quote.sellerCertification}` : '',
  ].map((s) => String(s ?? '').trim()).filter(Boolean).join('\n');

  autoTable(doc, {
    startY: 90,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: COBALT, textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Datos de la propuesta', '']],
    body: [
      ['Cliente', quote.client.name ?? ''],
      ['Razón social', quote.client.razonSocial ?? ''],
      ['RFC', quote.client.rfc ?? ''],
      ['Ubicación del servicio', `${quote.client.address ?? ''} ${quote.client.city ?? ''}, ${quote.client.state ?? ''}`.trim()],
      ['Persona de contacto', quote.client.contact ?? ''],
      ['Teléfono / correo', `${quote.client.phone ?? ''} · ${quote.client.email ?? ''}`],
      ['Fecha de emisión', quote.createdAt],
      ['Vigencia', `${quote.validUntil} (${settings.validityDays ?? 15} días naturales)`],
      ['Elaborada por', sellerLines],
      ['Moneda', 'MXN — Pesos mexicanos'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45, textColor: COBALT_DARK }, 1: { cellWidth: 135 } },
  });

  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'italic');
  doc.text('Cotizar con precisión · Evaluar con responsabilidad · Documentar con rigor · Vender con inteligencia', 105, 275, { align: 'center' });

  // Expediente digital (idea #4): bloque QR en la portada
  if (quote.expediente?.qr) {
    doc.setFillColor(238, 244, 253);
    doc.roundedRect(14, 236, 182, 34, 2.5, 2.5, 'F');
    doc.setFillColor(...ACID);
    doc.rect(14, 236, 1.8, 34, 'F');
    doc.addImage(quote.expediente.qr, 'PNG', 19, 241, 24, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COBALT_DARK);
    doc.text('Expediente digital — seguimiento en línea', 48, 247);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE);
    doc.text('Escanea el código QR para consultar el estado del servicio, la bitácora de avance y descargar esta propuesta.', 48, 253, { maxWidth: 108 });
    doc.setFontSize(8.5);
    doc.setTextColor(...COBALT);
    const urlLines = doc.splitTextToSize(quote.expediente.url, 108) as string[];
    doc.text(urlLines.slice(0, 2), 48, 263);
  }
  footer(doc, settings, 1);

  /* ---------- PÁGINA 2 — DESCRIPCIÓN DEL SERVICIO ---------- */
  doc.addPage();
  header(doc, settings, quote.folio, 'DESCRIPCIÓN DEL SERVICIO');
  doc.setTextColor(...COBALT_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Descripción del servicio', 14, 38);

  const pestText = quote.pests.map((p) => `${p.commonName} (${p.idLevel})`).join('; ') || 'Sin registro de plaga objetivo';
  autoTable(doc, {
    startY: 44,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: COBALT, textColor: [255, 255, 255] },
    head: [['Concepto', 'Descripción']],
    body: [
      ['Tipo de producto', quote.productCategory === 'MADERA' ? 'Madera y productos de madera' : quote.productCategory],
      ['Tonelaje', `${NUM(quote.tons)} t (${NUM(quote.tons * 1000)} kg)`],
      ['Volumen', `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(quote.m3)} m³${quote.measurementMethod === 'ASISTIDA' ? ` — medición asistida ±${quote.measurementConfidence ?? 12} %` : ''}`],
      ['Tipo de almacenamiento', quote.facilityType ?? '—'],
      ['Número de instalaciones', String(quote.facilityCount)],
      ['Número de lotes', String(quote.lots.length)],
      ['Lotes', quote.lots.map((l) => `${l.productName} (${NUM(l.tons)} t${l.presentation ? `, ${l.presentation}` : ''})`).join('; ') || '—'],
      ['Plaga objetivo', pestText],
      ['Alcance comercial', quote.serviceType ?? '—'],
      ['Frecuencia', quote.frequency ?? '—'],
      ['Hermeticidad declarada', quote.hermeticity ?? 'Sin evaluar — pendiente de validación técnica'],
      ['Desplazamiento', quote.distanceKm ? `${NUM(quote.distanceKm)} km (ida y vuelta)` : 'Por definir'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45, textColor: COBALT_DARK }, 1: { cellWidth: 135 } },
  });

  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COBALT_DARK);
  doc.text('Observaciones', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  const obs = doc.splitTextToSize(quote.observations || 'Sin observaciones registradas.', 180) as string[];
  doc.text(obs, 14, y + 5);
  footer(doc, settings, 2);

  /* ---------- PÁGINA 3 — PROPUESTA ECONÓMICA ---------- */
  doc.addPage();
  header(doc, settings, quote.folio, 'PROPUESTA ECONÓMICA');
  doc.setTextColor(...COBALT_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Propuesta económica (MXN)', 14, 38);

  autoTable(doc, {
    startY: 44,
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: COBALT, textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Concepto', 'Cantidad', 'Unidad', 'Precio unitario', 'Importe']],
    body: quote.lines.map((l) => [l.concept, NUM(l.quantity, l.quantity % 1 ? 2 : 0), l.unit, MXN(l.unitPrice), MXN(l.amount)]),
    columnStyles: {
      1: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: y,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 2 },
    body: [
      ['Subtotal', MXN(quote.subtotal)],
      ...(quote.discount > 0 ? [['Descuentos', `- ${MXN(quote.discount)}`]] : []),
      [`IVA (${NUM(quote.ivaRate)}%)`, MXN(quote.ivaAmount)],
      ['Total a pagar', MXN(quote.total)],
    ],
    columnStyles: {
      0: { textColor: SLATE, cellWidth: 130, halign: 'right', fontStyle: 'normal' },
      1: { halign: 'right', textColor: COBALT_DARK },
    },
    didParseCell: (data) => {
      if (data.row.index === (quote.discount > 0 ? 3 : 2)) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 11;
        data.cell.styles.textColor = COBALT;
        data.cell.styles.fillColor = [238, 244, 253];
      }
    },
  });

  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'normal');
  doc.text('Precios en MXN. IVA configurable conforme al tratamiento fiscal. El precio mínimo de servicio se aplica cuando la base calculada es inferior al mínimo configurado.', 14, y + 55, { maxWidth: 180 });

  // Comparativa de escenarios (idea #3) — si hay snapshot guardado
  const snap = quote.scenarios;
  if (snap && snap.scenarios?.length === 3) {
    let y2 = y + 68;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...COBALT_DARK);
    doc.text('Comparativa de escenarios de servicio', 14, y2);
    y2 += 4;

    const sc = snap.scenarios;
    const col = (i: number) => sc[i];
    const rows: string[][] = [
      ['Alcance', col(0).label, col(1).label, col(2).label],
      ['Incluye', col(0).includes.length + ' línea(s)', col(1).includes.length + ' línea(s)', col(2).includes.length + ' línea(s)'],
      ['Subtotal', MXN(col(0).subtotal), MXN(col(1).subtotal), MXN(col(2).subtotal)],
      [`IVA (${NUM(snap.ivaRate)}%)`, MXN(col(0).iva), MXN(col(1).iva), MXN(col(2).iva)],
      ['Total anual', MXN(col(0).total), MXN(col(1).total), MXN(col(2).total)],
      [`Costo ${snap.unitBasis}`, MXN(col(0).perTon), MXN(col(1).perTon), MXN(col(2).perTon)],
      ['Margen simulado', col(0).margin != null ? `${NUM(col(0).margin, 1)} %` : '—', col(1).margin != null ? `${NUM(col(1).margin, 1)} %` : '—', col(2).margin != null ? `${NUM(col(2).margin, 1)} %` : '—'],
    ];
    autoTable(doc, {
      startY: y2,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: COBALT, textColor: [255, 255, 255], fontStyle: 'bold' },
      head: [['Concepto', 'A · Solo aplicación', 'B · + Monitoreo trimestral', 'C · Integral anual']],
      body: rows,
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 38, textColor: COBALT_DARK },
        1: { halign: 'right', cellWidth: 47 },
        2: { halign: 'right', cellWidth: 47 },
        3: { halign: 'right', cellWidth: 48 },
      },
      didParseCell: (data) => {
        // Resalta la columna del escenario aplicado
        const appliedIdx = sc.findIndex((s) => s.applied);
        if (appliedIdx >= 0 && data.section === 'body' && data.column.index === appliedIdx + 1) {
          data.cell.styles.fillColor = ACID;
          data.cell.styles.textColor = COBALT_DARK;
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.section === 'body' && data.row.index === 4) {
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
    const y3 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text(`Escenario aplicado a esta propuesta: ${snap.applied || 'ninguno (solo aplicación base)'}. Los tres escenarios comparten la misma base capturada (producto, tonelaje, distancia e instalación). Margen simulado con supuestos estándar (aplicación 60 %, monitoreo 45 %, sellado 55 %); la rentabilidad confirmada se calcula con los costos reales del servicio.`, 14, y3, { maxWidth: 182 });
  }
  footer(doc, settings, 3);

  /* ---------- PÁGINA 4 — CONSIDERACIONES TÉCNICAS ---------- */
  doc.addPage();
  header(doc, settings, quote.folio, 'CONSIDERACIONES TÉCNICAS');
  doc.setTextColor(...COBALT_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Consideraciones técnicas', 14, 38);

  autoTable(doc, {
    startY: 44,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: COBALT, textColor: [255, 255, 255] },
    head: [['Sección', 'Detalles']],
    body: [
      ['Condiciones del inmueble', `Tipo de instalación: ${quote.facilityType ?? 'por definir'} · Hermeticidad: ${quote.hermeticity ?? 'sin evaluar'}. La evaluación real del sitio prevalece sobre lo capturado en esta propuesta.`],
      ['Alcance de la propuesta', 'Estimación económica para el control de plagas en producto almacenado e instalaciones según el alcance comercial descrito. No incluye instrucciones de aplicación, dosis ni cantidades operativas de fumigantes.'],
      ['Condiciones previas', 'Acceso seguro al sitio, delimitación de áreas y disponibilidad de la instalación en la fecha programada.'],
      ['Requisitos documentales', 'Ficha técnica y hoja de datos de seguridad del producto autorizado; bitácora de servicio; verificación de registro vigente ante COFEPRIS y usos autorizados conforme a etiqueta.'],
      ['Restricciones', 'La fumigación en recinto cerrado requiere hermeticidad evaluada por personal técnico competente. Instalaciones con condiciones NO APTAS no serán tratadas hasta su corrección.'],
      ['Condiciones de seguridad', 'Operaciones con fumigantes de toxicidad aguda elevada (p. ej. generadores de fosfina) se realizan bajo evaluación de riesgos, plan de emergencia, EPP indicado, comunicación de peligros y personal competente conforme a NOM-018-STPS-2015, NOM-005-STPS-1998 y, cuando aplique, NOM-033-STPS-2015.'],
      ['Actividades excluidas', 'Reparaciones estructurales, impermeabilización, traslado de producto, tratamientos no autorizados por etiqueta y cualquier actividad no descrita en el alcance.'],
      ['Pendientes de inspección', quote.hermeticity === 'EVALUADA_DOCUMENTADA' ? 'Ninguno identificado en la captura; la inspección previa confirmará condiciones.' : 'Evaluación de hermeticidad, evaluación de riesgos in situ y confirmación de condiciones de seguridad del sitio.'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40, textColor: COBALT_DARK }, 1: { cellWidth: 140 } },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Notas técnicas', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  const notes = doc.splitTextToSize(quote.technicalNotes || 'Sin notas técnicas registradas.', 180) as string[];
  doc.text(notes, 14, y + 5);
  footer(doc, settings, 4);

  /* ---------- PÁGINA 5 — CONDICIONES COMERCIALES ---------- */
  doc.addPage();
  header(doc, settings, quote.folio, 'CONDICIONES COMERCIALES');
  doc.setTextColor(...COBALT_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Condiciones comerciales', 14, 38);

  autoTable(doc, {
    startY: 44,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: COBALT, textColor: [255, 255, 255] },
    head: [['Condición', 'Detalle']],
    body: [
      ['Vigencia de la propuesta', `${settings.validityDays ?? 15} días naturales a partir de la fecha de emisión (${quote.validUntil}).`],
      ['Forma de pago', '50% de anticipo y 50% contra la programación del servicio. Transferencia electrónica.'],
      ['Datos de pago', settings.bankData ?? 'Por confirmar'],
      ['Programación', 'Sujeta a evaluación técnica previa del sitio y a disponibilidad de personal competente y equipo.'],
      ['Responsabilidades del cliente', 'Proporcionar acceso seguro, información veraz de la instalación y del producto, personal para apoyo en maniobras cuando se requiera, y condiciones eléctricas/estructurales seguras.'],
      ['Responsabilidades del prestador', 'Personal competente, producto autorizado con documentación vigente, evaluación técnica previa, bitácora de servicio, medidas de seguridad conforme a normativa STPS aplicable y comunicación oportuna.'],
      ['Aceptación', 'La aceptación de esta propuesta implica el conocimiento de las condiciones técnicas y comerciales descritas. La firma del cliente indica conformidad con el alcance comercial; NO constituye autorización de aplicación, que corresponde al personal técnico competente.'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45, textColor: COBALT_DARK }, 1: { cellWidth: 135 } },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
  // Firmas
  doc.setDrawColor(...COBALT);
  doc.setLineWidth(0.6);
  doc.line(20, y + 18, 85, y + 18);
  doc.line(115, y + 18, 180, y + 18);
  doc.setFontSize(8.5);
  doc.setTextColor(...COBALT_DARK);
  doc.setFont('helvetica', 'bold');
  doc.text('Nombre y firma del cliente', 52.5, y + 22, { align: 'center' });
  doc.text(`${settings.signatureName ?? 'Responsable'} — ${settings.signatureTitle ?? 'Supervisor técnico'}`, 147.5, y + 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE);
  doc.setFontSize(7.5);
  doc.text('Nombre, RFC y fecha de aceptación', 52.5, y + 26, { align: 'center' });
  doc.text(settings.responsibleTechnical ?? '', 147.5, y + 26, { align: 'center' });

  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  const terms = doc.splitTextToSize(settings.terms ?? '', 180) as string[];
  doc.text(terms, 14, y + 36);
  footer(doc, settings, 5);

  return doc;
}

export function downloadQuotePdf(quote: PdfQuote, settings: PdfSettings) {
  const doc = generateQuotePdf(quote, settings);
  doc.save(`${quote.folio}-SANIGRAIN.pdf`);
}
