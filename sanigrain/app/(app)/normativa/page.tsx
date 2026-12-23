import { db } from '@/lib/db';
import { RegulatoryCenter } from '@/components/RegulatoryCenter';

export default async function NormativaPage() {
  const docs = await db.regulatoryDoc.findMany({ orderBy: { order: 'asc' } });
  return <RegulatoryCenter docs={JSON.parse(JSON.stringify(docs))} />;
}
