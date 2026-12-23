import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const q = await db.quote.findUnique({ where: { folio: 'SG-2026-0042' }, select: { id: true } });
  console.log(q?.id); process.exit(0);
}
main();
