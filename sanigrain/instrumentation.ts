// Gancho de instrumentación de Next.js — se ejecuta una vez al arrancar el server.
// En producción (standalone en la nube) activa el respaldo automático diario:
// primera copia ~90 s después del arranque y luego cada 24 h, con rotación de 7.
// En desarrollo no corre: la BD local no necesita rotación.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  const { scheduleAutoBackups } = await import('./lib/backup');
  scheduleAutoBackups();
}
