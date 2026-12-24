// Respaldo automático de base de datos — continuidad operativa (fase respaldos).
// La BD en la nube vive en $DATA_DIR (temporal por instancia). El programador
// interno crea una copia consistente diaria con rotación de N copias; el
// disparador externo (POST /api/cron/backup) y el ADMIN (/api/backup?modo=guardar)
// reutilizan este mismo núcleo.
// Uso exclusivo server-side: instrumentation.ts y API routes (nunca desde el cliente).
import { mkdir, readdir, rename, stat, unlink } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Retención: cuántas copias rotativas se conservan en el servidor
export const BACKUP_RETENTION = 7;
// Primer respaldo tras el arranque (ms) y frecuencia (24 h)
const FIRST_RUN_DELAY_MS = 90_000;
const INTERVAL_MS = 24 * 3600_000;

export interface SnapshotResult {
  name: string;
  file: string;
  bytes: number;
  kept: number;
  pruned: string[];
}

export interface SnapshotInfo {
  name: string;
  bytes: number;
  modifiedISO: string;
}

function dbPathFromEnv(): string {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.startsWith('file:') || !url.slice(5)) {
    throw new Error('DATABASE_URL no apunta a un archivo SQLite (file:)');
  }
  return url.slice(5);
}

export function snapshotsDir(dbPath?: string): string {
  return join(dirname(dbPath ?? dbPathFromEnv()), 'respaldos');
}

function stampFor(d: Date): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// Un solo respaldo a la vez (el programador, el ADMIN y el cron comparten proceso)
let inFlight = false;

/**
 * Crea una copia consistente de la BD (API de backup de SQLite, segura durante
 * escritura), con nombre fechado, y aplica la rotación de retención.
 * Devuelve null si ya hay un respaldo en curso.
 */
export async function createSnapshot(opts: { dbPath?: string } = {}): Promise<SnapshotResult | null> {
  if (inFlight) return null;
  inFlight = true;
  try {
    const dbPath = opts.dbPath ?? dbPathFromEnv();
    const dir = join(dirname(dbPath), 'respaldos');
    await mkdir(dir, { recursive: true });

    // Nombre fechado con sufijo -N si dentro del mismo segundo ya existe uno
    const stamp = stampFor(new Date());
    let name = `respaldo-${stamp}.db`;
    let n = 0;
    while (existsSync(join(dir, name)) && n < 100) name = `respaldo-${stamp}-${++n}.db`;

    // @ts-expect-error better-sqlite3 no trae declaraciones de tipos
    const { default: Database } = await import('better-sqlite3');
    const tmp = join(dir, `${name}.tmp`);
    const src = new Database(dbPath, { fileMustExist: true });
    await src.backup(tmp); // copia consistente página a página
    src.close();
    const dest = join(dir, name);
    await rename(tmp, dest);

    // Rotación: conserva las RETENTION más recientes por fecha de modificación
    const pruned: string[] = [];
    const files = (await readdir(dir))
      .filter((f) => /^respaldo-.+\.db$/.test(f) && f !== name)
      .map((f) => ({ f, m: statSync(join(dir, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m);
    for (let i = 0; i < files.length; i++) {
      if (i >= BACKUP_RETENTION - 1) {
        try { await unlink(join(dir, files[i].f)); pruned.push(files[i].f); } catch { /* best-effort */ }
      }
    }

    const bytes = (await stat(dest)).size;
    return { name, file: dest, bytes, kept: Math.min(files.length + 1, BACKUP_RETENTION), pruned };
  } finally {
    inFlight = false;
  }
}

/** Lista las copias existentes (más reciente primero). [] si aún no hay respaldos. */
export async function listSnapshots(opts: { dbPath?: string } = {}): Promise<SnapshotInfo[]> {
  try {
    const dir = snapshotsDir(opts.dbPath);
    const names = (await readdir(dir)).filter((f) => /^respaldo-.+\.db$/.test(f));
    const out: SnapshotInfo[] = [];
    for (const name of names) {
      const s = await stat(join(dir, name));
      out.push({ name, bytes: s.size, modifiedISO: s.mtime.toISOString() });
    }
    return out.sort((a, b) => b.modifiedISO.localeCompare(a.modifiedISO));
  } catch {
    return [];
  }
}

// Programador interno: un intervalo por proceso, con unref para no retener el server
let scheduled = false;

/**
 * Agenda el respaldo automático diario. Se invoca desde instrumentation.ts
 * en producción (runtime nodejs). Idempotente.
 */
export function scheduleAutoBackups(): void {
  if (scheduled) return;
  scheduled = true;
  const run = async () => {
    try {
      const r = await createSnapshot();
      if (r) console.log(`[respaldo] automático: ${r.name} (${(r.bytes / 1024).toFixed(0)} KB), copias conservadas: ${r.kept}${r.pruned.length ? `, purgadas: ${r.pruned.length}` : ''}`);
    } catch (e) {
      console.error('[respaldo] automático falló:', e instanceof Error ? e.message : e);
    }
  };
  setTimeout(run, FIRST_RUN_DELAY_MS).unref?.();
  setInterval(run, INTERVAL_MS).unref?.();
}
