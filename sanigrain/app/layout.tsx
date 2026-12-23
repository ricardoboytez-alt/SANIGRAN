import type { Metadata, Viewport } from 'next';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import './globals.css';

export const metadata: Metadata = {
  title: 'SANIGRAIN MX — Cotizador de fumigación de granos y madera',
  description:
    'Cotizador inteligente de fumigación para granos almacenados y madera bajo normativa mexicana. Cotizar con precisión, evaluar con responsabilidad, documentar con rigor.',
  manifest: '/manifest.webmanifest',
  applicationName: 'SANIGRAIN MX',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'SANIGRAIN MX' },
  formatDetection: { telephone: false },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0047ab',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="min-h-screen antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
