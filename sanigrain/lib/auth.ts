import 'server-only';
import { createHmac, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';

const SECRET = process.env.SESSION_SECRET || 'sanigrain-dev-secret';
export const SESSION_COOKIE = 'sg_session';

// ---------- Contraseñas ----------
export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const test = scryptSync(plain, salt, 64);
  const ref = Buffer.from(hash, 'hex');
  return test.length === ref.length && timingSafeEqual(test, ref);
}

// ---------- Sesión firmada (HMAC-SHA256) ----------
export interface SessionData {
  uid: string;
  name: string;
  role: string;
  iat: number;
}

const b64u = (s: string) => Buffer.from(s, 'utf8').toString('base64url');

export function signSession(data: Omit<SessionData, 'iat'>): string {
  const payload: SessionData = { ...data, iat: Date.now() };
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySession(token: string | undefined | null): SessionData | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionData;
    // 7 días de vigencia
    if (Date.now() - data.iat > 7 * 86400000) return null;
    return data;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

// ---------- Guards para API ----------
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requireSession(): Promise<SessionData> {
  const s = await getSession();
  if (!s) throw new HttpError(401, 'No autenticado');
  return s;
}

export async function requireRole(...roles: string[]): Promise<SessionData> {
  const s = await requireSession();
  if (!roles.includes(s.role)) throw new HttpError(403, 'Sin permisos para esta operación');
  return s;
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return Response.json({ error: e.message }, { status: e.status });
  }
  console.error('[API]', e);
  return Response.json({ error: 'Error interno del servidor' }, { status: 500 });
}
