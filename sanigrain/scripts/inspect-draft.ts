// Inspección del borrador autogenerado de un ciclo (verificación idea #5)
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

async function main() {
  const folio = process.argv[2] || 'SG-2026-0044';
  const q = await db.quote.findUnique({
    where: { folio },
    include: { lines: true, cycleDraft: { include: { program: { select: { code: true } } } } },
  });
  if (!q) throw new Error(`No existe ${folio}`);
  console.log(JSON.stringify({
    id: q.id, status: q.status, total: q.total,
    ciclo: q.cycleDraft ? { seq: q.cycleDraft.seq, programa: q.cycleDraft.program.code, status: q.cycleDraft.status } : null,
    obs: q.observations?.slice(-260),
    lines: q.lines.map((l) => ({ c: l.concept.slice(0, 46), amt: l.amount })),
  }, null, 1));
  process.exit(0);
}

main();
