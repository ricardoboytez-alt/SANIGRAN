import { getSession } from '@/lib/auth';
import { HistoryTable } from '@/components/HistoryTable';

export default async function HistorialPage() {
  const session = await getSession();
  const canWrite = session?.role === 'ADMIN' || session?.role === 'VENDEDOR';
  return <HistoryTable canWrite={canWrite} />;
}
