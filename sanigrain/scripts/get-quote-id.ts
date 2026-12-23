import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const folio = process.argv[2] || 'SG-2026-0042';
  const q = await db.quote.findUnique({ where: { folio }, select: { id: true, status: true } });
  console.log(JSON.stringify(q));
  process.exit(0);
}
main();
