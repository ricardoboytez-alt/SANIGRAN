import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const q = await db.quote.findUnique({ where: { folio: 'SG-2026-0042' }, include: { lines: true } });
  console.log(JSON.stringify({
    scenarioApplied: q?.scenarioApplied,
    hasSnapshot: !!q?.scenarios,
    snapshotApplied: q?.scenarios ? JSON.parse(q.scenarios).applied : null,
    totals: { subtotal: q?.subtotal, total: q?.total },
    lines: q?.lines.map((l) => `${l.concept.slice(0, 45)} = ${l.amount}`),
  }, null, 1));
  process.exit(0);
}
main();
