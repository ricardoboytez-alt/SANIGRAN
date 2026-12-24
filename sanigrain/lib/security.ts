import 'server-only';
import { db } from '@/lib/db';
import { getSession, type SessionData } from '@/lib/auth';
import { clientIp } from '@/lib/ratelimit';

// Bitácora de seguridad del sistema (modelo DebugLog, module SECURITY / AUTH).
// Registra eventos de acceso y acciones críticas con usuario, IP y detalle.
// Es best-effort: un fallo de auditoría NUNCA rompe la respuesta principal.

export type AuditEvent =
  | 'LOGIN_OK'
  | 'LOGIN_FAIL'
  | 'LOGOUT'
  | 'PASSWORD_CHANGE'
  | 'PROFILE_UPDATE'
  | 'QUOTE_CREATE'
  | 'QUOTE_STATUS'
  | 'QUOTE_DELETE'
  | 'QUOTE_VALIDATE'
  | 'QUOTE_PDF'
  | 'PROGRAM_STATUS'
  | 'CONFIG_CHANGE'
  | 'BACKUP_DOWNLOAD'
  | 'BACKUP_AUTO';

// Severidad por defecto por evento (INFO salvo los sensibles)
const SEVERITY: Partial<Record<AuditEvent, string>> = {
  LOGIN_FAIL: 'WARNING',
  PASSWORD_CHANGE: 'WARNING',
  QUOTE_DELETE: 'WARNING',
  CONFIG_CHANGE: 'WARNING',
  BACKUP_DOWNLOAD: 'WARNING', // extracción de datos completa: siempre queda registrada
};

export interface AuditOptions {
  description?: string;
  detail?: string; // dato puntual ej. folio SG-2026-0046
  req?: Request; // para derivar IP y user-agent
  actor?: Pick<SessionData, 'uid' | 'name' | 'role'>; // cuando aún no hay sesión (login)
}

export async function audit(event: AuditEvent, opts: AuditOptions = {}): Promise<void> {
  try {
    const s = opts.actor ?? (await getSession());
    const who = s ? `${s.name} (${s.role})` : 'anónimo';
    const ip = opts.req ? clientIp(opts.req) : 'local';
    const ua = opts.req?.headers.get('user-agent')?.slice(0, 120) ?? '';
    await db.debugLog.create({
      data: {
        module: 'SECURITY',
        type: event,
        severity: SEVERITY[event] ?? 'INFO',
        description: opts.description ?? event,
        context: `ip:${ip}|user:${who}${opts.detail ? `|${opts.detail}` : ''}${ua ? `|ua:${ua}` : ''}`,
      },
    });
    // Poda ligera: la bitácora del sistema conserva 45 días
    const cutoff = new Date(Date.now() - 45 * 86400000);
    await db.debugLog.deleteMany({ where: { module: 'SECURITY', createdAt: { lt: cutoff } } });
  } catch {
    /* la auditoría nunca debe romper la respuesta principal */
  }
}
