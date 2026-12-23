import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';
import { profitability } from '@/lib/pricing';
import { cycleDisplay } from '@/lib/program';

// Agregados del dashboard — información real del sistema
export async function GET() {
  try {
    await requireSession();
    const quotes = await db.quote.findMany({
      select: {
        id: true, status: true, productCategory: true, facilityType: true, tons: true, m3: true,
        total: true, costOperative: true, costStaff: true, costMaterials: true, costLogistics: true,
        createdAt: true, userId: true, clientId: true, serviceType: true,
        user: { select: { name: true } },
        pests: { select: { commonName: true } },
        lots: { select: { productName: true }, take: 1 },
        client: { select: { name: true, createdAt: true } },
      },
    });

    const n = (arr: unknown[]) => arr.length;

    const by = (status: string) => quotes.filter((q) => q.status === status);
    const sentLike = quotes.filter((q) => ['ENVIADA', 'EN_SEGUIMIENTO', 'ACEPTADA', 'RECHAZADA', 'VENCIDA'].includes(q.status));

    const importe = (list: typeof quotes) => list.reduce((s, q) => s + q.total, 0);
    const tonsOf = (list: typeof quotes) => list.reduce((s, q) => s + q.tons, 0);

    // Serie mensual (últimos 6 meses)
    const months: { key: string; label: string }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: new Intl.DateTimeFormat('es-MX', { month: 'short' }).format(d) });
    }
    const monthly = months.map((m) => {
      const list = quotes.filter((q) => q.createdAt.toISOString().slice(0, 7) === m.key);
      return {
        month: m.label,
        toneladas: Math.round(tonsOf(list)),
        ingresos: Math.round(importe(list)),
        cotizaciones: n(list),
      };
    });

    const groupCount = <T,>(list: T[], key: (x: T) => string) => {
      const acc: Record<string, number> = {};
      for (const item of list) acc[key(item)] = (acc[key(item)] ?? 0) + 1;
      return Object.entries(acc).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    };

    const aceptadas = by('ACEPTADA');
    const conversion = sentLike.length > 0 ? (aceptadas.length / sentLike.length) * 100 : 0;

    const clientesNuevos = new Set(quotes.filter((q) => {
      const c = q.client.createdAt;
      const created = new Date(c);
      return created.getTime() > now.getTime() - 90 * 86400000;
    }).map((q) => q.clientId)).size;

    const pendientesEval = quotes.filter((q) => ['BORRADOR', 'ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION'].includes(q.status)).length;

    const profitabilityByRole = quotes.filter((q) => q.total > 0).map((q) => profitability(q));

    // —— Idea #5: ingresos recurrentes proyectados (contratos marco activos) ——
    const programs = await db.annualProgram.findMany({
      where: { status: 'ACTIVO' },
      include: {
        client: { select: { name: true } },
        cyclesList: { orderBy: { seq: 'asc' }, include: { draftQuote: { select: { folio: true } } } },
      },
    });
    const nowP = new Date();
    let recurringProjected = 0;
    let recurringCycles = 0; // re-aplicaciones pendientes en 12 meses
    const alerts: {
      programId: string; code: string; client: string; seq: number; dueDate: string;
      daysLeft: number; key: string; draftFolio: string | null;
    }[] = [];
    const buckets = new Map<string, number>(); // 'YYYY-MM' → ingreso proyectado
    for (let i = 0; i < 12; i++) {
      const d = new Date(nowP.getFullYear(), nowP.getMonth() + i, 1);
      buckets.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    for (const p of programs) {
      recurringProjected += p.totalCycles * p.lockedTotal;
      for (const c of p.cyclesList) {
        const disp = cycleDisplay(c, nowP);
        if (disp.key === 'APLICADO') continue;
        recurringCycles += 1;
        const key = c.dueDate.toISOString().slice(0, 7);
        if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + p.lockedTotal);
        if (disp.alert) {
          alerts.push({
            programId: p.id, code: p.code, client: p.client.name, seq: c.seq,
            dueDate: c.dueDate.toISOString(), daysLeft: disp.daysLeft, key: disp.key,
            draftFolio: c.draftQuote?.folio ?? null,
          });
        }
      }
    }
    alerts.sort((a, b) => a.daysLeft - b.daysLeft);
    const recurringMonthly = Array.from(buckets.entries()).map(([key, value]) => {
      const d = new Date(`${key}-01T00:00:00`);
      return { month: new Intl.DateTimeFormat('es-MX', { month: 'short' }).format(d), proyectado: Math.round(value) };
    });

    return NextResponse.json({
      kpis: {
        elaboradas: n(quotes),
        enviadas: n(sentLike.filter((q) => ['ENVIADA', 'EN_SEGUIMIENTO'].includes(q.status))),
        aceptadas: n(aceptadas),
        rechazadas: n(by('RECHAZADA')),
        tonCotizadas: Math.round(tonsOf(quotes)),
        tonContratadas: Math.round(tonsOf(aceptadas)),
        importeCotizado: Math.round(importe(quotes)),
        importeVendido: Math.round(importe(aceptadas)),
        ticketPromedio: aceptadas.length ? Math.round(importe(aceptadas) / aceptadas.length) : 0,
        conversion: Math.round(conversion * 10) / 10,
        clientesNuevos,
        pendientesEval,
        margenPromedio: profitabilityByRole.length ? Math.round((profitabilityByRole.reduce((s, p) => s + p.margin, 0) / profitabilityByRole.length) * 10) / 10 : 0,
        programasActivos: programs.length,
        recurringProjected: Math.round(recurringProjected),
        recurringCycles,
        recurringAlerts: alerts.length,
      },
      alerts: alerts.slice(0, 6),
      recurringMonthly,
      monthly,
      porGrano: groupCount(quotes.filter((q) => q.productCategory === 'GRANO'), (q) => q.lots?.[0]?.productName ?? 'Grano'),
      porCategoria: groupCount(quotes, (q) => q.productCategory),
      porInstalacion: groupCount(quotes, (q) => q.facilityType ?? 'Sin especificar'),
      porEstado: groupCount(quotes, (q) => q.status),
      porVendedor: groupCount(quotes, (q) => q.user.name),
      plagasTop: groupCount(quotes.flatMap((q) => q.pests.map((p) => p.commonName)), (name) => name).slice(0, 7),
      servicios: groupCount(quotes, (q) => q.serviceType ?? 'Sin especificar'),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
