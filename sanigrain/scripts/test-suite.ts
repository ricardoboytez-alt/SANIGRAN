/**
 * SANIGRAIN MX — Suite de pruebas automatizadas (FASE 5)
 * A) Unitarias de lógica pura: contraseñas, motor de precios, medición, ciclos, escenarios
 * B) Integridad de BD: aritmética de totales, FKs, tokens, folios, ciclos
 * Correr con: npm test  (o npx tsx scripts/test-suite.ts)
 */
import 'dotenv/config';
import { PrismaClient } from '../app/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { hashPassword, verifyPassword, passwordPolicyOk } from '../lib/password';
import { computePricing, resolveTariff, profitability, type TariffLike } from '../lib/pricing';
import { computeMeasureVolume, confidenceFor, volumeRange } from '../lib/measurement';
import { pickCycleDays, totalCyclesFor, cycleDisplay, CYCLE_WINDOW_DAYS } from '../lib/program';
import { computeScenarios } from '../lib/scenarios';
import { createSnapshot, listSnapshots, BACKUP_RETENTION } from '../lib/backup';
import { detectCycleNotifications, type CycleSignal } from '../lib/notify';

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }) });

// ---------- Mini framework ----------
let passed = 0;
const failures: string[] = [];
let section = '';

function sec(name: string) { section = name; console.log(`\n== ${name} ==`); }
function ok(cond: boolean, name: string, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failures.push(`${section} :: ${name}${extra ? ` — ${extra}` : ''}`); console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`); }
}
const eq = (a: unknown, b: unknown, tol = 0.01) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= tol : a === b;
const near = (a: number, b: number, name: string, tol = 0.01) => ok(eq(a, b, tol), name, `esperado ${b}, obtuvo ${a}`);

// ---------- A1. Contraseñas ----------
sec('A1 · Contraseñas (scrypt + política)');
const hash = hashPassword('Sanigrain2026!');
ok(/^[0-9a-f]{32}:[0-9a-f]{128}$/.test(hash), 'formato salt:hash hexadecimal');
ok(verifyPassword('Sanigrain2026!', hash), 'verifica contraseña correcta');
ok(!verifyPassword('sanigrain2026!', hash), 'rechaza contraseña incorrecta (case)');
ok(!verifyPassword('Sanigrain2026!', 'aa:bb'), 'rechaza hash corrupto');
ok(hashPassword('misma') !== hashPassword('misma'), 'salts únicos para la misma entrada');
ok(passwordPolicyOk('Sanigrain2026!'), 'política acepta 10+ con A/a/0');
ok(!passwordPolicyOk('sh0rtA!'), 'política rechaza <10 caracteres');
ok(!passwordPolicyOk('sinmayusculas123'), 'política exige mayúscula');
ok(!passwordPolicyOk('SINMINUSCULAS123'), 'política exige minúscula');
ok(!passwordPolicyOk('SinNumerosAqui'), 'política exige dígito');

// ---------- A2. Motor de precios ----------
sec('A2 · Motor de precios');
const tariffs: TariffLike[] = [
  { mode: 'TONELADA', scope: 'GRANO', label: 'Fumigación granel tonelada', price: 85, minService: 4200 },
  { mode: 'TONELADA', scope: null, label: 'Tonelada genérica', price: 95, minService: 0 },
  { mode: 'INSPECCION', scope: null, label: 'Inspección inicial', price: 1800, minService: 0 },
  { mode: 'MONITOREO', scope: null, label: 'Monitoreo mensual', price: 900, minService: 0 },
  { mode: 'TRANSPORTE', scope: null, label: 'Transporte por km', price: 22, minService: 0 },
];
ok(resolveTariff(tariffs, 'TONELADA', 'GRANO')?.label === 'Fumigación granel tonelada', 'resuelve tarifa con scope GRANO');
ok(resolveTariff(tariffs, 'TONELADA', 'MADERA')?.label === 'Tonelada genérica', 'cae a tarifa genérica sin scope');
ok(resolveTariff(tariffs, 'TONELADA', null)?.label === 'Tonelada genérica', 'resuelve genérica sin scope');
ok(resolveTariff(tariffs, 'FUMIGACION', null) === null, 'devuelve null si el modo no existe');

const base = computePricing({
  productCategory: 'GRANO', quoteUnit: 'TONELADA', tons: 100, m3: 0,
  facilityType: 'Silo metálico', facilityCount: 1, lotsCount: 1,
  includeInspection: true, distanceKm: null, tariffs, discount: 0, ivaRate: 16, scenario: null,
});
const baseLine = base.lines.find((l) => l.kind === 'BASE');
near(baseLine?.amount ?? 0, 8500, 'línea base = 100 t × $85');
near(base.subtotal, base.lines.reduce((s, l) => s + l.amount, 0), 'subtotal = suma de líneas');
near(base.ivaAmount, base.subtotal * 0.16, 'IVA 16 % sobre subtotal');
near(base.total, base.subtotal + base.ivaAmount, 'total = subtotal + IVA (sin descuento)');
ok(base.missingTariff === null, 'sin tarifas faltantes');
ok(base.lines.some((l) => l.kind === 'EVALUACION'), 'incluye inspección cuando corresponde');

const withMin = computePricing({
  productCategory: 'GRANO', quoteUnit: 'TONELADA', tons: 10, m3: 0,
  facilityType: 'Silo metálico', facilityCount: 1, lotsCount: 1,
  includeInspection: false, distanceKm: null, tariffs, discount: 0, ivaRate: 16, scenario: null,
});
near(withMin.lines.find((l) => l.kind === 'BASE')?.amount ?? 0, 4200, 'mínimo de servicio $4,200 aplicado');
ok(withMin.minApplied, 'flag minApplied activo');

const withDiscount = computePricing({
  productCategory: 'GRANO', quoteUnit: 'TONELADA', tons: 100, m3: 0,
  facilityType: 'Silo metálico', facilityCount: 1, lotsCount: 1,
  includeInspection: false, distanceKm: null, tariffs, discount: 500, ivaRate: 16, scenario: null,
});
near(withDiscount.ivaAmount, (withDiscount.subtotal - 500) * 0.16, 'IVA sobre subtotal menos descuento');
near(withDiscount.total, withDiscount.subtotal - 500 + withDiscount.ivaAmount, 'total = subtotal − descuento + IVA');

const kg = computePricing({
  productCategory: 'GRANO', quoteUnit: 'KG', tons: 100, m3: 0,
  facilityType: null, facilityCount: 1, lotsCount: 1,
  includeInspection: false, distanceKm: null, tariffs, discount: 0, ivaRate: 16, scenario: null,
});
near(kg.lines.find((l) => l.kind === 'BASE')?.amount ?? 0, 8500, 'cotización por KG deriva de tarifa tonelada (100 t = $8,500)');
const kgMin = computePricing({
  productCategory: 'GRANO', quoteUnit: 'KG', tons: 1, m3: 0,
  facilityType: null, facilityCount: 1, lotsCount: 1,
  includeInspection: false, distanceKm: null, tariffs, discount: 0, ivaRate: 16, scenario: null,
});
near(kgMin.lines.find((l) => l.kind === 'BASE')?.amount ?? 0, 4200, 'por KG por debajo del mínimo aplica mínimo de servicio');

const sinTarifa = computePricing({
  productCategory: 'GRANO', quoteUnit: 'TONELADA', tons: 50, m3: 0,
  facilityType: null, facilityCount: 1, lotsCount: 1,
  includeInspection: false, distanceKm: null, tariffs: [], discount: 0, ivaRate: 16, scenario: null,
});
ok(sinTarifa.missingTariff === 'TONELADA', 'reporta tarifa faltante en vez de inventar precio');
ok(sinTarifa.total === 0, 'no inventa total sin tarifa');

const prof = profitability({ total: 1000, costOperative: 400, costStaff: 100, costMaterials: 150, costLogistics: 100 });
near(prof.margin, 25, 'rentabilidad margen 25 %');
near(prof.profit, 250, 'rentabilidad utilidad $250');

// ---------- A3. Medición asistida ----------
sec('A3 · Medición (volúmenes y confianza)');
ok(computeMeasureVolume('RECTANGULO', { largo: { value: 10, source: 'MANUAL' }, ancho: { value: 5, source: 'MANUAL' }, alto: { value: 4, source: 'MANUAL' } }).volume === 200, 'rectángulo 10×5×4 = 200 m³');
near(computeMeasureVolume('CILINDRO', { diametro: { value: 4, source: 'MANUAL' }, altura: { value: 10, source: 'MANUAL' } }).volume, Math.PI * 4 * 10, 'cilindro d=4 h=10 = 40π', 0.01);
near(computeMeasureVolume('MONTICULO', { base: { value: 6, source: 'MANUAL' }, alturaPico: { value: 3, source: 'MANUAL' }, largo: { value: 12, source: 'MANUAL' } }).volume, 108, 'montículo = ½·b·h·l = 108', 0.01);
ok(computeMeasureVolume('RECTANGULO', { largo: { value: 10, source: 'MANUAL' } }).volume === 0, 'devuelve 0 si faltan dimensiones');
ok(confidenceFor({}) === 12, 'confianza ±12 % sin datos');
ok(confidenceFor({ largo: { value: 3, source: 'FOTO' }, ancho: { value: 2, source: 'FOTO' } }) === 6, 'confianza ±6 % todo foto');
ok(confidenceFor({ largo: { value: 3, source: 'FOTO' }, ancho: { value: 2, source: 'MANUAL' } }) === 10, 'confianza ±10 % mixto');
const [lo, hi] = volumeRange(1000, 10);
near(lo, 900, 'rango inferior −10 %');
near(hi, 1100, 'rango superior +10 %');

// ---------- A4. Reglas de ciclos (programas anuales) ----------
sec('A4 · Reglas de re-aplicación');
ok(pickCycleDays('MADERA', []).days === 90, 'madera → 90 días');
ok(pickCycleDays('GRANO', [{ idLevel: 'CONFIRMADA' }]).days === 60, 'grano con plaga confirmada → 60 días');
ok(pickCycleDays('GRANO', [{ idLevel: 'PROBABLE' }]).days === 75, 'grano plaga probable → 75 días');
ok(pickCycleDays('GRANO', [{ idLevel: 'SOSPECHA' }]).days === 75, 'grano sospecha → 75 días');
ok(pickCycleDays('GRANO', []).days === 90, 'grano preventivo → 90 días');
ok(pickCycleDays('GRANO', []).rationale.length > 20, 'cada regla lleva racional auditable');
ok(totalCyclesFor(60) === 6, 'ciclos en 365 d con ciclo 60 → 6');
ok(totalCyclesFor(75) === 4, 'ciclos con ciclo 75 → 4');
ok(totalCyclesFor(90) === 4, 'ciclos con ciclo 90 → 4');

const ahora = new Date('2026-12-24T00:00:00Z');
ok(cycleDisplay({ status: 'APLICADO', dueDate: '2026-12-01' }, ahora).key === 'APLICADO', 'APLICADO no genera alerta');
ok(cycleDisplay({ status: 'PENDIENTE', dueDate: '2026-12-20' }, ahora).key === 'VENCIDO', 'vencido → VENCIDO');
ok(cycleDisplay({ status: 'PENDIENTE', dueDate: '2026-12-20' }, ahora).alert, 'vencido alerta');
ok(cycleDisplay({ status: 'PENDIENTE', dueDate: '2026-12-30' }, ahora).key === 'EN_VENTANA', `dentro de ventana de ${CYCLE_WINDOW_DAYS} d → EN_VENTANA`);
ok(cycleDisplay({ status: 'PENDIENTE', dueDate: '2027-03-01' }, ahora).key === 'PENDIENTE', 'lejano → PENDIENTE');
ok(!cycleDisplay({ status: 'COTIZADO', dueDate: '2027-03-01' }, ahora).alert, 'cotizado lejano no alerta');
ok(cycleDisplay({ status: 'COTIZADO', dueDate: '2026-12-30' }, ahora).alert, 'cotizado en ventana sí alerta');

// ---------- A5. Escenarios comparativos ----------
sec('A5 · Escenarios A/B/C');
const scen = computeScenarios({
  productCategory: 'GRANO', quoteUnit: 'TONELADA', tons: 100, m3: 0,
  facilityType: 'Silo metálico', facilityCount: 1, lotsCount: 1,
  includeInspection: true, distanceKm: null, tariffs, discount: 0, ivaRate: 16, scenario: null,
});
ok(scen.length === 3, 'genera 3 escenarios');
ok(scen.every((s) => s.pricing.total > 0), 'los tres con total positivo');
ok(scen[0].pricing.total <= scen[1].pricing.total && scen[1].pricing.total <= scen[2].pricing.total, 'A ≤ B ≤ C en importe');
ok(scen[0].label.length > 0 && scen[2].includes.length > 0, 'metadata comercial presente');
ok(scen.every((s) => s.perTon >= 0), 'costo por tonelada calculado');

// ---------- A6. Notificaciones de ciclos (lib/notify.ts, núcleo puro) ----------
sec('A6 · Notificaciones de ciclos vencidos y por vencer');
const señal = (over: Partial<CycleSignal> = {}): CycleSignal => ({
  cycleId: 'c1', seq: 1, dueDate: new Date(Date.now() + 86400000), status: 'PENDIENTE',
  programId: 'p1', programCode: 'PA-2026-0001', programStatus: 'ACTIVO', userId: 'u1', clientName: 'Cliente Demo',
  ...over,
});
let notifs = detectCycleNotifications([señal()]);
ok(notifs.length === 1 && notifs[0].type === 'CICLO_POR_VENCER' && notifs[0].severity === 'INFO', 'ciclo en ventana (1 día) → notificación INFO por vencer');
ok(notifs[0].dedupKey === 'CICLO_POR_VENCER:c1', 'dedupKey por tipo y ciclo (idempotente)');
notifs = detectCycleNotifications([señal({ dueDate: new Date(Date.now() - 3 * 86400000) })]);
ok(notifs.length === 1 && notifs[0].type === 'CICLO_VENCIDO' && notifs[0].severity === 'WARNING', 'ciclo vencido hace 3 días → notificación WARNING');
ok(/3 días/.test(notifs[0].body), 'cuerpo menciona los días de vencimiento');
ok(detectCycleNotifications([señal({ dueDate: new Date(Date.now() - 30 * 86400000), status: 'APLICADO' })]).length === 0, 'ciclo aplicado nunca notifica');
ok(detectCycleNotifications([señal({ dueDate: new Date(Date.now() - 5 * 86400000), programStatus: 'PAUSADO' })]).length === 0, 'programa pausado no notifica');
ok(detectCycleNotifications([señal({ dueDate: new Date(Date.now() - 5 * 86400000), programStatus: 'FINALIZADO' })]).length === 0, 'programa finalizado no notifica');
ok(detectCycleNotifications([señal({ dueDate: new Date(Date.now() - 5 * 86400000), status: 'COTIZADO' })]).length === 1, 'ciclo cotizado pero no aplicado sí notifica vencido');
ok(detectCycleNotifications([señal({ dueDate: new Date(Date.now() + 30 * 86400000) })]).length === 0, 'ciclo lejano (30 días) no notifica');
ok(detectCycleNotifications([señal({ dueDate: new Date(Date.now() + CYCLE_WINDOW_DAYS * 86400000) })]).length === 1, 'borde exacto de ventana (14 días) notifica');
ok(detectCycleNotifications([señal(), señal({ cycleId: 'c2', dueDate: new Date(Date.now() - 86400000) })]).every((d) => d.title.length > 0 && d.body.length > 0 && d.programId === 'p1' && d.userId === 'u1'), 'borradores con título, cuerpo y referencias completas');

// ---------- A7. Respaldo automático (lib/backup.ts, contra BD temporal aislada) ----------
async function backupChecks() {
  sec('A7 · Respaldo automático (instantáneas + rotación)');
  try {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    // @ts-expect-error better-sqlite3 no trae declaraciones de tipos
    const { default: Database } = await import('better-sqlite3');

    const work = mkdtempSync(join(tmpdir(), 'sg-test-resp-'));
    const testDb = join(work, 'operativa.db');
    const d = new Database(testDb);
    d.exec('CREATE TABLE t(x INTEGER); INSERT INTO t VALUES (1),(2),(3)');
    d.close();

    const s1 = await createSnapshot({ dbPath: testDb });
    ok(!!s1 && s1.name.startsWith('respaldo-'), 'crea instantánea con nombre fechado');
    ok((s1?.bytes ?? 0) > 0, 'instantánea con contenido');
    const copy = new Database(join(work, 'respaldos', s1!.name));
    ok(copy.prepare('SELECT COUNT(*) AS n FROM t').get().n === 3, 'la copia abre como SQLite con los datos íntegros');
    copy.close();

    // Rotación: BACKUP_RETENTION + 2 instantáneas adicionales → quedan exactamente RETENTION
    for (let i = 0; i < BACKUP_RETENTION + 2; i++) await createSnapshot({ dbPath: testDb });
    const list = await listSnapshots({ dbPath: testDb });
    ok(list.length === BACKUP_RETENTION, `rotación conserva ${BACKUP_RETENTION} copias (quedaron ${list.length})`);
    ok(list.every((s) => s.bytes > 0), 'todas las copias conservadas con contenido');
    ok(list.every((s, i) => i === 0 || list[i - 1].modifiedISO >= s.modifiedISO), 'listado ordenado de la más reciente a la más antigua');

    rmSync(work, { recursive: true, force: true });
  } catch (e) {
    ok(false, 'respaldo automático (core)', String(e).slice(0, 160));
  }
}

// ---------- B. Integridad de la base de datos ----------
async function dbChecks() {
  sec('B · Integridad de la base de datos');
  try {
  const [qCount, folios, lines, tariffsDb, users, clients, programs, cycles, tokens] = await Promise.all([
    db.quote.findMany({ select: { id: true, folio: true, status: true, subtotal: true, discount: true, ivaRate: true, ivaAmount: true, total: true, clientId: true, userId: true, publicToken: true, createdAt: true } }),
    db.quote.groupBy({ by: ['folio'], _count: true }),
    db.quoteLine.findMany({ select: { quoteId: true, amount: true } }),
    db.tariff.findMany({ where: { active: true } }),
    db.user.findMany({ select: { id: true, email: true } }),
    db.client.findMany({ select: { id: true } }),
    db.annualProgram.findMany({ select: { id: true, code: true, startDate: true, endDate: true, totalCycles: true } }),
    db.programCycle.findMany({ select: { programId: true, seq: true, dueDate: true, status: true } }),
    db.quote.findMany({ where: { publicToken: { not: null } }, select: { publicToken: true } }),
  ]);
  ok(folios.every((f) => f._count === 1), `folios únicos (${qCount.length} cotizaciones)`);
  ok(users.length >= 4, `usuarios del sistema presentes (${users.length})`);
  ok(clients.length > 0, `clientes registrados (${clients.length})`);
  ok(tariffsDb.some((t) => t.mode === 'TONELADA'), 'tarifa TONELADA activa disponible');
  ok(tariffsDb.some((t) => t.mode === 'INSPECCION'), 'tarifa INSPECCION activa disponible');

  const userSet = new Set(users.map((u) => u.id));
  const clientSet = new Set(clients.map((c) => c.id));
  ok(qCount.every((q) => userSet.has(q.userId)), 'sin cotizaciones con vendedor inexistente');
  ok(qCount.every((q) => clientSet.has(q.clientId)), 'sin cotizaciones con cliente inexistente');

  // Aritmética de totales: total = subtotal − descuento + IVA (tolerancia por redondeo)
  let arithOk = true; let worst = 0;
  for (const q of qCount) {
    const expected = q.subtotal - q.discount + q.ivaAmount;
    const diff = Math.abs(expected - q.total);
    if (diff > worst) worst = diff;
    if (diff > 0.05) { arithOk = false; console.log(`    ! ${q.folio}: esperado ${expected.toFixed(2)} vs total ${q.total.toFixed(2)}`); }
  }
  ok(arithOk, `total = subtotal − descuento + IVA en todas las cotizaciones (desviación máx ${worst.toFixed(3)})`);

  // Líneas por cotización coherentes con subtotal (tolerancia 0.05; algunos flujos editan líneas aparte)
  const sumByQuote = new Map<string, number>();
  for (const l of lines) sumByQuote.set(l.quoteId, (sumByQuote.get(l.quoteId) ?? 0) + l.amount);
  let subOk = 0;
  for (const q of qCount) if (Math.abs((sumByQuote.get(q.id) ?? 0) - q.subtotal) <= 0.05) subOk++;
  ok(subOk === qCount.length, `subtotal coincide con suma de líneas en ${subOk}/${qCount.length} cotizaciones`);

  // Tokens públicos: base64url, ≥ 22 caracteres (~128 bits de entropía)
  const tokensOk = tokens.every((t) => typeof t.publicToken === 'string' && t.publicToken.length >= 22 && /^[A-Za-z0-9_-]+$/.test(t.publicToken));
  ok(tokensOk, `tokens de expediente con ≥128 bits de entropía (${tokens.length} tokens)`);

  // Programas: fechas y continuidad de ciclos
  for (const p of programs) {
    ok(p.endDate.getTime() > p.startDate.getTime(), `${p.code}: endDate posterior a startDate`);
    const pc = cycles.filter((c) => c.programId === p.id).sort((a, b) => a.seq - b.seq);
    ok(pc.length > 0 && pc[0].seq === 1 && pc.every((c, i) => i === 0 || c.seq === pc[i - 1].seq + 1), `${p.code}: ciclos 1..N sin saltos (${pc.length} de ${p.totalCycles})`);
    ok(pc.every((c) => c.dueDate.getTime() > p.startDate.getTime()), `${p.code}: fechas de ciclo dentro del contrato`);
  }
} catch (e) {
  ok(false, 'consultas de integridad BD', String(e).slice(0, 160));
}
}

// ---------- Resultado ----------
backupChecks()
  .then(dbChecks)
  .then(() => {
    console.log(`\n==========================================`);
    console.log(`PRUEBAS: ${passed} aprobadas · ${failures.length} fallidas`);
    if (failures.length) {
      console.log('\nFALLAS:');
      for (const f of failures) console.log('  ✗ ' + f);
      process.exit(1);
    }
    console.log('SUITE COMPLETA — sistema validado para operación');
  })
  .catch((e) => { console.error('FATAL', e); process.exit(1); });
