// Limpieza de registros AUTH de prueba y verificación del formato del contexto
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' }),
});

(async () => {
  const del = await db.debugLog.deleteMany({ where: { module: 'AUTH' } });
  console.log('AUTH rows limpiados:', del.count);
  await db.$disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
