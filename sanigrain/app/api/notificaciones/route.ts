// Notificaciones operativas del usuario autenticado (campana del shell).
//  - GET  → barrido de detección + lista propia (no leídas primero) + contador
//  - POST → marcar como leídas ({ all: true } o { ids: [...] })
// El barrido al consultar garantiza datos frescos sin esperar al barrido programado.
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';
import { sweepNotifications } from '@/lib/notify';

export async function GET(req: NextRequest) {
  try {
    const s = await requireSession();
    await sweepNotifications();
    const [items, unread] = await Promise.all([
      db.notification.findMany({
        where: { userId: s.uid },
        orderBy: [{ readAt: 'asc' }, { createdAt: 'desc' }],
        take: 50,
      }),
      db.notification.count({ where: { userId: s.uid, readAt: null } }),
    ]);
    return Response.json({ items, unread }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await requireSession();
    const body = await req.json().catch(() => ({}));
    const data = { readAt: new Date() };
    if (body?.all === true) {
      const r = await db.notification.updateMany({ where: { userId: s.uid, readAt: null }, data });
      return Response.json({ ok: true, updated: r.count });
    }
    const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === 'string').slice(0, 100) : [];
    if (!ids.length) return Response.json({ ok: true, updated: 0 });
    const r = await db.notification.updateMany({ where: { userId: s.uid, id: { in: ids } }, data });
    return Response.json({ ok: true, updated: r.count });
  } catch (e) {
    return errorResponse(e);
  }
}
