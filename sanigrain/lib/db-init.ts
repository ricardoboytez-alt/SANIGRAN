// Guard de migración al arranque — instancias que sobreviven a un redeploy
// conservan su base de datos con el esquema anterior. El paquete nuevo trae
// esquema actualizado (db/custom.db del stage) pero la BD viva no se toca:
// este guard crea lo que falte con CREATE TABLE IF NOT EXISTS (idempotente).
// Se ejecuta una vez por proceso desde instrumentation.ts, antes que los barridos.
let done = false;

export async function ensureSchema(): Promise<void> {
  if (done) return;
  done = true;
  try {
    const url = process.env.DATABASE_URL ?? '';
    if (!url.startsWith('file:') || !url.slice(5)) return;
    const dbPath = url.slice(5);
    // @ts-expect-error better-sqlite3 no trae declaraciones de tipos
    const { default: Database } = await import('better-sqlite3');
    const db = new Database(dbPath);
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS "Notification" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "userId" TEXT NOT NULL,
            "type" TEXT NOT NULL,
            "severity" TEXT NOT NULL DEFAULT 'INFO',
            "title" TEXT NOT NULL,
            "body" TEXT NOT NULL,
            "programId" TEXT NOT NULL,
            "cycleId" TEXT NOT NULL,
            "dedupKey" TEXT NOT NULL,
            "readAt" DATETIME,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "Notification_dedupKey_key" ON "Notification"("dedupKey");
        CREATE INDEX IF NOT EXISTS "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");
        CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification"("createdAt");
      `);
    } finally {
      db.close();
    }
  } catch (e) {
    console.error('[esquema] guard falló:', e instanceof Error ? e.message : e);
  }
}
