import { getSession } from '@/lib/auth';
import { QuoteWizard } from '@/components/QuoteWizard';

export default async function CotizadorPage() {
  const session = await getSession();
  const canEditCosts = session?.role === 'ADMIN' || session?.role === 'SUPERVISOR';
  return <QuoteWizard canEditCosts={canEditCosts} />;
}
