import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, hashPassword, errorResponse, HttpError } from '@/lib/auth';
import { audit } from '@/lib/security';

function clean(v: unknown): string | null {
  const s = String(v ?? '').trim();
  return s ? s : null;
}

// Campos de perfil profesional del equipo (datos reales capturados por el usuario/admin)
function profData(b: Record<string, unknown>, data: Record<string, unknown>) {
  for (const f of ['phone', 'title', 'zone', 'certification']) {
    if (b[f] !== undefined) data[f] = clean(b[f]);
  }
}

// GET /api/users — admin
export async function GET() {
  try {
    await requireRole('ADMIN');
    const users = await db.user.findMany({
      select: { id: true, name: true, email: true, role: true, active: true, phone: true, title: true, zone: true, certification: true, createdAt: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ users });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/users
export async function POST(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const b = await req.json();
    if (!b.name || !b.email || !b.password) throw new HttpError(400, 'Nombre, correo y contraseña son requeridos');
    const exists = await db.user.findUnique({ where: { email: String(b.email).toLowerCase() } });
    if (exists) throw new HttpError(400, 'Ya existe un usuario con ese correo');
    const createData: Record<string, unknown> = {
      name: b.name,
      email: String(b.email).toLowerCase(),
      passwordHash: hashPassword(String(b.password)),
      role: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'].includes(b.role) ? b.role : 'VENDEDOR',
    };
    profData(b, createData);
    const user = await db.user.create({ data: createData as never });
    await audit('CONFIG_CHANGE', {
      req,
      description: `Usuario creado: ${user.email} (rol ${user.role})`,
      detail: `email:${user.email}`,
    });
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active, phone: user.phone, title: user.title, zone: user.zone, certification: user.certification } });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/users?id=
export async function PATCH(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Falta id');
    const b = await req.json();
    const data: Record<string, unknown> = {};
    if (b.name) data.name = b.name;
    if (b.role && ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'].includes(b.role)) data.role = b.role;
    if (b.active != null) data.active = !!b.active;
    if (b.password) data.passwordHash = hashPassword(String(b.password));
    profData(b, data);
    const user = await db.user.update({ where: { id }, data: data as never, select: { id: true, name: true, email: true, role: true, active: true, phone: true, title: true, zone: true, certification: true } });
    // Bitácora de seguridad: cambio de configuración de vendedor/usuario (sin registrar contraseñas)
    const changed = Object.keys(data).filter((k) => k !== 'passwordHash').join(',');
    await audit('CONFIG_CHANGE', {
      req,
      description: `Usuario ${user.email} actualizado por el administrador${changed ? ` — campos: ${changed}` : ''}${data.passwordHash ? ', password' : ''}`,
      detail: `email:${user.email}`,
    });
    return NextResponse.json({ user });
  } catch (e) {
    return errorResponse(e);
  }
}
