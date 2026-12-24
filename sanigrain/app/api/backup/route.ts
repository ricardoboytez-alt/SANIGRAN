// Respaldo de base de datos (solo ADMIN) — continuidad operativa.
// La BD en la nube vive en $DATA_DIR, que es temporal por instancia: sin respaldo,
// un reciclaje perdería cotizaciones y bitácoras operativas.
//  - GET            → lista de copias en el servidor (rotación) + estado del disparador
//  - POST           → descarga una copia consistente (API de backup de SQLite, segura durante escritura)
//  - POST ?modo=guardar → guarda la copia en el servidor (misma rotación que los automáticos)
// POST (no GET) para la descarga: la cookie SameSite=lax nunca acompaña una navegación cruzada.
import { NextRequest } from 'next/server';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';
import { audit } from '@/lib/security';
import { createSnapshot, listSnapshots, BACKUP_RETENTION } from '@/lib/backup';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function GET(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const snapshots = await listSnapshots();
    return Response.json(
      {
        cronConfigured: Boolean(process.env.CRON_SECRET),
        retention: BACKUP_RETENTION,
        snapshots,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await requireRole('ADMIN');
    const url = process.env.DATABASE_URL ?? '';
    if (!url.startsWith('file:') || !url.slice(5)) {
      throw new HttpError(500, 'Ruta de base de datos no disponible');
    }
    const dbPath = url.slice(5);

    // Modo guardar en servidor: misma instantánea del núcleo con rotación compartida
    if (req.nextUrl.searchParams.get('modo') === 'guardar') {
      const r = await createSnapshot();
      if (!r) throw new HttpError(409, 'Ya existe un respaldo en curso; intenta en unos segundos');
      await audit('BACKUP_AUTO', {
        req,
        description: `Respaldo guardado en el servidor: ${r.name} (${(r.bytes / 1024).toFixed(0)} KB), rotación ${r.kept} copias`,
        detail: `archivo:${r.name}`,
      });
      return Response.json({ ok: true, snapshot: { name: r.name, bytes: r.bytes }, kept: r.kept });
    }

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
