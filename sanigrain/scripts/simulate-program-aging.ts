// Simula el envejecimiento del programa piloto: la venta se aceptó hace 65 días,
// de modo que el ciclo 1 cae en la ventana de alerta (14 días) y el resto del
// pipeline de renovación se distribuye en los meses siguientes (demo idea #5).
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';

const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });

const DAY = 86400000;

async function main() {
  const code = process.argv[2] || 'PA-2026-0001';
  const daysAgo = Number(process.argv[3] || 65);
  const p = await db.annualProgram.findUnique({ where: { code }, include: { cyclesList: true } });
  if (!p) throw new Error(`Programa ${code} no encontrado`);

  const start = new Date(Date.now() - daysAgo * DAY);
  await db.annualProgram.update({
    where: { id: p.id },
    data: { startDate: start, endDate: new Date(start.getTime() + 365 * DAY) },
  });
  for (const c of p.cyclesList) {
    const due = new Date(start.getTime() + c.seq * p.cycleDays * DAY);
    // Los ciclos ya aplicados conservan su fecha de registro; solo se mueve la objetivo si no está aplicado
    await db.programCycle.update({ where: { id: c.id }, data: { dueDate: c.status === 'APLICADO' ? c.dueDate : due } });
  }
  const fresh = await db.annualProgram.findUnique({ where: { id: p.id }, include: { cyclesList: true } });
  console.log(JSON.stringify(fresh!.cyclesList.map((c) => ({ seq: c.seq, due: c.dueDate, status: c.status }))));
  process.exit(0);
}

main();
