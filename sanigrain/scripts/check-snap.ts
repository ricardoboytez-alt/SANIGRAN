import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const q = await db.quote.findUnique({ where: { folio: 'SG-2026-0042' }, select: { scenarios: true } });
  const snap = JSON.parse(q?.scenarios || '{}');
  for (const s of snap.scenarios) {
    const expectedIva = Math.round(s.subtotal * snap.ivaRate) / 100;
    console.log(s.key, '| sub:', s.subtotal, '| iva:', s.iva, '| total:', s.total, '| perTon:', s.perTon, '| margin:', s.margin,
      '| check iva:', Math.abs(expectedIva - s.iva) < 0.01 ? 'OK' : `MAL (${expectedIva})`,
      '| check total:', Math.abs(s.subtotal + s.iva - s.total) < 0.01 ? 'OK' : `MAL (${s.subtotal + s.iva})`);
  }
  process.exit(0);
}
main();
