/**
 * SANIGRAIN MX — Seed de datos demo (editable por el administrador)
 * Correr con: npx tsx scripts/seed.ts
 */
import 'dotenv/config';
import { PrismaClient } from '../app/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { scryptSync, randomBytes } from 'node:crypto';

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }) });

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

// RNG determinista para datos reproducibles
let s = 42;
const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
const ri = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const rf = (a: number, b: number, d = 1) => Math.round((a + rnd() * (b - a)) * 10 ** d) / 10 ** d;

async function main() {
  console.log('Limpiando base de datos...');
  await db.chatMessage.deleteMany();
  await db.debugLog.deleteMany();
  await db.followUp.deleteMany();
  await db.quoteValidation.deleteMany();
  await db.technicalAssessment.deleteMany();
  await db.quotePest.deleteMany();
  await db.quoteLot.deleteMany();
  await db.quoteLine.deleteMany();
  await db.quote.deleteMany();
  await db.tariff.deleteMany();
  await db.regulatoryDoc.deleteMany();
  await db.fumigantProduct.deleteMany();
  await db.pest.deleteMany();
  await db.product.deleteMany();
  await db.client.deleteMany();
  await db.user.deleteMany();
  await db.companySettings.deleteMany();

  // ---------- USUARIOS (4 roles) ----------
  console.log('Usuarios...');
  const pwd = hashPassword('Sanigrain2026!');
  const admin = await db.user.create({ data: { name: 'Ing. Laura Méndez', email: 'admin@sanigrain.mx', passwordHash: pwd, role: 'ADMIN' } });
  const vendedor1 = await db.user.create({ data: { name: 'Carlos Ortega', email: 'vendedor@sanigrain.mx', passwordHash: pwd, role: 'VENDEDOR' } });
  const vendedor2 = await db.user.create({ data: { name: 'Mariana Ruiz', email: 'vendedor2@sanigrain.mx', passwordHash: pwd, role: 'VENDEDOR' } });
  const supervisor = await db.user.create({ data: { name: 'Ing. Daniel Castañeda', email: 'supervisor@sanigrain.mx', passwordHash: pwd, role: 'SUPERVISOR' } });
  await db.user.create({ data: { name: 'Técnico Operativo', email: 'operaciones@sanigrain.mx', passwordHash: pwd, role: 'OPERACIONES' } });

  // ---------- CONFIGURACIÓN EMPRESARIAL ----------
  await db.companySettings.create({
    data: {
      id: '1',
      nombreComercial: 'SANIGRAIN MX',
      razonSocial: 'Fumigación Especializada Agroindustrial S.A. de C.V.',
      rfc: 'FEA201217QA0 (dato demo — corregir)',
      domicilio: 'Av. Tecnológico 1450, Col. Parque Industrial, Celaya, Guanajuato',
      phone: '+52 461 123 4567',
      email: 'contacto@sanigrain.mx',
      web: 'www.sanigrain.mx',
      bankData: 'BBVA — Cuenta 0123456789 CLABE 012180001234567890 (datos demo — corregir)',
      validityDays: 15,
      ivaRate: 16,
      terms: 'Precios en MXN. Servicio sujeto a evaluación técnica previa y a la disponibilidad de personal competente. La presente propuesta es una estimación económica y NO constituye autorización para ejecutar una fumigación ni instrucciones de aplicación. Las dosis, tiempos de exposición y condiciones operativas se determinan conforme a la etiqueta vigente del producto autorizado y a la evaluación del sitio por personal técnico competente.',
      pdfIntro: 'Propuesta técnica y económica para el control de plagas en productos almacenados e instalaciones.',
      signatureName: 'Ing. Daniel Castañeda',
      signatureTitle: 'Supervisor Técnico',
      responsibleTechnical: 'Ing. Daniel Castañeda — Responsable Técnico',
    },
  });

  // ---------- CATÁLOGO DE PRODUCTOS (granos, semillas, oleaginosas, madera) ----------
  console.log('Catálogos...');
  const productsData = [
    { name: 'Maíz amarillo', category: 'GRANO', densityKgM3: 750 },
    { name: 'Maíz blanco', category: 'GRANO', densityKgM3: 750 },
    { name: 'Trigo', category: 'GRANO', densityKgM3: 800 },
    { name: 'Arroz paddy', category: 'GRANO', densityKgM3: 600 },
    { name: 'Frijol', category: 'GRANO', densityKgM3: 800 },
    { name: 'Sorgo', category: 'GRANO', densityKgM3: 720 },
    { name: 'Cebada', category: 'GRANO', densityKgM3: 650 },
    { name: 'Avena', category: 'GRANO', densityKgM3: 520 },
    { name: 'Semilla certificada (maíz)', category: 'SEMILLA', densityKgM3: 740 },
    { name: 'Soya (oleaginosa)', category: 'OLEAGINOSA', densityKgM3: 750 },
    { name: 'Cártamo (oleaginosa)', category: 'OLEAGINOSA', densityKgM3: 600 },
    { name: 'Madera en rollo', category: 'MADERA', densityKgM3: null as unknown as number, notes: 'Cotizar por m3 o por lote; densidad según especie' },
    { name: 'Madera aserrada / tablones', category: 'MADERA', densityKgM3: null as unknown as number, notes: 'Cotizar por m3 o por lote' },
    { name: 'Tarimas / pallets de madera', category: 'MADERA', densityKgM3: null as unknown as number, notes: 'Cotizar por pieza, lote o número de tarimas' },
    { name: 'Cajas y embalaje de madera', category: 'MADERA', densityKgM3: null as unknown as number, notes: 'Embalaje de madera en comercio internacional — referirse a NIMF-15' },
    { name: 'Otro', category: 'OTRO', densityKgM3: null as unknown as number, notes: 'Capturar densidad aparente mediante medición' },
  ];
  for (const p of productsData) await db.product.create({ data: p });

  // ---------- CATÁLOGO DE PLAGAS ----------
  const pestsData = [
    { commonName: 'Gorgojo del maíz', scientificName: 'Sitophilus zeamais', category: 'GRANO', primary: true, description: 'Plaga primaria de granos enteros; perfora el grano y completa su ciclo dentro de él.' },
    { commonName: 'Gorgojo del arroz', scientificName: 'Sitophilus oryzae', category: 'GRANO', primary: true, description: 'Ataca arroz, trigo, maíz y otros granos almacenados.' },
    { commonName: 'Gorgojo del trigo', scientificName: 'Sitophilus granarius', category: 'GRANO', primary: true, description: 'Plaga primaria sin alas, frecuente en almacenes templados.' },
    { commonName: 'Palomilla india de la harina', scientificName: 'Plodia interpunctella', category: 'GRANO', primary: false, description: 'Plaga secundaria; larvas en productos procesados y granos dañados.' },
    { commonName: 'Palomilla mediterránea de la harina', scientificName: 'Ephestia kuehniella', category: 'GRANO', primary: false, description: 'Plaga secundaria de harinas y granos molidos.' },
    { commonName: 'Tribolio confuso', scientificName: 'Tribolium confusum', category: 'GRANO', primary: false, description: 'Plaga secundaria de granos dañados y subproductos.' },
    { commonName: 'Tribolio castaño', scientificName: 'Tribolium castaneum', category: 'GRANO', primary: false, description: 'Plaga secundaria muy común en ambientes cálidos.' },
    { commonName: 'Barrenador mayor de los granos', scientificName: 'Prostephanus truncatus', category: 'GRANO', primary: true, description: 'Perfora granos enteros, especialmente maíz; mayor daño en zonas tropicales.' },
    { commonName: 'Barrenillo menor de los granos', scientificName: 'Rhyzopertha dominica', category: 'GRANO', primary: true, description: 'Plaga primaria de granos enteros; difícil de detectar en etapas tempranas.' },
    { commonName: 'Ácaros de productos almacenados', scientificName: 'Tyrophagus spp. / Acarus siro', category: 'GRANO', primary: false, description: 'Se asocian a humedad elevada; contaminan el producto.' },
    { commonName: 'Cacahuacil', scientificName: 'Caryedon serratus', category: 'GRANO', primary: false, description: 'Perforador de cacahuate y otras leguminosas almacenadas.' },
    { commonName: 'Termita de madera seca', scientificName: 'Cryptotermes brevis', category: 'MADERA', primary: true, description: 'Colonia dentro de la madera seca; daña tarimas, cajas, vigas y muebles.' },
    { commonName: 'Termita subterránea', scientificName: 'Reticulitermes spp.', category: 'MADERA', primary: true, description: 'Construye túneles desde el suelo; daña madera en contacto con humedad.' },
    { commonName: 'Barrenillo de la madera', scientificName: 'Xyleborus spp.', category: 'MADERA', primary: false, description: 'Taladros en madera en rollo y aserrada; perforaciones de 1-2 mm.' },
    { commonName: 'Carcoma', scientificName: 'Anobiidae (familia)', category: 'MADERA', primary: false, description: 'Perforaciones pequeñas en madera almacenada y embalajes.' },
    { commonName: 'Taladro de la madera', scientificName: 'Hylotrupes bajulus', category: 'MADERA', primary: false, description: 'Larvas en madera estructural de coníferas.' },
    { commonName: 'Sin identificación', scientificName: null, category: 'GENERAL', primary: false, description: 'Evidencia de actividad sin identificación taxonómica; requiere muestreo y evaluación técnica.' },
  ];
  const pests: Record<string, string> = {};
  for (const p of pestsData) { const r = await db.pest.create({ data: p }); pests[p.commonName] = r.id; }

  // ---------- CATÁLOGO DE PRODUCTOS FUMIGANTES (documental; sin dosis) ----------
  const fumData = [
    { commercialName: 'Fostoxin (fosfuro de aluminio)', manufacturer: 'Detia Degesch de México', activeIngredient: 'Fosfuro de aluminio 55-57%', formulation: 'Tabletas / pellets que liberan fosfina en contacto con humedad', presentation: 'Tubo de 30 tabletas', authorizedUses: 'Fumigación de granos almacenados e instalaciones (verificar uso autorizado vigente)', authorizedGrains: 'Maíz, trigo, sorgo, arroz, frijol, cebada, avena (verificar etiqueta)', targetPests: 'Gorgojos, palomillas, barrenadores, tribolios', hazardClass: 'Toxicidad aguda elevada — manejo exclusivo por personal competente', restrictions: 'Recinto cerrado con hermeticidad evaluada; nunca aplicar sin evaluación de riesgos', docStatus: 'PENDIENTE', category: 'GRANO' },
    { commercialName: 'Phostoxin', manufacturer: 'Degesch America / Detia Degesch', activeIngredient: 'Fosfuro de aluminio', formulation: 'Tabletas y pellets', presentation: 'Bidón metálico hermético', authorizedUses: 'Fumigación de productos almacenados (verificar registro y etiqueta vigente)', authorizedGrains: 'Granos y semillas (verificar etiqueta)', targetPests: 'Insectos de productos almacenados', hazardClass: 'Toxicidad aguda elevada', restrictions: 'Restricciones de ventilación y liberación por personal competente', docStatus: 'PENDIENTE', category: 'GRANO' },
    { commercialName: 'Magtoxin (fosfuro de magnesio)', manufacturer: 'Detia Degesch', activeIngredient: 'Fosfuro de magnesio', formulation: 'Tabletas / placas', presentation: 'Bidón hermético', authorizedUses: 'Fumigación de granos y espacios cerrados (verificar vigencia)', authorizedGrains: 'Granos almacenados (verificar etiqueta)', targetPests: 'Insectos de almacén', hazardClass: 'Toxicidad aguda elevada', restrictions: 'No usar en instalaciones no herméticas', docStatus: 'PENDIENTE', category: 'GRANO' },
    { commercialName: 'Fumi-Cel / Fumi-Strip', manufacturer: 'AMVAC (Great Lakes)', activeIngredient: 'Fosfuro de magnesio', formulation: 'Placas / tiras', presentation: 'Latas selladas', authorizedUses: 'Fumigación de granos almacenados (verificar etiqueta)', authorizedGrains: 'Granos y oleaginosas', targetPests: 'Insectos de granos almacenados', hazardClass: 'Toxicidad aguda elevada', restrictions: 'Aplicación y liberación por personal competente', docStatus: 'PENDIENTE', category: 'GRANO' },
    { commercialName: 'ECO2FUME', manufacturer: 'Cytec Industries / Solvay', activeIngredient: 'Fosfina 2% en dióxido de carbono', formulation: 'Gas listo para aplicar en cilindro', presentation: 'Cilindros presurizados', authorizedUses: 'Fumigación de espacios cerrados y productos almacenados (verificar uso)', authorizedGrains: 'Granos almacenados', targetPests: 'Insectos de productos almacenados', hazardClass: 'Gas tóxico — cilindros presurizados', restrictions: 'Requiere equipo de aplicación especializado y evaluación de hermeticidad', docStatus: 'PENDIENTE', category: 'GRANO' },
    { commercialName: 'Bromuro de metilo (uso QPS)', manufacturer: 'Proveedores autorizados', activeIngredient: 'Bromuro de metilo 100%', formulation: 'Gas licuado', presentation: 'Cilindros', authorizedUses: 'Usos cuarentenarios (QPS): embalaje de madera (NIMF-15), producto para exportación', authorizedGrains: 'Aplicaciones de cuarentena y prefumigación — restringido', targetPests: 'Plagas cuarentenarias en madera y embalajes', hazardClass: 'Gas tóxico; sustancia agotadora de ozono', restrictions: 'Uso fuertemente restringido por tratados internacionales; solo usos QPS autorizados', docStatus: 'PENDIENTE', category: 'MADERA' },
    { commercialName: 'Sulfurilo de fluoruro (p. ej. ProFume)', manufacturer: 'Dow AgroSciences', activeIngredient: 'Sulfurilo de fluoruro', formulation: 'Gas comprimido', presentation: 'Cilindros', authorizedUses: 'Fumigación de estructuras, instalaciones vacías y productos almacenados (verificar etiqueta)', authorizedGrains: 'Instalaciones vacías y productos seleccionados', targetPests: 'Termitas de madera seca, insectos de productos almacenados', hazardClass: 'Gas tóxico', restrictions: 'Requiere equipo de monitoreo de concentraciones y personal certificado', docStatus: 'PENDIENTE', category: 'MADERA' },
    { commercialName: 'Trampa de feromonas (monitoreo)', manufacturer: 'Proveedores de MIP', activeIngredient: 'Feromonas sintéticas (no fumigante)', formulation: 'Trampa adhesiva con atrayente', presentation: 'Caja con 10 trampas', authorizedUses: 'Monitoreo de palomillas y gorgojos en almacenes', authorizedGrains: 'N/A — herramienta de monitoreo', targetPests: 'Plodia interpunctella, Ephestia kuehniella, Sitophilus spp.', hazardClass: 'Bajo riesgo', restrictions: 'No es un método de control; complemento del manejo integrado', docStatus: 'VERIFICADO', category: 'GENERAL' },
  ];
  for (const f of fumData) await db.fumigantProduct.create({ data: f });

  // ---------- MOTOR DE PRECIOS — TARIFAS DEMO (editables) ----------
  const tariffsData = [
    { mode: 'TONELADA', scope: 'GRANO', label: 'Fumigación de grano almacenado (por tonelada)', price: 48, minService: 3500 },
    { mode: 'TONELADA', scope: null as unknown as string, label: 'Fumigación de producto almacenado (tarifa general por tonelada)', price: 52, minService: 3500 },
    { mode: 'M3', scope: 'MADERA', label: 'Fumigación de madera (por metro cúbico)', price: 38, minService: 4200 },
    { mode: 'M3', scope: null as unknown as string, label: 'Fumigación por volumen (por m3)', price: 30, minService: 3500 },
    { mode: 'SILO', scope: null as unknown as string, label: 'Tratamiento de silo (por estructura)', price: 2800, minService: 0 },
    { mode: 'BODEGA', scope: null as unknown as string, label: 'Tratamiento de bodega (por instalación)', price: 4500, minService: 0 },
    { mode: 'LOTE', scope: null as unknown as string, label: 'Tratamiento de lote / encostalado (por lote)', price: 1900, minService: 0 },
    { mode: 'INSPECCION', scope: null as unknown as string, label: 'Evaluación técnica / inspección previa', price: 1200, minService: 0 },
    { mode: 'MONITOREO', scope: null as unknown as string, label: 'Programa de monitoreo mensual', price: 2600, minService: 0 },
    { mode: 'VISITA', scope: null as unknown as string, label: 'Visita técnica de inspección programada', price: 950, minService: 0 },
    { mode: 'KM', scope: null as unknown as string, label: 'Desplazamiento (por km, ida y vuelta)', price: 12, minService: 0 },
  ];
  for (const t of tariffsData) await db.tariff.create({ data: t });

  // ---------- CLIENTES ----------
  const clientsData = [
    { name: 'Almacenes Graneleros del Bajío', razonSocial: 'Almacenes Graneleros del Bajío S.A. de C.V.', rfc: 'AGB120315H12', phone: '477 123 4567', email: 'compras@granelerosbajio.mx', contact: 'Ing. Pedro Salazar', city: 'León', state: 'Guanajuato', address: 'Carretera León-Silao km 12' },
    { name: 'Trigales del Norte', razonSocial: 'Trigales del Norte S. de R.L.', rfc: 'TNO150820K3A', phone: '81 8123 4567', email: 'operaciones@trigalesnorte.mx', contact: 'Sra. Elena Vargas', city: 'Monterrey', state: 'Nuevo León', address: 'Av. Industrias 220' },
    { name: 'Silos del Papaloapan', razonSocial: 'Silos del Papaloapan S.A. de C.V.', rfc: 'SPP180410M7B', phone: '288 123 4568', email: 'almacen@silospapaloapan.mx', contact: 'Ing. Marco Herrera', city: 'Tuxtepec', state: 'Oaxaca', address: 'Camino a Playa Limón s/n' },
    { name: 'Agroacopio Sinaloa', razonSocial: 'Agroacopio del Valle S.A. de C.V.', rfc: 'ASV140605P4C', phone: '667 123 4569', email: 'gerencia@agroacopiosin.mx', contact: 'Lic. Rosario Beltrán', city: 'Culiacán', state: 'Sinaloa', address: 'Blvd. Agroindustrial 890' },
    { name: 'Centro de Acopio El Mezquital', razonSocial: 'Productores del Mezquital S.C.', rfc: 'PME190722R9D', phone: '771 123 4570', email: 'mezquital@acopio.mx', contact: 'Ing. Jorge Nava', city: 'Pachuca', state: 'Hidalgo', address: 'Carretera Pachuca-Ixmiquilpan km 34' },
    { name: 'Semillas Calidad del Centro', razonSocial: 'Semillas Calidad del Centro S.A. de C.V.', rfc: 'SCC160503T2E', phone: '55 5512 3456', email: 'calidad@semillascc.mx', contact: 'Dra. Ana Fuentes', city: 'Toluca', state: 'Estado de México', address: 'Parque Industrial Lerma, Nave 14' },
    { name: 'Maderas Industriales de Occidente', razonSocial: 'Maderas Industriales de Occidente S.A. de C.V.', rfc: 'MIO170908V6F', phone: '33 3612 4567', email: 'patio@maderasoccidente.mx', contact: 'Ing. Ramón Padilla', city: 'Guadalajara', state: 'Jalisco', address: 'Periférico Oriente 4560' },
    { name: 'Cosecha Dorada del Norte', razonSocial: 'Cosecha Dorada del Norte S.A. de C.V.', rfc: 'CDN200114X8G', phone: '644 123 4571', email: 'bodega@cosechadorada.mx', contact: 'Sr. Iván Quintero', city: 'Ciudad Obregón', state: 'Sonora', address: 'Camino al Valle del Yaqui km 7' },
    { name: 'Empaque y Tarimas Pacífico', razonSocial: 'Empaque y Tarimas del Pacífico S. de R.L.', rfc: 'ETP210327Y1H', phone: '312 123 4572', email: 'planta@tarimaspacifico.mx', contact: 'Srta. Gloria Cárdenas', city: 'Tepic', state: 'Nayarit', address: 'Polígono Industrial Adolfo López Mateos' },
    { name: 'Almacenadora Cevallos', razonSocial: 'Almacenadora Cevallos, S.A.', rfc: 'ACE110402Z4J', phone: '222 123 4573', email: 'custodia@almcevallos.mx', contact: 'Lic. Sofía Álvarez', city: 'Puebla', state: 'Puebla', address: 'Complejo Industrial Angelópolis, Lote 9' },
    { name: 'Harineras del Altiplano', razonSocial: 'Harineras del Altiplano S.A. de C.V.', rfc: 'HAL130618B7K', phone: '442 123 4574', email: 'compras@harinerasaltiplano.mx', contact: 'Ing. Luis Zamudio', city: 'Querétaro', state: 'Querétaro', address: 'Parque Tecnológico Aeroespacial, Módulo 3' },
    { name: 'Arrozales del Sureste', razonSocial: 'Arrozales del Sureste S.C.', rfc: 'ASE220915C0L', phone: '993 123 4575', email: 'secado@arrozalesse.mx', contact: 'Ing. Tomás Canul', city: 'Villahermosa', state: 'Tabasco', address: 'Río Tepetitán 145' },
  ];
  const clients: Record<string, string> = {};
  for (const c of clientsData) { const r = await db.client.create({ data: c }); clients[c.name] = r.id; }

  // ---------- COTIZACIONES HISTÓRICAS (~42) ----------
  console.log('Cotizaciones históricas...');
  const now = new Date();
  const monthsBack = [5, 4, 3, 2, 1, 0]; // jun..dic 2026
  const grainNames = ['Maíz amarillo', 'Maíz blanco', 'Trigo', 'Arroz paddy', 'Frijol', 'Sorgo', 'Cebada', 'Avena', 'Semilla certificada (maíz)', 'Soya (oleaginosa)'];
  const woodNames = ['Madera en rollo', 'Madera aserrada / tablones', 'Tarimas / pallets de madera', 'Cajas y embalaje de madera'];
  const grainPests = ['Gorgojo del maíz', 'Gorgojo del arroz', 'Palomilla india de la harina', 'Tribolio castaño', 'Barrenador mayor de los granos', 'Barrenillo menor de los granos', 'Ácaros de productos almacenados'];
  const woodPests = ['Termita de madera seca', 'Barrenillo de la madera', 'Carcoma'];
  const facilities = ['Silo metálico', 'Silo de concreto', 'Bodega granelera', 'Bodega convencional', 'Almacenamiento encostalado', 'Supersacos', 'Contenedor', 'Centro de acopio'];
  const services = ['Fumigación de grano almacenado', 'Tratamiento de lote a granel', 'Tratamiento de silo', 'Tratamiento de bodega', 'Tratamiento de producto encostalado', 'Fumigación de instalaciones vacías'];
  const statusesPipeline = ['ACEPTADA', 'ACEPTADA', 'ACEPTADA', 'ENVIADA', 'EN_SEGUIMIENTO', 'RECHAZADA', 'VALIDADA', 'ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION', 'VENCIDA', 'ENVIADA', 'ACEPTADA'];
  const sellers = [vendedor1.id, vendedor2.id];
  const clientNames = clientsData.map(c => c.name);

  let folioN = 1;
  for (const m of monthsBack) {
    const perMonth = m === 0 ? 6 : ri(6, 8);
    for (let k = 0; k < perMonth; k++) {
      const isWood = rnd() < 0.22;
      const cat = isWood ? 'MADERA' : 'GRANO';
      const clientName = pick(clientNames);
      const createdAt = new Date(now.getFullYear(), now.getMonth() - m, ri(1, m === 0 ? Math.max(2, now.getDate() - 2) : 27), ri(8, 17), ri(0, 59));
      const status = m === 0 ? pick(['BORRADOR', 'ESTIMACION_PRELIMINAR', 'ENVIADA', 'PENDIENTE_INSPECCION', 'EN_SEGUIMIENTO', 'VALIDADA']) : statusesPipeline[(k + m) % statusesPipeline.length];
      const tons = isWood ? rf(60, 400, 0) : rf(120, 2400, 0);
      const price = isWood ? 38 : 48;
      const base = Math.round(tons * price);
      const evalFee = rnd() < 0.7 ? 1200 : 0;
      const dist = ri(12, 180);
      const transport = Math.round(dist * 12 * 2);
      const subtotal = base + evalFee + transport;
      const disc = status === 'ACEPTADA' && rnd() < 0.35 ? Math.round(subtotal * 0.05) : 0;
      const iva = Math.round((subtotal - disc) * 0.16);
      const total = subtotal - disc + iva;
      const facilityType = isWood ? pick(['Bodega convencional', 'Centro de acopio', 'Contenedor']) : pick(facilities);
      const pestName = isWood ? pick(woodPests) : pick(grainPests);
      const unit = isWood ? 'M3' : 'TONELADA';

      const q = await db.quote.create({
        data: {
          folio: `SG-2026-${String(folioN++).padStart(4, '0')}`,
          status,
          clientId: clients[clientName],
          userId: pick(sellers),
          productCategory: cat,
          quoteUnit: unit,
          serviceType: isWood ? (rnd() < 0.5 ? 'Fumigación de producto de madera almacenado' : 'Tratamiento de bodega') : pick(services),
          frequency: rnd() < 0.25 ? 'Programa periódico' : 'Servicio único',
          aGranel: !isWood ? rnd() < 0.7 : rnd() < 0.4,
          encostalado: isWood ? rnd() < 0.2 : rnd() < 0.15,
          occupied: rnd() < 0.8,
          personnelPresent: rnd() < 0.5,
          otherProducts: rnd() < 0.4,
          connectedFacilities: rnd() < 0.3,
          hermeticity: pick(['EVALUADA_DOCUMENTADA', 'EVALUADA_OBSERVACIONES', 'NO_EVALUADA', 'PENDIENTE_INSPECCION']),
          ventilation: rnd() < 0.7,
          openings: rnd() < 0.6,
          structuralDamage: rnd() < 0.2,
          hasPlans: rnd() < 0.6,
          safeAccess: rnd() < 0.85,
          riskAssessment: rnd() < 0.45,
          facilityType,
          facilityCount: facilityType.includes('Silo') ? ri(1, 6) : ri(1, 3),
          capacityTons: isWood ? null : rf(500, 12000, 0),
          occupancyTons: isWood ? null : Math.round(tons),
          tons,
          kg: tons * 1000,
          m3: isWood ? Math.round(tons * 1.2) : Math.round((tons * 1000) / 750),
          distanceKm: dist,
          subtotal,
          discount: disc,
          discountReason: disc > 0 ? 'Descuento por volumen autorizado' : null,
          ivaRate: 16,
          ivaAmount: iva,
          total,
          costOperative: Math.round(total * 0.18),
          costStaff: Math.round(total * 0.22),
          costMaterials: Math.round(total * 0.16),
          costLogistics: Math.round(total * 0.10),
          observations: isWood ? 'Cotización para control de plagas de madera en producto almacenado.' : 'Cotización para control de plagas en grano almacenado.',
          technicalNotes: 'Se requiere evaluación técnica previa del sitio y validación de hermeticidad cuando aplique fumigación en recinto cerrado. Dosis y condiciones operativas conforme a etiqueta del producto autorizado y procedimiento interno.',
          createdAt,
          updatedAt: createdAt,
          validUntil: new Date(createdAt.getTime() + 15 * 86400000),
          lots: {
            create: [{
              productName: isWood ? pick(woodNames) : pick(grainNames),
              category: cat,
              presentation: isWood ? pick(['A granel en patio', 'Embalado', 'Apilado']) : pick(['A granel', 'Encostalado', 'Supersacos de 1 t']),
              tons,
              kg: tons * 1000,
              m3: isWood ? Math.round(tons * 1.2) : Math.round((tons * 1000) / 750),
              condition: pick(['Conforme', 'Con observaciones de calidad']),
            }],
          },
          pests: {
            create: [{
              pestId: pests[pestName],
              commonName: pestName,
              idLevel: pick(['CONFIRMADA', 'PROBABLE', 'SOSPECHA']),
              evidence: pick(['Insectos vivos en muestreo', 'Polvo y harina de perforación', 'Daño en sacos perimetrales', 'Adultos en trampas de feromonas']),
              distribution: pick(['Foco localizado', 'Disperso en la instalación', 'Zona perimetral']),
            }],
          },
          lines: {
            create: [
              { concept: isWood ? `Fumigación de madera — ${Math.round(tons * 1.2)} m3` : `Fumigación de grano almacenado — ${tons} t`, kind: 'BASE', quantity: isWood ? Math.round(tons * 1.2) : tons, unit: isWood ? 'm3' : 'tonelada', unitPrice: price, amount: base, order: 0 },
              ...(evalFee > 0 ? [{ concept: 'Evaluación técnica / inspección previa', kind: 'EVALUACION', quantity: 1, unit: 'servicio', unitPrice: evalFee, amount: evalFee, order: 1 }] : []),
              ...(transport > 0 ? [{ concept: `Desplazamiento — ${dist} km (ida y vuelta)`, kind: 'TRANSPORTE', quantity: dist * 2, unit: 'km', unitPrice: 12, amount: transport, order: 2 }] : []),
            ],
          },
        },
      });

      // Evaluación técnica para cotizaciones avanzadas
      if (['VALIDADA', 'ENVIADA', 'ACEPTADA', 'EN_SEGUIMIENTO'].includes(status)) {
        const complete = rnd() < 0.8;
        await db.technicalAssessment.create({
          data: {
            quoteId: q.id,
            status: complete ? 'COMPLETA' : 'PENDIENTE_INSPECCION',
            checklist: JSON.stringify({ grainInfo: true, quantity: true, facilityInfo: true, volume: true, infestationType: true, hermeticity: true, ambientConditions: true, accessibility: true, safetyConditions: true, personnelInfo: true, productDocumentation: complete, emergencyPlan: complete }),
            missing: JSON.stringify(complete ? [] : ['Documentación del producto', 'Plan de emergencia']),
            ambientNotes: pick(['Temperatura ambiente 22-30 °C; humedad relativa moderada', 'Época de lluvias; revisar condensación en techos', 'Ventilación natural disponible']),
            riskNotes: complete ? 'Acceso controlado, área delimitada y señalización previstas. Personal competente asignado.' : 'Pendiente evaluación de riesgos in situ.',
            validatedById: complete ? supervisor.id : null,
            validatedAt: complete ? createdAt : null,
          },
        });
        if (status === 'VALIDADA') {
          await db.quoteValidation.create({ data: { quoteId: q.id, approved: true, userId: supervisor.id, notes: 'Documentación técnica completa. Aprobado para programación.' } });
        }
      }
      // Seguimiento comercial
      if (['EN_SEGUIMIENTO', 'RECHAZADA', 'ENVIADA'].includes(status)) {
        await db.followUp.create({
          data: {
            quoteId: q.id,
            nextCall: new Date(createdAt.getTime() + ri(3, 14) * 86400000).toISOString().slice(0, 10),
            responsible: pick(['Carlos Ortega', 'Mariana Ruiz']),
            notes: pick(['Cliente solicita comparativo con programa anual.', 'Espera resultados de muestreo interno.', 'Requiere autorización de compras.', 'Interesado en programa preventivo para próxima cosecha.']),
            rejectionReason: status === 'RECHAZADA' ? pick(['Precio fuera de presupuesto', 'Decidió servicio interno', 'Posposición de la operación']) : null,
            closeProbability: status === 'RECHAZADA' ? ri(5, 20) : ri(40, 85),
            potentialAmount: total,
            negotiationState: pick(['En negociación', 'Esperando respuesta', 'Comparando proveedores']),
          },
        });
      }
    }
  }

  // ---------- CENTRO NORMATIVO ----------
  console.log('Centro normativo...');
  const regData = [
    { code: 'NOM-001-SAGARPA/SCFI-2016', name: 'Prácticas comerciales y especificaciones sobre almacenamiento, guarda, conservación, manejo y control de mercancías bajo custodia de almacenes generales de depósito', institution: 'SAGARPA / SE (DOF)', publishedAt: '2016', status: 'VIGENTE_VERIFICADA', scope: 'Almacenes generales de depósito y personas con contratos de habilitación comprendidas en su campo de aplicación. Verificar aplicabilidad al sitio.', obligations: 'Programa de control de higiene; limpieza y desinfección; sistemas de control de plagas; capacitación; registro de actividades; uso de sustancias autorizadas.', relevantSections: 'Anexo técnico de granos y oleaginosas; disposiciones sobre control de plagas y bitácoras.', sourceUrl: 'https://sidof.segob.gob.mx/notas/docFuente/5504789', category: 'GRANO', order: 1 },
    { code: 'NOM-247-SSA1-2008', name: 'Productos y servicios. Cereales y sus productos — Especificaciones y métodos de prueba', institution: 'Secretaría de Salud (DOF)', publishedAt: '2008', status: 'VIGENTE_VERIFICADA', scope: 'Cereales y sus productos; revisar disposiciones aplicables a plaguicidas en granos y semillas almacenados, medios de transporte y áreas de almacenamiento.', obligations: 'Límites de uso y residuos de plaguicidas; especificaciones sanitarias de cereales almacenados.', relevantSections: 'Disposiciones sobre plaguicidas y residuos en granos almacenados.', sourceUrl: 'https://sidof.segob.gob.mx/notas/docFuente/5100356', category: 'GRANO', order: 2 },
    { code: 'NOM-018-STPS-2015', name: 'Sistema armonizado para la identificación y comunicación de peligros y riesgos por sustancias químicas peligrosas en los centros de trabajo', institution: 'STPS (DOF)', publishedAt: '2015', status: 'VIGENTE_VERIFICADA', scope: 'Centros de trabajo que manejen sustancias químicas peligrosas, incluidos fumigantes.', obligations: 'Identificación y comunicación de peligros; etiquetado; hojas de datos de seguridad; capacitación del personal expuesto.', relevantSections: 'Comunicación de peligros de fumigantes y recomendaciones de seguridad.', sourceUrl: 'https://www.gob.mx/stps', category: 'GENERAL', order: 3 },
    { code: 'NOM-005-STPS-1998', name: 'Condiciones de seguridad e higiene en los centros de trabajo para el manejo, transporte y almacenamiento de sustancias químicas peligrosas', institution: 'STPS (DOF)', publishedAt: '1998', status: 'VIGENTE_VERIFICADA', scope: 'Manejo, transporte y almacenamiento de sustancias químicas peligrosas.', obligations: 'Condiciones de almacenamiento; compatibilidades; plan de emergencias; equipo de protección; capacitación.', relevantSections: 'Almacenamiento de fumigantes; plan de emergencia.', sourceUrl: 'https://www.gob.mx/stps', category: 'GENERAL', order: 4 },
    { code: 'NOM-033-STPS-2015', name: 'Condiciones de seguridad para realizar trabajos en espacios confinados', institution: 'STPS (DOF)', publishedAt: '2015', status: 'VIGENTE_VERIFICADA', scope: 'Trabajos en espacios confinados cuando el escenario se encuentre en su ámbito de aplicación (silos, bodegas graneleras).', obligations: 'Permiso de trabajo; evaluación de la atmósfera; vigilancia; equipo de rescate; capacitación.', relevantSections: 'Aplicación a trabajos dentro de silos y espacios cerrados durante fumigación.', sourceUrl: 'https://www.gob.mx/stps', category: 'GENERAL', order: 5 },
    { code: 'NIMF 15 (2013)', name: 'Regulación del material de embalaje de madera utilizado en el comercio internacional', institution: 'IPPC — FAO', publishedAt: '2002 (rev. 2013)', status: 'VIGENTE_VERIFICADA', scope: 'Embalaje de madera en comercio internacional (tarimas, cajas, embalajes). Referencia técnica para fumigación de madera y embalajes.', obligations: 'Tratamientos aprobados (HT o fumigación conforme a la norma); marcado IPPC cuando aplique.', relevantSections: 'Tratamientos aprobados y certificación para exportación.', sourceUrl: 'https://www.ippc.int/en/publications/640/', category: 'MADERA', order: 6 },
    { code: 'Registro de plaguicidas COFEPRIS', name: 'Autorizaciones, registros y usos aprobados de plaguicidas y fertilizantes', institution: 'COFEPRIS', publishedAt: null, lastReview: null, status: 'PENDIENTE_REVISION', scope: 'Verificar el registro sanitario vigente, usos autorizados y restricciones de cada producto fumigante antes de operar.', obligations: 'Solo usar productos con registro vigente y conforme a etiqueta.', relevantSections: 'Plaguicidas, nutrientes vegetales y organismos genéticamente modificados.', sourceUrl: 'https://www.gob.mx/cofepris/acciones-y-programas/plaguicidas-nutrientes-vegetales-y-organismos-geneticamente-modificados', category: 'GENERAL', order: 7 },
    { code: 'Guía de Buenas Prácticas en Centros de Almacenamiento de Granos', name: 'Guía de buenas prácticas en centros de almacenamiento de granos y semillas', institution: 'Agricultura (2024)', publishedAt: '2024', status: 'VIGENTE_VERIFICADA', scope: 'Documento técnico de referencia para centros de almacenamiento.', obligations: 'Referencia técnica: almacenamiento, muestreo, calidad, conservación, aireación, MIP, control químico, fumigantes, seguridad, higiene, residuos y bitácoras.', relevantSections: 'Manejo integrado de plagas; fumigación; seguridad; bitácoras.', sourceUrl: 'https://www.gob.mx/agricultura', category: 'GRANO', order: 8 },
    { code: 'SENASICA — Sanidad vegetal', name: 'Dirección General de Sanidad Vegetal', institution: 'SENASICA', publishedAt: null, lastReview: null, status: 'PENDIENTE_REVISION', scope: 'Campañas y disposiciones fitosanitarias aplicables a granos y semillas almacenadas.', obligations: 'Verificar campañas y avisos aplicables al producto y la región.', relevantSections: 'Sanidad vegetal y movimiento de mercancías.', sourceUrl: 'https://www.gob.mx/senasica', category: 'GENERAL', order: 9 },
    { code: 'DOF — Diario Oficial de la Federación', name: 'Publicación oficial de normas y disposiciones', institution: 'SEGOB / DOF', publishedAt: null, lastReview: null, status: 'PENDIENTE_REVISION', scope: 'Fuente oficial para verificar vigencias, modificaciones y sustituciones de toda la normativa listada.', obligations: 'Verificar periódicamente la vigencia de cada disposición.', relevantSections: 'Verificación documental.', sourceUrl: 'https://www.dof.gob.mx/', category: 'GENERAL', order: 10 },
  ];
  for (const r of regData) await db.regulatoryDoc.create({ data: r });

  // ---------- VERIFICACIÓN ----------
  const counts = {
    users: await db.user.count(), clients: await db.client.count(), products: await db.product.count(),
    pests: await db.pest.count(), fumigants: await db.fumigantProduct.count(), tariffs: await db.tariff.count(),
    quotes: await db.quote.count(), assessments: await db.technicalAssessment.count(), followUps: await db.followUp.count(),
    regulatory: await db.regulatoryDoc.count(),
  };
  console.log('SEED COMPLETO:', JSON.stringify(counts));
}

main().catch(e => { console.error('SEED ERROR:', e); process.exit(1); }).finally(() => db.$disconnect());
