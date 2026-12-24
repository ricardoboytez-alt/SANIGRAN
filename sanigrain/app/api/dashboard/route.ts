import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';
import { profitability } from '@/lib/pricing';
import { cycleDisplay } from '@/lib/program';
import { STATUS_META } from '@/lib/constants';

// Etapas del pipeline comercial en orden de proceso de venta
const PIPELINE_ORDER = [
  'BORRADOR', 'ESTIMACION_PRELIMINAR', 'PENDIENTE_INSPECCION', 'PENDIENTE_VALIDACION',
  'ENVIADA', 'EN_SEGUIMIENTO', 'ACEPTADA', 'RECHAZADA', 'VENCIDA',
] as const;

// Agregados del dashboard — información real del sistema
export async function GET() {
  try {
    await requireSession();
    const quotes = await db.quote.findMany({
      select: {
        id: true, folio: true, status: true, productCategory: true, facilityType: true, tons: true, m3: true,
        total: true, costOperative: true, costStaff: true, costMaterials: true, costLogistics: true,
        createdAt: true, updatedAt: true, validUntil: true, userId: true, clientId: true, serviceType: true,
        user: { select: { id: true, name: true } },
        pests: { select: { commonName: true } },
        lots: { select: { productName: true }, take: 1 },
        client: { select: { id: true, name: true, createdAt: true } },
        followUps: { select: { date: true }, orderBy: { date: 'desc' }, take: 1 },
      },
    });
    const preNuevas = await db.preRequest.findMany({
      where: { status: 'NUEVA' },
      select: { id: true, code: true, pestLabel: true, urgency: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
      take: 20,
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

    // —— Dashboard avanzado (FASE 5): embudo por etapa con importes ——
    const pipeline = PIPELINE_ORDER.map((st) => {
      const list = quotes.filter((q) => q.status === st);
      return {
        stage: st,
        label: STATUS_META[st]?.label ?? st,
        count: list.length,
        importe: Math.round(importe(list)),
      };
    });

    // —— Rendimiento por vendedor ——
    const vMap = new Map<string, { name: string; elaboradas: number; aceptadas: number; cotizado: number; vendido: number; tons: number }>();
    for (const q of quotes) {
      const v = vMap.get(q.userId) ?? { name: q.user.name, elaboradas: 0, aceptadas: 0, cotizado: 0, vendido: 0, tons: 0 };
      v.elaboradas += 1;
      v.cotizado += q.total;
      v.tons += q.tons;
      if (q.status === 'ACEPTADA') { v.aceptadas += 1; v.vendido += q.total; }
      vMap.set(q.userId, v);
    }
    const vendedores = Array.from(vMap.values())
      .map((v) => ({
        ...v,
        cotizado: Math.round(v.cotizado), vendido: Math.round(v.vendido), tons: Math.round(v.tons),
        conversion: v.elaboradas ? Math.round((v.aceptadas / v.elaboradas) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.vendido - a.vendido || b.cotizado - a.cotizado);

    // —— Top clientes por importe vendido ——
    const cMap = new Map<string, { name: string; cotizaciones: number; vendido: number; ultima: Date }>();
    for (const q of quotes) {
      const c = cMap.get(q.clientId) ?? { name: q.client.name, cotizaciones: 0, vendido: 0, ultima: q.createdAt };
      c.cotizaciones += 1;
      if (q.status === 'ACEPTADA') c.vendido += q.total;
      if (q.createdAt > c.ultima) c.ultima = q.createdAt;
      cMap.set(q.clientId, c);
    }
    const clientesTop = Array.from(cMap.values())
      .map((c) => ({ name: c.name, cotizaciones: c.cotizaciones, vendido: Math.round(c.vendido), ultima: c.ultima.toISOString() }))
      .sort((a, b) => b.vendido - a.vendido || b.cotizaciones - a.cotizaciones)
      .slice(0, 8);

    // —— Alertas operativas: seguimiento atrasado, propuestas por vencer, validaciones y pre-solicitudes ——
    const ops: { tipo: string; folio: string; titulo: string; detalle: string; dias: number; href: string; severidad: 'alta' | 'media' }[] = [];
    const DAY = 86400000;
    for (const q of quotes) {
      if (['ENVIADA', 'EN_SEGUIMIENTO'].includes(q.status)) {
        const diasSinActividad = Math.floor((now.getTime() - (q.followUps[0]?.date ?? q.updatedAt).getTime()) / DAY);
        if (diasSinActividad >= 7) {
          ops.push({ tipo: 'SEGUIMIENTO', folio: q.folio, titulo: q.client.name, detalle: diasSinActividad >= 14 ? 'sin actividad más de 2 semanas' : 'sin actividad reciente', dias: diasSinActividad, href: `/historial?q=${q.folio}`, severidad: diasSinActividad >= 14 ? 'alta' : 'media' });
        }
        if (q.validUntil) {
          const diasVigencia = Math.floor((q.validUntil.getTime() - now.getTime()) / DAY);
          if (diasVigencia <= 5) {
            ops.push({ tipo: 'VIGENCIA', folio: q.folio, titulo: q.client.name, detalle: diasVigencia < 0 ? 'propuesta vencida' : 'propuesta por vencer', dias: diasVigencia, href: `/historial?q=${q.folio}`, severidad: diasVigencia < 0 ? 'alta' : 'media' });
          }
        }
      }
      if (q.status === 'PENDIENTE_VALIDACION') {
        const diasEspera = Math.floor((now.getTime() - q.createdAt.getTime()) / DAY);
        if (diasEspera >= 2) {
          ops.push({ tipo: 'VALIDACION', folio: q.folio, titulo: q.client.name, detalle: 'esperando validación técnica', dias: diasEspera, href: `/evaluaciones`, severidad: diasEspera >= 5 ? 'alta' : 'media' });
        }
      }
    }
    for (const p of preNuevas) {
      const dias = Math.floor((now.getTime() - p.createdAt.getTime()) / DAY);
      ops.push({ tipo: 'PRE', folio: p.code, titulo: p.pestLabel, detalle: `pre-solicitud sin contactar · urgencia ${p.urgency}`, dias, href: `/presolicitudes`, severidad: p.urgency === 'ALTA' ? 'alta' : 'media' });
    }
    const sevRank = { alta: 0, media: 1 } as const;
    ops.sort((a, b) => sevRank[a.severidad] - sevRank[b.severidad] || b.dias - a.dias);

    // —— Edad promedio del pipeline abierto por estado ——
    const edadPipeline = PIPELINE_ORDER.filter((st) => !['ACEPTADA', 'RECHAZADA', 'VENCIDA'].includes(st)).map((st) => {
      const list = quotes.filter((q) => q.status === st);
      const dias = list.length ? list.reduce((s, q) => s + (now.getTime() - q.createdAt.getTime()) / DAY, 0) / list.length : 0;
      return { stage: st, label: STATUS_META[st]?.label ?? st, count: list.length, diasPromedio: Math.round(dias) };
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
      pipeline,
      vendedores,
      clientesTop,
      operativas: ops.slice(0, 8),
      edadPipeline,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
