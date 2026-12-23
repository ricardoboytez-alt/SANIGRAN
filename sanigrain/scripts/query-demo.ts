import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const users = await db.user.findMany({ select: { email: true, role: true, name: true } });
  console.log(JSON.stringify(users));
  const clients = await db.client.findMany({ take: 3, select: { name: true } });
  console.log(JSON.stringify(clients));
  const prods = await db.product.findMany({ where: { category: 'GRANO' }, take: 3, select: { name: true, densityKgM3: true } });
  console.log(JSON.stringify(prods));
  process.exit(0);
}
main();
