import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const existing = await db.tariff.findFirst({ where: { mode: 'SELLADO' } });
  if (existing) { console.log('SELLADO ya existe:', existing.price); process.exit(0); }
  const t = await db.tariff.create({
    data: { mode: 'SELLADO', scope: null, label: 'Sellado hermético de recinto (por estructura)', price: 5200, minService: 0 },
  });
  console.log('SELLADO creado:', t.id, t.price);
  process.exit(0);
}
main();
