// Respaldo de base de datos (solo ADMIN) — continuidad operativa.
// La BD en la nube vive en $DATA_DIR, que es temporal por instancia: sin respaldo,
// un reciclaje perdería cotizaciones y bitácoras operativas.
// Descarga una copia consistente (API de backup de SQLite, segura durante escritura).
// POST (no GET) para que la cookie SameSite=lax nunca acompañe una navegación cruzada.
import { NextRequest } from 'next/server';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';
import { audit } from '@/lib/security';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function POST(req: NextRequest) {
  try {
    const s = await requireRole('ADMIN');
    const url = process.env.DATABASE_URL ?? '';
    if (!url.startsWith('file:') || !url.slice(5)) {
      throw new HttpError(500, 'Ruta de base de datos no disponible');
    }
    const dbPath = url.slice(5);

    // @ts-expect-error better-sqlite3 no trae declaraciones de tipos
    const { default: Database } = await import('better-sqlite3');
    const dir = await mkdtemp(join(tmpdir(), 'sg-respaldo-'));
    try {
      const dest = join(dir, 'respaldo.db');
      const src = new Database(dbPath, { fileMustExist: true });
      await src.backup(dest); // copia consistente página a página
      src.close();
      const buf = await readFile(dest);
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2');
      await audit('BACKUP_DOWNLOAD', {
        req,
        description: `Respaldo de base de datos descargado (${(buf.length / 1024).toFixed(0)} KB)`,
        actor: { uid: s.uid, name: s.name, role: s.role },
      });
      return new Response(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'application/x-sqlite3',
          'Content-Disposition': `attachment; filename="sanigrain-respaldo-${stamp}.db"`,
          'Cache-Control': 'no-store',
        },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  } catch (e) {
    return errorResponse(e);
  }
}
