'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui';

/**
 * Botón de instalación de la PWA (app nativa en el dispositivo).
 * - Chrome/Edge/Android: escucha `beforeinstallprompt` y llama `prompt()`.
 * - iOS Safari: no hay evento nativo → muestra la guía "Compartir → Añadir a inicio".
 * - Si la app ya corre en modo standalone, el botón no se muestra.
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type Mode = 'hidden' | 'available' | 'ios' | 'installed';
type Variant = 'sidebar' | 'header' | 'light';

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  if (/iPad|iPhone|iPod/i.test(window.navigator.userAgent)) return true;
  const nav = window.navigator as unknown as { platform?: string; maxTouchPoints?: number };
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

function IOSHint({ open }: { open: boolean }) {
  if (!open) return null;
  return (
    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-60 z-20 rounded-lg bg-cobalt-800 border border-cobalt-700 p-3 text-[11px] leading-relaxed text-cobalt-100 shadow-lg sg-fade-up">
      <p className="font-bold text-acid-400 mb-1">Instalar en iPhone / iPad</p>
      <p>
        Toca el botón <span className="font-semibold">Compartir</span> (cuadrado con flecha ↑) en la barra de Safari y
        elige <span className="font-semibold text-white">«Añadir a pantalla de inicio»</span>. La app quedará instalada
        como aplicación nativa con su icono SANIGRAIN MX.
      </p>
    </div>
  );
}

export function InstallButton({ variant = 'sidebar' }: { variant?: Variant }) {
  const [mode, setMode] = useState<Mode>('hidden');
  const [hintOpen, setHintOpen] = useState(false);
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone()) {
      setMode('installed');
      return;
    }
    if (isIOS()) {
      setMode('ios');
      return;
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      promptRef.current = e as BeforeInstallPromptEvent;
      setMode('available');
    };
    const onInstalled = () => {
      promptRef.current = null;
      setMode('installed');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    const ev = promptRef.current;
    if (!ev) return;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === 'accepted') {
        promptRef.current = null;
        setMode('installed');
      }
    } catch {
      /* el usuario cerró el diálogo nativo o el navegador canceló el flujo */
    }
  }, []);

  if (mode === 'installed' || mode === 'hidden') return null;

  if (variant === 'header') {
    if (mode !== 'available') return null;
    return (
      <button
        onClick={install}
        data-testid="install-btn-header"
        data-mode={mode}
        aria-label="Instalar aplicación"
        className="flex items-center gap-1 rounded-full bg-acid-400 hover:bg-acid-500 text-cobalt-950 text-[11px] font-bold px-2.5 py-1 transition-colors sg-no-print"
      >
        <Icon name="download" className="w-3.5 h-3.5" /> Instalar
      </button>
    );
  }

  if (variant === 'light') {
    return (
      <div className="relative flex justify-center" data-testid="install-wrap" data-mode={mode}>
        <IOSHint open={hintOpen && mode === 'ios'} />
        {mode === 'available' ? (
          <button
            onClick={install}
            data-testid="install-btn"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-cobalt-700 hover:border-cobalt-300 hover:text-cobalt-900 transition-colors sg-no-print"
          >
            <Icon name="download" className="w-3.5 h-3.5 text-acid-500" />
            Instalar SANIGRAIN MX como aplicación
          </button>
        ) : (
          <button
            onClick={() => setHintOpen((v) => !v)}
            data-testid="install-btn-ios"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-cobalt-700 hover:border-cobalt-300 transition-colors sg-no-print"
          >
            <Icon name="download" className="w-3.5 h-3.5 text-acid-500" />
            Instalar en iPhone o iPad
          </button>
        )}
      </div>
    );
  }

  // Variante sidebar (fondo cobalt-900)
  return (
    <div className="relative" data-testid="install-wrap" data-mode={mode}>
      <IOSHint open={hintOpen && mode === 'ios'} />
      {mode === 'available' ? (
        <button
          onClick={install}
          data-testid="install-btn"
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-acid-400 hover:bg-acid-500 text-cobalt-950 text-sm font-bold px-3 py-2.5 transition-colors sg-no-print"
        >
          <Icon name="download" className="w-4 h-4" /> Instalar app
        </button>
      ) : (
        <button
          onClick={() => setHintOpen((v) => !v)}
          data-testid="install-btn-ios"
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-acid-400/60 text-acid-400 text-sm font-semibold px-3 py-2.5 hover:bg-cobalt-800 transition-colors sg-no-print"
        >
          <Icon name="download" className="w-4 h-4" /> Instalar en iOS…
        </button>
      )}
    </div>
  );
}
