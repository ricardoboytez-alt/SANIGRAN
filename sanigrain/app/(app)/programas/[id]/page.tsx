import { getSession } from '@/lib/auth';
import { ProgramDetail } from '@/components/ProgramDetail';

export default async function ProgramaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const canWrite = session?.role === 'ADMIN' || session?.role === 'VENDEDOR';
  return <ProgramDetail programId={id} canWrite={canWrite} />;
}
