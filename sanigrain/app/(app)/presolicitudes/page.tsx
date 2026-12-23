import { getSession } from '@/lib/auth';
import { PreRequests } from '@/components/PreRequests';

export default async function PreSolicitudesPage() {
  const session = await getSession();
  const canWrite = session?.role === 'ADMIN' || session?.role === 'VENDEDOR';
  return <PreRequests canWrite={canWrite} />;
}
