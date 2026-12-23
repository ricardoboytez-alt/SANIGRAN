import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const t = await db.tariff.findMany({ orderBy: [{ mode: 'asc' }] });
  console.log(JSON.stringify(t.map((x) => ({ mode: x.mode, scope: x.scope, label: x.label, price: x.price, min: x.minService })), null, 1));
  process.exit(0);
}
main();
