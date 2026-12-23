import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole, errorResponse, HttpError } from '@/lib/auth';

type Rec = Record<string, unknown>;
const nstr = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const numOrNull = (v: unknown) => {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const VALID_TYPES = ['products', 'pests', 'fumigants'];

function productData(b: Rec) {
  return {
    name: String(b.name || ''),
    category: String(b.category || 'GRANO'),
    variety: nstr(b.variety),
    densityKgM3: numOrNull(b.densityKgM3),
    notes: nstr(b.notes),
  };
}
function pestData(b: Rec) {
  return {
    commonName: String(b.commonName || ''),
    scientificName: nstr(b.scientificName),
    category: String(b.category || 'GRANO'),
    primary: b.primary === true,
    description: nstr(b.description),
  };
}
function fumigantData(b: Rec) {
  return {
    commercialName: String(b.commercialName || ''),
    manufacturer: nstr(b.manufacturer),
    activeIngredient: nstr(b.activeIngredient),
    formulation: nstr(b.formulation),
    presentation: nstr(b.presentation),
    registration: nstr(b.registration),
    authorizedUses: nstr(b.authorizedUses),
    authorizedGrains: nstr(b.authorizedGrains),
    targetPests: nstr(b.targetPests),
    labelDoc: nstr(b.labelDoc),
    safetySheet: nstr(b.safetySheet),
    hazardClass: nstr(b.hazardClass),
    restrictions: nstr(b.restrictions),
    expiry: nstr(b.expiry),
    lotCode: nstr(b.lotCode),
    docStatus: String(b.docStatus || 'PENDIENTE'),
    category: String(b.category || 'GRANO'),
    notes: nstr(b.notes),
  };
}

// POST /api/catalog/[type] — crear
export async function POST(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  try {
    await requireRole('ADMIN', 'VENDEDOR');
    const { type } = await params;
    if (!VALID_TYPES.includes(type)) throw new HttpError(400, 'Tipo de catálogo inválido');
    const b = await req.json();
    if (type === 'products') return NextResponse.json({ item: await db.product.create({ data: productData(b) }) });
    if (type === 'pests') return NextResponse.json({ item: await db.pest.create({ data: pestData(b) }) });
    return NextResponse.json({ item: await db.fumigantProduct.create({ data: fumigantData(b) }) });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/catalog/[type]?id= — editar (admin)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  try {
    await requireRole('ADMIN');
    const { type } = await params;
    if (!VALID_TYPES.includes(type)) throw new HttpError(400, 'Tipo de catálogo inválido');
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Falta id');
    const b = await req.json();
    if (type === 'products') return NextResponse.json({ item: await db.product.update({ where: { id }, data: productData(b) }) });
    if (type === 'pests') return NextResponse.json({ item: await db.pest.update({ where: { id }, data: pestData(b) }) });
    return NextResponse.json({ item: await db.fumigantProduct.update({ where: { id }, data: fumigantData(b) }) });
  } catch (e) {
    return errorResponse(e);
  }
}

// DELETE /api/catalog/[type]?id= — desactivar
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  try {
    await requireRole('ADMIN');
    const { type } = await params;
    if (!VALID_TYPES.includes(type)) throw new HttpError(400, 'Tipo de catálogo inválido');
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Falta id');
    if (type === 'products') await db.product.update({ where: { id }, data: { active: false } });
    else if (type === 'pests') await db.pest.update({ where: { id }, data: { active: false } });
    else await db.fumigantProduct.update({ where: { id }, data: { active: false } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
