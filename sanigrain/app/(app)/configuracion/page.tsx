import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { SettingsManager } from '@/components/SettingsManager';
import { db } from '@/lib/db';

export default async function ConfiguracionPage() {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') redirect('/');
  const settings = await db.companySettings.findUnique({ where: { id: '1' } });
  return <SettingsManager initialSettings={JSON.parse(JSON.stringify(settings))} />;
}
