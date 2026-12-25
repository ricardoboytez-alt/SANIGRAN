'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/constants';
import { OfflineBar } from '@/components/OfflineBar';
import { InstallButton } from '@/components/InstallButton';
import { NotificationBell } from '@/components/NotificationBell';

const NAV = [
  { href: '/', label: 'Dashboard', icon: 'dashboard', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/cotizador', label: 'Cotizador', icon: 'quote', roles: ['ADMIN', 'VENDEDOR'] },
  { href: '/presolicitudes', label: 'Pre-solicitudes', icon: 'bug', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/historial', label: 'Historial', icon: 'history', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/programas', label: 'Programas anuales', icon: 'grain', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/evaluaciones', label: 'Evaluación técnica', icon: 'clipboard', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/catalogos', label: 'Catálogos', icon: 'catalog', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/normativa', label: 'Centro normativo', icon: 'book', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/seguridad', label: 'Grain Safety Control', icon: 'shield', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/perfil', label: 'Mi perfil', icon: 'users', roles: ['ADMIN', 'VENDEDOR', 'SUPERVISOR', 'OPERACIONES'] },
  { href: '/configuracion', label: 'Configuración', icon: 'settings', roles: ['ADMIN'] },
];

export function Shell({ user, children }: { user: { name: string; role: string }; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => n.roles.includes(user.role));

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  const Sidebar = (
    <aside className="flex flex-col h-full w-64 bg-cobalt-900 text-white">
      <div className="flex items-center gap-3 px-5 h-16 border-b border-cobalt-800">
        <div className="w-9 h-9 rounded-lg bg-acid-400 flex items-center justify-center shrink-0">
          <Icon name="grain" className="w-5 h-5 text-cobalt-950" />
        </div>
        <div>
          <p className="font-bold leading-tight">SANIGRAIN MX</p>
          <p className="text-[10px] text-cobalt-300">Fumigación · Granos · Madera</p>
        </div>
        <div className="ml-auto"><NotificationBell /></div>
      </div>
      <nav className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
        {items.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium transition-colors ${
              isActive(n.href) ? 'bg-cobalt-600 text-white shadow' : 'text-cobalt-100 hover:bg-cobalt-800'
            }`}
          >
            <Icon name={n.icon} className={`w-5 h-5 shrink-0 ${isActive(n.href) ? 'text-acid-400' : 'text-cobalt-300'}`} />
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="p-3 border-t border-cobalt-800">
        <div className="pb-2"><InstallButton variant="sidebar" /></div>
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="w-9 h-9 rounded-full bg-cobalt-600 flex items-center justify-center text-sm font-bold text-acid-400 shrink-0">
            {user.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{user.name}</p>
            <p className="text-[11px] text-cobalt-300">{ROLE_LABELS[user.role] ?? user.role}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-cobalt-200 hover:bg-cobalt-800 hover:text-white"
        >
          <Icon name="logout" className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen flex">
      {/* Sidebar desktop */}
      <div className="hidden lg:block fixed inset-y-0 left-0 z-30">{Sidebar}</div>

      {/* Sidebar móvil */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-cobalt-950/50" onClick={() => setOpen(false)} />
          <div className="relative z-10 sg-fade-up">{Sidebar}</div>
        </div>
      )}

      <div className="flex-1 lg:ml-64 flex flex-col min-w-0">
        {/* Header */}
        <header className="lg:hidden sticky top-0 z-20 bg-cobalt-900 text-white h-14 flex items-center justify-between px-4">
          <button onClick={() => setOpen(true)} aria-label="Abrir menú" className="p-2.5 -m-2.5">
            <Icon name="menu" className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <div className="w-7 h-7 rounded-lg bg-acid-400 flex items-center justify-center">
              <Icon name="grain" className="w-4 h-4 text-cobalt-950" />
            </div>
            <p className="font-bold">SANIGRAIN MX</p>
            <InstallButton variant="header" />
          </div>
        </header>
        <OfflineBar />
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-10 lg:p-8 max-w-[1400px] w-full mx-auto sg-fab-clear">{children}</main>
        <footer className="px-6 pb-4 text-[11px] text-slate-400 text-center sg-no-print">
          Cobalt Blue 60% · Snow White 30% · Acid Lime 10% — La estimación económica no sustituye la evaluación técnica ni la autorización de personal competente.
        </footer>
      </div>
    </div>
  );
}
