// Verifica borrador automático del segundo programa + eventos del expediente (idea #5)
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

async function main() {
  const p = await db.annualProgram.findUnique({
    where: { code: 'PA-2026-0002' },
    include: { cyclesList: { include: { draftQuote: { select: { folio: true, status: true } } } } },
  });
  if (!p) throw new Error('PA-2026-0002 no encontrado');
  console.log(JSON.stringify({
    ciclos: p.cyclesList.map((c) => ({ seq: c.seq, status: c.status, draft: c.draftQuote?.folio ?? null })),
  }));
  const evs = await db.expedienteEvent.findMany({
    where: { quoteId: 'cmxqh4h2z0000kaq9mzr84t3n' },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  console.log(JSON.stringify(evs.map((e) => ({ t: e.type, title: e.title }))));
  process.exit(0);
}

main();
