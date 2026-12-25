// Gancho de instrumentación de Next.js — se ejecuta una vez al arrancar el server.
// En producción (standalone en la nube) activa dos rutinas internas:
//  1. Respaldo automático diario: primera copia ~90 s tras el arranque, luego cada 24 h.
//  2. Barrido de notificaciones: detección de ciclos vencidos/por vencer ~45 s tras
//     el arranque y luego cada 6 h.
// En desarrollo no corren: la BD local no necesita rotación ni barridos programados.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  // Guard de esquema primero: la instancia viva puede conservar una BD anterior
  const { ensureSchema } = await import('./lib/db-init');
  await ensureSchema();
  const { scheduleAutoBackups } = await import('./lib/backup');
  scheduleAutoBackups();
  const { scheduleNotifySweeps } = await import('./lib/notify');
  scheduleNotifySweeps();
}
