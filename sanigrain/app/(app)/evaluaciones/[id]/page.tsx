import { getSession } from '@/lib/auth';
import { AssessmentPanel } from '@/components/AssessmentPanel';

export default async function EvaluacionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  return <AssessmentPanel quoteId={id} canValidate={session?.role === 'ADMIN' || session?.role === 'SUPERVISOR'} />;
}
