import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession, requireRole, errorResponse, HttpError } from '@/lib/auth';
import { audit } from '@/lib/security';

const PROF_FIELDS = ['phone', 'title', 'zone', 'certification'] as const;
type ProfField = (typeof PROF_FIELDS)[number];

function clean(v: unknown): string | null {
  const s = String(v ?? '').trim();
  return s ? s : null;
}

// GET /api/profile — perfil del usuario autenticado (cualquier rol)
export async function GET() {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES');
    const user = await db.user.findUnique({
      where: { id: s.uid },
      select: { id: true, name: true, email: true, role: true, phone: true, title: true, zone: true, certification: true },
    });
    if (!user) throw new HttpError(404, 'Usuario no encontrado');
    return NextResponse.json({ profile: user });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/profile — cada usuario actualiza su propio perfil (datos reales, sin inventar)
export async function PATCH(req: NextRequest) {
  try {
    const s = await requireRole('ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES');
    const b = await req.json();
    const data: Record<string, unknown> = {};
    if (b.name != null) {
      const name = clean(b.name);
      if (!name) throw new HttpError(400, 'El nombre no puede quedar vacío');
      data.name = name;
    }
    for (const f of PROF_FIELDS) data[f] = clean(b[f]);
    const user = await db.user.update({
      where: { id: s.uid },
      data: data as never,
      select: { id: true, name: true, email: true, role: true, phone: true, title: true, zone: true, certification: true },
    });
    // Bitácora de seguridad: actualización de datos de perfil (sin registrar los valores)
    await audit('PROFILE_UPDATE', {
      req,
      description: `Perfil actualizado de ${user.email}`,
      detail: `campos:${Object.keys(data).join(',')}`,
    });
    return NextResponse.json({ profile: user });
  } catch (e) {
    return errorResponse(e);
  }
}
