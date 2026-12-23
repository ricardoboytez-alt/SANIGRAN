import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

async function main() {
  const rows = await db.quote.findMany({
    select: { id: true, folio: true, status: true, observations: true },
    orderBy: { folio: 'asc' },
  });
  for (const r of rows) {
    console.log(`${r.folio} | ${r.status} | ${r.id} | obs="${(r.observations || '').slice(0, 50)}"`);
  }
  process.exit(0);
}

main();
