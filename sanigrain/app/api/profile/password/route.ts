import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, verifyPassword, hashPassword, errorResponse } from '@/lib/auth';
import { audit } from '@/lib/security';
import { rateLimit } from '@/lib/ratelimit';

// Política de contraseñas SANIGRAIN MX: mínimo 10 caracteres con mayúscula,
// minúscula y dígito. Verificable sin dependencias externas.
export function passwordPolicyOk(pw: string): boolean {
  return pw.length >= 10 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw);
}

// POST /api/profile/password — cada usuario cambia su propia contraseña.
// Exige la contraseña vigente (previene secuestro de sesión activa) y aplica política.
export async function POST(req: NextRequest) {
  try {
    const s = await requireSession();
    const rl = rateLimit(`pwd:${s.uid}`, 5, 15 * 60_000);
    if (!rl.ok) {
      return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.' }, { status: 429 });
    }
    const b = await req.json().catch(() => ({}));
    const currentPassword = String(b.currentPassword ?? '');
    const newPassword = String(b.newPassword ?? '');
    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: 'Contraseña actual y nueva requeridas' }, { status: 400 });
    }
    const user = await db.user.findUnique({ where: { id: s.uid } });
    if (!user || !user.active || !verifyPassword(currentPassword, user.passwordHash)) {
      return NextResponse.json({ error: 'La contraseña actual no es correcta' }, { status: 400 });
    }
    if (!passwordPolicyOk(newPassword)) {
      return NextResponse.json(
        { error: 'La nueva contraseña debe tener al menos 10 caracteres, con mayúscula, minúscula y número' },
        { status: 400 },
      );
    }
    if (verifyPassword(newPassword, user.passwordHash)) {
      return NextResponse.json({ error: 'La nueva contraseña debe ser distinta a la actual' }, { status: 400 });
    }
    await db.user.update({ where: { id: s.uid }, data: { passwordHash: hashPassword(newPassword) } });
    await audit('PASSWORD_CHANGE', { req, description: `Cambio de contraseña de ${user.email}`, detail: `email:${user.email}` });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
