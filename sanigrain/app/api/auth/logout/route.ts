import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { audit } from '@/lib/security';

// POST /api/auth/logout — invalida la cookie de sesión y registra el cierre en la bitácora
export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (s) {
    await audit('LOGOUT', { req, description: `Cierre de sesión de ${s.name}`, actor: s });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0, sameSite: 'lax' });
  return res;
}
