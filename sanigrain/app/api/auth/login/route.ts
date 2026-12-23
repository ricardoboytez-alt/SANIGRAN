import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyPassword, signSession, SESSION_COOKIE, errorResponse } from '@/lib/auth';
import { audit } from '@/lib/security';
import { rateLimit, clientIp, LOGIN_EMAIL_LIMIT, LOGIN_IP_LIMIT } from '@/lib/ratelimit';

// Límite de intentos fallidos respaldado en la base de datos (compartido entre
// isolates del runtime en la nube). Dos llaves independientes:
//   - por correo (umbral bajo: protege la cuenta concreta)
//   - por IP (umbral alto: no castiga oficinas detrás de una NAT)
async function failCounts(email: string, ip: string, windowMs: number): Promise<{ byEmail: number; byIp: number }> {
  const since = new Date(Date.now() - windowMs);
  // El conteo por IP solo aplica detrás de un proxy real (x-forwarded-for);
  // sin proxy (ip='local') se limita únicamente por correo para no bloquear a todos.
  const [byEmail, byIp] = await Promise.all([
    email
      ? db.debugLog.count({ where: { module: 'AUTH', type: 'LOGIN_FAIL', createdAt: { gte: since }, context: { contains: `|${email}` } } })
      : Promise.resolve(0),
    ip !== 'local'
      ? db.debugLog.count({ where: { module: 'AUTH', type: 'LOGIN_FAIL', createdAt: { gte: since }, context: { contains: `ip:${ip}|` } } })
      : Promise.resolve(0),
  ]);
  return { byEmail, byIp };
}

async function recordFail(email: string, ip: string): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 3600_000);
  await db.debugLog.create({
    data: { module: 'AUTH', type: 'LOGIN_FAIL', severity: 'WARNING', description: 'Intento de acceso fallido', context: `ip:${ip}|${email}` },
  });
  // Poda ligera de registros antiguos para no crecer sin límite
  await db.debugLog.deleteMany({ where: { module: 'AUTH', type: 'LOGIN_FAIL', createdAt: { lt: cutoff } } });
}

export async function POST(req: NextRequest) {
  try {
    let email = '';
    try {
      email = String((await req.clone().json())?.email ?? '').toLowerCase().trim();
    } catch {
      email = '';
    }
    const ip = clientIp(req);

    // Capa 1: memoria (por isolate) — rápida
    const rl = rateLimit(`login:${ip}:${email}`, LOGIN_EMAIL_LIMIT.limit, LOGIN_EMAIL_LIMIT.windowMs);
    if (!rl.ok) {
      return NextResponse.json(
        { error: `Demasiados intentos de acceso. Espera ${Math.ceil(rl.retryAfterSec / 60)} minuto(s) e intenta de nuevo.` },
        { status: 429 },
      );
    }

    // Capa 2: base de datos (compartida entre isolates)
    try {
      const { byEmail, byIp } = await failCounts(email, ip, LOGIN_EMAIL_LIMIT.windowMs);
      if (byEmail >= LOGIN_EMAIL_LIMIT.limit) {
        return NextResponse.json(
          { error: `Cuenta temporalmente bloqueada por intentos fallidos. Espera ${Math.ceil(LOGIN_EMAIL_LIMIT.windowMs / 60000)} minutos o contacta al administrador.` },
          { status: 429 },
        );
      }
      if (byIp >= LOGIN_IP_LIMIT.limit) {
        return NextResponse.json(
          { error: `Demasiados intentos fallidos desde esta red. Espera ${Math.ceil(LOGIN_IP_LIMIT.windowMs / 60000)} minutos e intenta de nuevo.` },
          { status: 429 },
        );
      }
    } catch {
      /* si la BD no responde, no bloqueamos el acceso por este motivo */
    }

    const { email: rawEmail, password } = await req.json();
    if (!rawEmail || !password) {
      return NextResponse.json({ error: 'Correo y contraseña requeridos' }, { status: 400 });
    }
    const normEmail = String(rawEmail).toLowerCase().trim();
    const user = await db.user.findUnique({ where: { email: normEmail } });
    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      try {
        await recordFail(normEmail, ip);
      } catch {
        /* el registro del fallo no debe romper la respuesta */
      }
      return NextResponse.json({ error: 'Credenciales inválidas' }, { status: 401 });
    }
    const token = signSession({ uid: user.id, name: user.name, role: user.role });
    await audit('LOGIN_OK', {
      req,
      description: `Acceso concedido a ${user.email}`,
      detail: `rol:${user.role}`,
      actor: { uid: user.id, name: user.name, role: user.role },
    });
    const res = NextResponse.json({ ok: true, user: { id: user.id, name: user.name, role: user.role } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 86400,
      secure: process.env.NODE_ENV === 'production',
    });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
