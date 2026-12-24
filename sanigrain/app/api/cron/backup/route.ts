// Disparador externo de respaldo automático — para programadores externos
// (cron del sistema, GitHub Actions, etc.). SIN sesión: se autentica con el
// encabezado x-cron-secret comparado contra CRON_SECRET (comparación en tiempo
// constante vía SHA-256 para no filtrar información por tiempo de respuesta).
// Devuelve un resumen JSON de la instantánea creada.
import { NextRequest } from 'next/server';
import { createSnapshot } from '@/lib/backup';
import { audit } from '@/lib/security';
import { createHash, timingSafeEqual } from 'node:crypto';

function secretOk(received: string | null): boolean {
  const expected = process.env.CRON_SECRET ?? '';
  if (!expected || !received) return false;
  const a = createHash('sha256').update(received).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.CRON_SECRET) {
      return Response.json({ error: 'Respaldos automáticos no configurados en este despliegue' }, { status: 503 });
    }
    if (!secretOk(req.headers.get('x-cron-secret'))) {
      return Response.json({ error: 'Secreto de disparador inválido' }, { status: 403 });
    }
    const r = await createSnapshot();
    if (!r) {
      return Response.json({ error: 'Ya existe un respaldo en curso; intenta más tarde' }, { status: 409 });
    }
    await audit('BACKUP_AUTO', {
      req,
      description: `Respaldo automático por disparador externo: ${r.name} (${(r.bytes / 1024).toFixed(0)} KB), rotación ${r.kept} copias`,
      detail: `archivo:${r.name}`,
    });
    return Response.json({ ok: true, snapshot: { name: r.name, bytes: r.bytes }, kept: r.kept, pruned: r.pruned });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'No se pudo generar el respaldo' }, { status: 500 });
  }
}
