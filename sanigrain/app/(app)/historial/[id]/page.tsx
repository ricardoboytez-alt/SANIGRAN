import { getSession } from '@/lib/auth';
import { QuoteDetail } from '@/components/QuoteDetail';

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const canWrite = session?.role === 'ADMIN' || session?.role === 'VENDEDOR';
  return <QuoteDetail quoteId={id} canWrite={canWrite} />;
}
