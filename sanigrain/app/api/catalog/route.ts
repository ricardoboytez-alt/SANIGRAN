import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';

// GET /api/catalog — catálogos completos en una sola consulta (cotizador + páginas)
export async function GET() {
  try {
    await requireSession();
    const [products, pests, fumigants, tariffs, clients, settings] = await Promise.all([
      db.product.findMany({ where: { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
      db.pest.findMany({ where: { active: true }, orderBy: { commonName: 'asc' } }),
      db.fumigantProduct.findMany({ where: { active: true }, orderBy: { commercialName: 'asc' } }),
      db.tariff.findMany({ where: { active: true }, orderBy: { mode: 'asc' } }),
      db.client.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, razonSocial: true, rfc: true, phone: true, email: true, contact: true, address: true, city: true, state: true, zip: true } }),
      db.companySettings.findUnique({ where: { id: '1' } }),
    ]);
    return NextResponse.json({ products, pests, fumigants, tariffs, clients, settings });
  } catch (e) {
    return errorResponse(e);
  }
}
