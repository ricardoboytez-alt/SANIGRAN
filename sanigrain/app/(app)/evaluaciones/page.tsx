import { db } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { AssessmentList } from '@/components/AssessmentList';

export default async function EvaluacionesPage() {
  const session = await requireSession();
  const quotes = await db.quote.findMany({
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true, folio: true, status: true, productCategory: true, tons: true, facilityType: true,
      client: { select: { name: true } },
      pests: { select: { commonName: true }, take: 2 },
      assessment: { select: { status: true, updatedAt: true, validatedAt: true } },
    },
    where: session.role === 'ADMIN' || session.role === 'SUPERVISOR' ? {} : { status: { notIn: ['BORRADOR'] } },
  });
  return <AssessmentList quotes={JSON.parse(JSON.stringify(quotes))} canValidate={session.role === 'ADMIN' || session.role === 'SUPERVISOR'} />;
}
