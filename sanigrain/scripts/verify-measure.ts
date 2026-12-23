import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const q = await db.quote.findUnique({ where: { folio: 'SG-2026-0042' }, select: { id: true, folio: true, status: true, m3: true, tons: true, volumeM3: true, measurementMethod: true, measurementConfidence: true, facilityType: true, dimensions: true } });
  if (!q) { console.log('NO QUOTE'); process.exit(1); }
  const dims = JSON.parse(q.dimensions || '{}');
  const m = dims.measure;
  console.log(JSON.stringify({
    folio: q.folio, status: q.status, m3: q.m3, tons: q.tons, volumeM3: q.volumeM3,
    facilityType: q.facilityType, measurementMethod: q.measurementMethod, measurementConfidence: q.measurementConfidence,
    measure: m ? { shape: m.shape, volume: m.volumeM3, confidence: m.confidence, formula: m.formula,
      dims: Object.fromEntries(Object.entries(m.dims).map(([k, v]: [string, any]) => [k, { value: v.value, source: v.source, photoKB: v.photo ? Math.round(v.photo.length / 1024) : 0, refM: v.refM ?? null }])) } : null,
  }, null, 1));
  process.exit(0);
}
main();
