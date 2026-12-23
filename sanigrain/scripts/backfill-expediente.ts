// Backfill expediente digital (idea #4): token público + evento CREATED
// para todas las cotizaciones existentes.
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
import { randomBytes } from 'node:crypto';

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

async function main() {
  const quotes = await db.quote.findMany({ where: { publicToken: null }, select: { id: true, createdAt: true } });
  for (const q of quotes) {
    const token = randomBytes(16).toString('hex');
    await db.quote.update({ where: { id: q.id }, data: { publicToken: token, tokenAt: q.createdAt } });
    await db.expedienteEvent.create({
      data: {
        quoteId: q.id,
        type: 'CREATED',
        title: 'Expediente digital creado',
        detail: 'Se generó el enlace y el código QR de seguimiento para el cliente.',
        by: 'Sistema',
        createdAt: q.createdAt,
      },
    });
  }
  console.log(`Backfill expediente: ${quotes.length} cotización(es) actualizada(s).`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
