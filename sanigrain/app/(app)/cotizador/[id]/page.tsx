import { getSession } from '@/lib/auth';
import { QuoteWizard } from '@/components/QuoteWizard';

export default async function CotizadorEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const canEditCosts = session?.role === 'ADMIN' || session?.role === 'SUPERVISOR';
  return <QuoteWizard quoteId={id} canEditCosts={canEditCosts} />;
}
