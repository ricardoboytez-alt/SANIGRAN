import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { ProfileManager, type SellerProfile } from '@/components/ProfileManager';
import { db } from '@/lib/db';

export default async function PerfilPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const user = await db.user.findUnique({
    where: { id: session.uid },
    select: { id: true, name: true, email: true, role: true, phone: true, title: true, zone: true, certification: true },
  });
  if (!user) redirect('/');
  return <ProfileManager initialProfile={JSON.parse(JSON.stringify(user)) as SellerProfile} />;
}
