// Limitador de tasa en memoria (por instancia) para proteger endpoints sensibles
// en el despliegue público. Suficiente para la demo; en producción multi-instancia
// se sustituiría por un limitador compartido (Redis) o WAF.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Barrido periódico de entradas expiradas para no crecer sin límite
const MAX_BUCKETS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) {
      if (b.resetAt <= now) buckets.delete(k);
    }
    if (buckets.size > MAX_BUCKETS) buckets.clear();
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (bucket.count >= limit) {
    return { ok: false, remaining: 0, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }

  bucket.count += 1;
  return { ok: true, remaining: limit - bucket.count, retryAfterSec: 0 };
}

// Clave estable por IP detrás de proxy/HTTPS (x-forwarded-for es la primera IP de cliente)
export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'local';
}

export const LOGIN_EMAIL_LIMIT = { limit: 10, windowMs: 15 * 60_000 } as const; // 10 fallos por correo / 15 min
export const LOGIN_IP_LIMIT = { limit: 30, windowMs: 15 * 60_000 } as const; // 30 fallos por IP / 15 min (NAT-friendly)
export const BOT_LIMIT = { limit: 20, windowMs: 5 * 60_000 } as const; // 20 mensajes / 5 min
export const VISION_LIMIT = { limit: 10, windowMs: 5 * 60_000 } as const; // 10 fotos / 5 min (análisis es costoso)
