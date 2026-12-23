import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../app/generated/prisma/client';
const a = new PrismaBetterSqlite3({ url: 'file:/home/z/my-project/db/custom.db' });
const db = new PrismaClient({ adapter: a });
async function main() {
  const prs = await db.preRequest.findMany({
    select: { code: true, hasPhoto: true, status: true, photo: true, location: true, contactName: true, quoteId: true },
    orderBy: { code: 'asc' },
  });
  console.log(JSON.stringify(prs.map((p) => ({
    code: p.code, hasPhoto: p.hasPhoto, photoKB: p.photo ? Math.round(p.photo.length / 1024) : 0,
    status: p.status, location: p.location?.slice(0, 40), contact: p.contactName, convertedTo: p.quoteId ? 'quote' : null,
  }))), null, 1);
  process.exit(0);
}
main();
