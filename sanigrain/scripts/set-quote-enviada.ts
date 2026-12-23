// Mueve una cotización demo a ENVIADA para poder aceptarla por UI (verificación idea #5)
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

async function main() {
  const id = process.argv[2] || 'cmxqh4h2z0000kaq9mzr84t3n';
  await db.quote.update({ where: { id }, data: { status: 'ENVIADA' } });
  console.log('ok ENVIADA', id);
  process.exit(0);
}

main();
