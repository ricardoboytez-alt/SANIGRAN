import { getSession } from '@/lib/auth';
import { Shell } from '@/components/Shell';
import { Bot } from '@/components/Bot';
import { LoginForm } from '@/components/LoginForm';

// Todo el módulo autenticado se renderiza por petición (sesión + datos en vivo)
export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  // Sin sesión: se muestra el acceso directamente sobre la ruta raíz (sin redirección)
  if (!session) return <LoginForm />;
  return (
    <Shell user={{ name: session.name, role: session.role }}>
      {children}
      <Bot />
    </Shell>
  );
}
