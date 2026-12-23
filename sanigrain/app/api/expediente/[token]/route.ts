// Expediente público por token (idea #4) — SIN autenticación
// Devuelve el payload seguro del expediente (jamás costos internos ni rentabilidad).
import { NextRequest, NextResponse } from 'next/server';
import { publicExpediente } from '@/lib/expediente';

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'localhost:3000';
  const proto = req.headers.get('x-forwarded-proto') ?? 'http';
  const data = await publicExpediente(token, `${proto}://${host}`);
  if (!data) return NextResponse.json({ error: 'Expediente no encontrado' }, { status: 404 });
  return NextResponse.json({ expediente: data });
}
