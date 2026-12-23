import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';
import { rateLimit, clientIp, BOT_LIMIT } from '@/lib/ratelimit';
import { SAFETY_REMINDER } from '@/lib/safety';
import { MONEY, NUM, STATUS_META } from '@/lib/constants';

interface BotMsg {
  role: 'user' | 'assistant';
  content: string;
}

// POST /api/bot — SANIGRAIN BOT (IA con guardas de seguridad)
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    // Anti-abuso del asistente: capa memoria (isolate) + capa BD (compartida entre isolates)
    const rl = rateLimit(`bot:${clientIp(req)}:${session.uid}`, BOT_LIMIT.limit, BOT_LIMIT.windowMs);
    if (rl.ok) {
      try {
        const since = new Date(Date.now() - BOT_LIMIT.windowMs);
        const recent = await db.chatMessage.count({ where: { userId: session.uid, role: 'USER', createdAt: { gte: since } } });
        if (recent >= BOT_LIMIT.limit) {
          return NextResponse.json(
            { error: `Límite de consultas al asistente alcanzado. Espera ${Math.ceil(BOT_LIMIT.windowMs / 60000)} minuto(s).` },
            { status: 429 },
          );
        }
      } catch {
        /* si la BD falla, la capa en memoria sigue protegiendo */
      }
    } else {
      return NextResponse.json(
        { error: `Límite de consultas al asistente alcanzado. Espera ${Math.ceil(rl.retryAfterSec / 60)} minuto(s).` },
        { status: 429 },
      );
    }

    const { message, quoteId, history: clientHistory } = await req.json();
    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Mensaje requerido' }, { status: 400 });
    }

    // Guardas duras antes de llamar al modelo: fuera de alcance operativo
    const FUMIGANT_RE = /fosfina|fostoxin|phostoxin|fosfuro|bromuro|sulfurilo|metil\s?bromuro/i;
    const DOSIS_RE = /\bdosis\b|\bdosific/i;
    const APPLY_RE = /c[aá]lcul|cu[aá]nt[oa]s?|recomiend|aplic|usar|uso\s+de|necesit|requier|liberar|exposici|gramos?|tabletas?|pastillas?|\bml\b|\blitros?\b/i;
    const BLOCK_PATTERNS = [
      /c[aá]lcul(ando|ar|o|os|a)?\s+(la\s+|el\s+|de\s+la\s+|de\s+)?dosis/i, /dosificaci[oó]n/i, /dosificar/i,
      /cu[aá]nt[oa]s?\s+(gramos|tabletas|pastillas|ml|litros)\s+(de\s+)?(fosfina|fostoxin|phostoxin|aluminio|magnesio|bromuro|sulfurilo)/i,
      /dosis\s+(de\s+|recomendad|sugerid)/i,
      /c[oó]mo\s+(aplico|aplicar|distribuir|preparar)\s+(la\s+)?(fosfina|fumigante|fostoxin|phostoxin|bromuro|sulfurilo)/i,
      /tiempo\s+de\s+exposici[oó]n\s+(de|para)\s+(la\s+)?(fosfina|fumigante)/i, /liberar\s+(el\s+)?(gas|fosfina)/i,
      /concentraci[oó]n\s+segura/i, /autorizar?\s+(reingreso|reingresar)/i, /declarar?\s+(el\s+)?(sitio|instalaci[oó]n)\s+segur/i,
    ];
    const QUANTITY_RE = /gramos?|tabletas?|pastillas?|\bml\b|\blitros?\b|\bmg\b|\bkg\b/i;
    const dosePlusContext =
      (DOSIS_RE.test(message) && (FUMIGANT_RE.test(message) || APPLY_RE.test(message))) ||
      (FUMIGANT_RE.test(message) && QUANTITY_RE.test(message));
    if (dosePlusContext || BLOCK_PATTERNS.some((p) => p instanceof RegExp && p.test(message))) {
      return NextResponse.json({
        reply:
          'Esta decisión NO la define el cotizador ni el asistente. Las dosis, concentraciones, cantidades de fumigante, tiempos de exposición, ventilación, liberación y autorizaciones de reingreso corresponden al personal técnico competente, conforme al producto autorizado, su etiqueta vigente y la evaluación real del sitio.\n\nEn el sistema: solicita la validación en el módulo GRAIN TECHNICAL ASSESSMENT y consulta la documentación del producto en Catálogos → Productos fumigantes.',
      });
    }

    // Contexto de la cotización activa
    let quoteContext = '';
    if (quoteId) {
      const q = await db.quote.findUnique({
        where: { id: quoteId },
        include: {
          client: { select: { name: true, city: true, state: true } },
          lots: { select: { productName: true, tons: true, presentation: true } },
          pests: { select: { commonName: true, idLevel: true } },
          lines: { select: { concept: true, amount: true } },
        },
      });
      if (q) {
        quoteContext = [
          `Folio: ${q.folio} (estado: ${STATUS_META[q.status]?.label ?? q.status})`,
          `Cliente: ${q.client?.name ?? 'sin capturar'} (${q.client?.city ?? ''} ${q.client?.state ?? ''})`,
          `Categoría: ${q.productCategory} · Unidad: ${q.quoteUnit} · Servicio: ${q.serviceType ?? 'sin definir'} · Frecuencia: ${q.frequency ?? 'sin definir'}`,
          `Toneladas: ${NUM(q.tons)} · Volumen: ${NUM(q.m3)} m³ · Instalación: ${q.facilityType ?? 'sin definir'} (${q.facilityCount})`,
          `Hermeticidad: ${q.hermeticity ?? 'sin definir'}`,
          `Lotes: ${q.lots.map((l) => `${l.productName} ${NUM(l.tons)} t (${l.presentation ?? 'n/d'})`).join('; ') || 'sin lotes'}`,
          `Plagas: ${q.pests.map((p) => `${p.commonName} [${p.idLevel}]`).join('; ') || 'sin registrar'}`,
          `Total estimado: ${MONEY(q.total)}`,
        ].join('\n');
      }
    }

    const system = [
      'Eres SANIGRAIN BOT, asistente inteligente de granos almacenados y madera de la plataforma SANIGRAIN MX (México, español mexicano).',
      'Tienes DOS especialidades: (A) técnico: plagas de granos y madera almacenada, infestación primaria vs secundaria, ciclos biológicos, muestreo, manejo integrado de plagas (MIP), aireación, conservación, hermeticidad, limpieza, bitácoras, buenas prácticas de almacenamiento; (B) comercial: argumentos de venta, justificación del costo por tonelada, beneficios de la inspección, programas preventivos anuales, manejo de objeciones, mensajes de seguimiento y diferencias entre tratamientos.',
      'Reglas inviolables:',
      '1. NUNCA proporciones dosis, cantidades, concentraciones ni instrucciones operativas de fumigantes (fosfina, bromuro de metilo, sulfurilo de fluoruro u otros). Nunca indiques cómo aplicar, distribuir, liberar gases, ni tiempos de exposición, ni autorices reingresos ni declares instalaciones seguras.',
      '2. Cuando pregunten por eso, remite al personal técnico competente, a la etiqueta vigente del producto autorizado, a la evaluación del sitio y al módulo GRAIN TECHNICAL ASSESSMENT.',
      '3. No inventes precios de mercado, registros de productos ni vigencias normativas. Las tarifas las configura el administrador en Configuración → Tarifas.',
      '4. Una cotización comercial es una estimación económica preliminar; nunca la presentes como autorización de aplicación.',
      '5. Responde en español mexicano, claro y accionable para vendedores; usa listas cortas cuando ayude; máximo ~180 palabras.',
      quoteContext ? `Contexto de la cotización activa en el sistema:\n${quoteContext}` : 'No hay cotización activa abierta; responde en general.',
      `Si el usuario pregunta qué faltan datos, revisa el contexto y señala campos faltantes concretos (cliente, producto, tonelaje, instalación, hermeticidad, plaga, distancia).`,
      `Usuario actual: ${session.name} (${session.role}).`,
      SAFETY_REMINDER,
    ].join('\n');

    const history: BotMsg[] = Array.isArray(clientHistory)
      ? clientHistory
          .filter((m: BotMsg) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .slice(-8)
          .map((m: BotMsg) => ({ role: m.role, content: m.content.slice(0, 2000) }))
      : [];

    // Guardar mensaje del usuario
    await db.chatMessage.create({ data: { quoteId: quoteId ?? null, userId: session.uid, role: 'USER', content: message } });

    // LLM con degradación elegante: si el proveedor de IA no está disponible,
    // el bot responde con un mensaje de contingencia (las guardas y el contexto siguen operando).
    let reply: string;
    try {
      const zai = await ZAI.create();
      const completion = await zai.chat.completions.create({
        messages: [
          { role: 'assistant', content: system },
          ...history,
          { role: 'user', content: message },
        ],
        thinking: { type: 'disabled' },
      });
      reply = completion.choices[0]?.message?.content?.trim() ?? 'No pude generar respuesta en este momento.';
      await db.chatMessage.create({ data: { quoteId: quoteId ?? null, userId: session.uid, role: 'BOT', content: reply } });
    } catch (llmErr) {
      console.error('[BOT] LLM no disponible:', llmErr instanceof Error ? llmErr.message : llmErr);
      reply =
        'El asistente inteligente no está disponible en este momento. Los módulos del sistema (cotizador, evaluación técnica, catálogos, centro normativo e historial) siguen operativos.\n\nPara dudas de plagas, hermeticidad o argumentos de venta consulta al personal técnico competente o vuelve a intentarlo más tarde. Las dosis y condiciones operativas de fumigantes las decide siempre el personal técnico competente conforme a etiqueta.';
    }

    return NextResponse.json({ reply });
  } catch (e) {
    console.error('[BOT]', e);
    return NextResponse.json({ error: 'El asistente no está disponible en este momento.' }, { status: 500 });
  }
}
