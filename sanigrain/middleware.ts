import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasCookie = !!req.cookies.get('sg_session')?.value;

  // La ruta raíz siempre responde 200: sin sesión muestra el acceso integrado
  if (pathname === '/') return NextResponse.next();

  const isPublic = pathname === '/login' || pathname.startsWith('/api/auth/login') || pathname === '/favicon.ico'
    // Expediente digital (idea #4): enlace público por token, sin sesión
    || pathname.startsWith('/expediente/') || pathname.startsWith('/api/expediente/')
    // Disparador externo de respaldos: se autentica con x-cron-secret en la propia ruta
    || pathname.startsWith('/api/cron/')
    // Modo offline de campo: página de respaldo, manifest y service worker son públicos
    || pathname === '/offline' || pathname === '/manifest.webmanifest' || pathname === '/sw.js';
  const isStatic = pathname.startsWith('/_next') || pathname.startsWith('/images') || pathname.startsWith('/icons');
  if (isStatic || isPublic) return NextResponse.next();

  if (!hasCookie) {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  if (pathname === '/login') {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
