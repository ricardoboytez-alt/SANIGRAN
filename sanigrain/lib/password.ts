// SANIGRAIN MX — Primitivas de contraseña (node puro, testeable fuera de Next)
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

// Formato almacenado: salt:hash — scrypt N=16384 (default), 64 bytes, salt 16 bytes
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

// Política de contraseñas SANIGRAIN MX: mínimo 10 caracteres con mayúscula,
// minúscula y dígito. Verificable sin dependencias externas.
export function passwordPolicyOk(pw: string): boolean {
  return pw.length >= 10 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw);
}
