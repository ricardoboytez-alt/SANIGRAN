'use client';

import React from 'react';

// ---------- Iconos (SVG inline, sin dependencias) ----------
const PATHS: Record<string, React.ReactNode> = {
  pin: <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  camera: <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zm8 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  dashboard: <path d="M3 3h8v8H3V3zm10 0h8v5h-8V3zM3 13h8v8H3v-8zm10-3h8v11h-8V10z" />,
  quote: <path d="M6 2h9l5 5v15H6V2zm8 1v5h5M9 12h8M9 16h8M9 8h4" strokeWidth="1.6" fill="none" strokeLinejoin="round" />,
  history: <path d="M12 7v5l3 3M12 3a9 9 0 1 0 9 9" strokeWidth="1.6" fill="none" strokeLinecap="round" />,
  clipboard: <path d="M9 3h6v3H9V3zm-3 3h2m-3 0h12v15H5V6zm3 4h6m-6 4h6m-6 4h4" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  catalog: <path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />,
  scale: <path d="M12 3v18M5 8l7-2 7 2M5 8l-2.5 6a3.5 3.5 0 0 0 5 0L5 8zm14 0l-2.5 6a3.5 3.5 0 0 0 5 0L19 8z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  shield: <path d="M12 3l8 3v6c0 4.5-3 8.5-8 10-5-1.5-8-5.5-8-10V6l8-3z" strokeWidth="1.6" fill="none" strokeLinejoin="round" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.5-2-3.5-2.3 1a7.6 7.6 0 0 0-2-1.2L14.6 3h-4l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.3-1-2 3.5 2 1.5a7.4 7.4 0 0 0 0 2.4l-2 1.5 2 3.5 2.3-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.3 1 2-3.5-2-1.5c.07-.4.1-.8.1-1.2z" strokeWidth="1.4" fill="none" strokeLinejoin="round" />,
  bot: <path d="M12 4v3M8 7h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zm2 5v2m4-2v2M9 16h6" strokeWidth="1.6" fill="none" strokeLinecap="round" />,
  logout: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h9" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  plus: <path d="M12 5v14M5 12h14" strokeWidth="2" fill="none" strokeLinecap="round" />,
  search: <path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm4.5 10.5L20 20" strokeWidth="1.8" fill="none" strokeLinecap="round" />,
  pdf: <path d="M6 2h9l5 5v15H6V2zm8 1v5h5M9 13h6M9 17h6" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  check: <path d="M4 12l5 5L20 6" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  warn: <path d="M12 3L2 20h20L12 3zm0 7v5m0 3v.1" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  grain: <path d="M12 3c3 3 4 6 4 9a4 4 0 1 1-8 0c0-3 1-6 4-9zM12 21v-5M8 14c-2 1-3 3-3 5 2 0 4-1 5-3m6-2c2 1 3 3 3 5-2 0-4-1-5-3" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  users: <path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 20c0-3 2.2-5 5-5s5 2 5 5m3-5c2.4.3 4 2 4 5" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  building: <path d="M4 21V5l8-2v18M12 21h8V9l-8-2M7 8h2m-2 4h2m-2 4h2m7-4h2m-2 4h2" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  bug: <path d="M12 8a4 4 0 0 1 4 4v3a4 4 0 0 1-8 0v-3a4 4 0 0 1 4-4zm-6 4H3m3 4l-2 2m8-14v-2m6 10h3m-3 4l2 2M9 10c0-2 1-3 3-3s3 1 3 3" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  send: <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  edit: <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3zM14 6l3 3" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  trash: <path d="M4 7h16M9 7V4h6v3m-8 0l1 14h8l1-14M10 11v6m4-6v6" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  dup: <path d="M8 8V5a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-3M4 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  eye: <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  chart: <path d="M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-8" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  book: <path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5zm2 12h13M8 7h7" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  close: <path d="M6 6l12 12M18 6L6 18" strokeWidth="2" fill="none" strokeLinecap="round" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" strokeWidth="2" fill="none" strokeLinecap="round" />,
  download: <path d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  bell: <path d="M6 9a6 6 0 1 1 12 0c0 5.2 1.8 6.6 2.2 7H3.8C4.2 15.6 6 14.2 6 9zm4.5 11a2.6 2.6 0 0 0 3 0" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
};

export function Icon({ name, className = 'w-5 h-5' }: { name: keyof typeof PATHS | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={name === 'dashboard' || name === 'catalog' ? 'currentColor' : 'none'} stroke="currentColor">
      {PATHS[name] ?? PATHS.grain}
    </svg>
  );
}

// ---------- Primitivas ----------
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'accent' | 'ghost' | 'outline' | 'danger'; size?: 'sm' | 'md' | 'lg' }) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-2.5 text-base' }[size];
  const variants = {
    primary: 'bg-cobalt-600 text-white hover:bg-cobalt-700',
    accent: 'bg-acid-400 text-cobalt-950 hover:bg-acid-500',
    ghost: 'text-cobalt-700 hover:bg-cobalt-50',
    outline: 'border border-cobalt-300 text-cobalt-700 hover:bg-cobalt-50 bg-white',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  }[variant];
  return (
    <button className={`${base} ${sizes} ${variants} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <div className={`bg-white rounded-xl border border-slate-200 shadow-sm ${className}`}>{children}</div>;
}

export function Badge({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`sg-input ${props.className ?? ''}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`sg-input ${props.className ?? ''}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`sg-input ${props.className ?? ''}`} />;
}

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="sg-label">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean | null | undefined; onChange: (v: boolean) => void; label: string }) {
  const on = checked === true;
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={`flex items-center justify-between w-full rounded-lg border px-3 py-2 text-sm transition-colors ${
        on ? 'border-cobalt-500 bg-cobalt-50 text-cobalt-900' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
      }`}
    >
      <span className="font-medium text-left">{label}</span>
      <span className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-acid-400' : 'bg-slate-300'}`}>
        <span className={`inline-block h-4 w-4 translate-y-0.5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cobalt-950/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className={`bg-white rounded-2xl shadow-xl w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto sg-fade-up`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl">
          <h3 className="font-bold text-cobalt-900">{title}</h3>
          <button onClick={onClose} className="p-2.5 -m-2.5 text-slate-400 hover:text-slate-700" aria-label="Cerrar">
            <Icon name="close" className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-cobalt-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ title, value, sub, accent, icon }: { title: string; value: string; sub?: string; accent?: boolean; icon?: string }) {
  return (
    <div className={`rounded-xl border p-4 flex items-start justify-between gap-2 shadow-sm ${accent ? 'border-cobalt-700 bg-cobalt-600 text-white' : 'border-slate-200 bg-white'}`}>
      <div className="min-w-0">
        <p className={`text-xs font-semibold ${accent ? 'text-cobalt-200' : 'text-slate-500'}`}>{title}</p>
        <p className={`text-xl font-bold mt-1 tabular-nums ${accent ? 'text-white' : 'text-cobalt-900'}`}>{value}</p>
        {sub && <p className={`text-[11px] mt-0.5 ${accent ? 'text-cobalt-200' : 'text-slate-400'}`}>{sub}</p>}
      </div>
      {icon && (
        <div className={`rounded-lg p-2 shrink-0 ${accent ? 'bg-cobalt-500/60 text-acid-400' : 'bg-cobalt-50 text-cobalt-600'}`}>
          <Icon name={icon} className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}
