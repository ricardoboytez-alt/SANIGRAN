'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Icon } from '@/components/ui';
import { InstallButton } from '@/components/InstallButton';

const DEMO_USERS = [
  { role: 'Administrador', email: 'admin@sanigrain.mx' },
  { role: 'Vendedor', email: 'vendedor@sanigrain.mx' },
  { role: 'Supervisor técnico', email: 'supervisor@sanigrain.mx' },
  { role: 'Operaciones', email: 'operaciones@sanigrain.mx' },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('vendedor@sanigrain.mx');
  const [password, setPassword] = useState('Sanigrain2026!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error de acceso');
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de acceso');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Panel cobalt — identidad dominante */}
      <div className="bg-cobalt-900 relative hidden lg:flex flex-col justify-between p-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-acid-400 flex items-center justify-center">
            <Icon name="grain" className="w-6 h-6 text-cobalt-950" />
          </div>
          <div>
            <p className="text-white font-bold text-lg leading-tight">SANIGRAIN MX</p>
            <p className="text-cobalt-300 text-xs">Cotizador de fumigación especializada</p>
          </div>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-white leading-tight">
            Cotizar con precisión.
            <br />
            Evaluar con responsabilidad.
            <br />
            <span className="text-acid-400">Documentar con rigor.</span>
          </h1>
          <p className="text-cobalt-200 mt-4 max-w-md text-sm leading-relaxed">
            Plataforma comercial y técnica para fumigación de granos almacenados y madera bajo normativa mexicana:
            NOM-001-SAGARPA/SCFI-2016, NOM-247-SSA1-2008, NOM-018/005/033-STPS y referencias COFEPRIS / SENASICA / NIMF-15.
          </p>
        </div>
        <div className="flex gap-2">
          <span className="h-1.5 w-24 rounded-full bg-acid-400" />
          <span className="h-1.5 w-24 rounded-full bg-cobalt-600" />
          <span className="h-1.5 w-24 rounded-full bg-white/20" />
        </div>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center p-6 bg-snow">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-cobalt-600 flex items-center justify-center">
              <Icon name="grain" className="w-5 h-5 text-acid-400" />
            </div>
            <p className="text-cobalt-900 font-bold">SANIGRAIN MX</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
            <h2 className="text-xl font-bold text-cobalt-900">Iniciar sesión</h2>
            <p className="text-sm text-slate-500 mt-1 mb-6">Accede con tu cuenta institucional</p>
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="sg-label">Correo electrónico</label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="usuario@sanigrain.mx" />
              </div>
              <div>
                <label className="sg-label">Contraseña</label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
              </div>
              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
              )}
              <Button type="submit" variant="accent" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Verificando…' : 'Entrar'}
                {!loading && <Icon name="logout" className="w-4 h-4 rotate-180" />}
              </Button>
            </form>
            <div className="mt-6 pt-5 border-t border-slate-100">
              <p className="text-[11px] font-semibold text-slate-500 mb-2">CUENTAS DEMO — contraseña: Sanigrain2026!</p>
              <div className="grid grid-cols-2 gap-1.5">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.email}
                    onClick={() => {
                      setEmail(u.email);
                      setPassword('Sanigrain2026!');
                    }}
                    className="text-left text-[11px] rounded-lg border border-cobalt-100 bg-cobalt-50 px-2.5 py-1.5 hover:border-cobalt-300 min-w-0"
                  >
                    <span className="block font-bold text-cobalt-800">{u.role}</span>
                    <span className="block truncate text-slate-500">{u.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4 sg-no-print">
            <InstallButton variant="light" />
          </div>
        </div>
      </div>
    </div>
  );
}
