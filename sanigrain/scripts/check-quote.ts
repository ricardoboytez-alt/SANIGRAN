import 'dotenv/config';
import { PrismaClient } from '../app/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }) });

async function main() {
  const q = await db.quote.findUnique({ where: { id: 'cmxp7mz3m0005yfoiewmbh74f' }, select: { id: true, folio: true } });
  console.log('found:', q);
  console.log('count:', await db.quote.count());
  const last = await db.quote.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true, folio: true, createdAt: true } });
  console.log('last:', last);
  await db.$disconnect();
}
main();
