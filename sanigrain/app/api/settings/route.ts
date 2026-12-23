import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, requireRole, errorResponse } from '@/lib/auth';

// GET /api/settings
export async function GET() {
  try {
    await requireSession();
    const settings = await db.companySettings.findUnique({ where: { id: '1' } });
    return NextResponse.json({ settings });
  } catch (e) {
    return errorResponse(e);
  }
}

// PATCH /api/settings
export async function PATCH(req: NextRequest) {
  try {
    await requireRole('ADMIN');
    const b = await req.json();
    const data: Record<string, unknown> = {};
    for (const key of ['nombreComercial', 'razonSocial', 'rfc', 'domicilio', 'phone', 'email', 'web', 'bankData', 'terms', 'pdfIntro', 'signatureName', 'signatureTitle', 'responsibleTechnical']) {
      if (b[key] !== undefined) data[key] = b[key];
    }
    if (b.validityDays != null) data.validityDays = Number(b.validityDays);
    if (b.ivaRate != null) data.ivaRate = Number(b.ivaRate);
    const settings = await db.companySettings.upsert({
      where: { id: '1' },
      update: data,
      create: { id: '1', nombreComercial: String(b.nombreComercial || 'SANIGRAIN MX'), ...data },
    });
    return NextResponse.json({ settings });
  } catch (e) {
    return errorResponse(e);
  }
}
