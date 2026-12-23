import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse } from '@/lib/auth';

// GET /api/seguridad/bitacora — bitácora de seguridad del sistema (solo ADMIN).
// Devuelve los eventos más recientes de los módulos SECURITY y AUTH
// (accesos, fallos de acceso, cambios de contraseña y acciones críticas).
export async function GET(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Number(searchParams.get('limit') ?? 120) || 120, 300);
    const events = await db.debugLog.findMany({
      where: { module: { in: ['SECURITY', 'AUTH'] } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return NextResponse.json({ events });
  } catch (e) {
    return errorResponse(e);
  }
}
