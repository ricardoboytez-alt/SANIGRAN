// SANIGRAIN MX — Triage visual de plagas por foto (idea #2: bot con visión)
// Recibe una foto (dataURL) y devuelve UNA clasificación preliminar a nivel de grupo,
// urgencia y contexto aparente. Guardrails: nunca especie con certeza, nunca dosis,
// nunca protocolos de aplicación. La identificación real corresponde a la inspección técnica.
import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';
import { db } from '@/lib/db';
import { requireSession, errorResponse } from '@/lib/auth';
import { rateLimit, clientIp, VISION_LIMIT } from '@/lib/ratelimit';
import { SAFETY_REMINDER } from '@/lib/safety';

const MAX_IMAGE_CHARS = 3_200_000; // ~2.4 MB en dataURL

const GROUPS = ['COLEOPTERA', 'LEPIDOPTERA', 'HONGOS', 'ACAROS', 'ROEDOR', 'SIN_EVIDENCIA', 'INDETERMINADO'] as const;
const LEVELS = ['ALTA', 'MEDIA', 'BAJA'] as const;

export type TriageResult = {
  pestGroup: (typeof GROUPS)[number];
  pestLabel: string;
  urgency: (typeof LEVELS)[number];
  confidence: (typeof LEVELS)[number];
  context: string;
  summary: string;
};

const SYSTEM = [
  'Actúas como módulo de TRIAGE PRELIMINAR de imágenes para SANIGRAIN MX (fumigación de granos almacenados y madera, México).',
  'Recibes una fotografía tomada por un usuario (vendedor o cliente) en una bodega, silo o almacén. Tu única función es ENRUTAR la demanda al equipo comercial: clasificar a nivel de GRUPO, estimar urgencia y describir el contexto aparente.',
  'Grupos permitidos (uno exacto): COLEOPTERA (gorgojos, carcomas, barrenadores — insectos de cuerpo duro/ovalado o agujeros de salida en madera), LEPIDOPTERA (palomillas, gusanos, telas o hielos), HONGOS (moho verdoso/negro/azul, calentamiento, humedad visible), ACAROS (ácaros, polvo viviente), ROEDOR (roedores, excretas, roído), SIN_EVIDENCIA (grano o almacén aparentemente sano), INDETERMINADO (foto borrosa o no evaluable).',
  'Reglas inviolables:',
  '1. NUNCA afirmes la especie ni el género exacto con certeza. Usa "probable", "compatible con", "indicios de". El triage NO es una identificación.',
  '2. NUNCA des dosis, productos químicos, concentraciones, tiempos de exposición ni ningún protocolo de aplicación o tratamiento. No digas "hay que fumigar con X".',
  '3. NUNCA garantices resultados ni declares el sitio seguro o contaminado: tu salida es preliminar y la confirma la inspección técnica.',
  '4. Si la foto no permite evaluar nada, usa INDETERMINADO con confidence BAJA.',
  '5. Urgencia: ALTA = evidencia clara y abundante de infestación activa (insectos vivos, telas extensas, moho extendido, grano visiblemente dañado); MEDIA = indicadores moderados o localizados; BAJA = sin evidencia o indeterminado.',
  '6. confidence expresa la confianza del PROPIO triage en su clasificación visual (ALTA/MEDIA/BAJA).',
  '7. pestLabel: máximo ~10 palabras, español mexicano, con "probable" (ej. "Probable Coleoptera en maíz almacenado a granel").',
  '8. context: producto aparente (maíz, trigo, sorgo, madera/astillas, tablas…), presentación aparente (a granel, ensacado, tarimas), condición aparente del almacén. Máximo ~25 palabras. No inventes datos que la foto no muestra.',
  '9. summary: 2 frases máximo (~50 palabras), orientado al vendedor: qué se observa y por qué la urgencia sugerida. Sin instrucciones operativas.',
  'Responde ÚNICAMENTE con JSON válido, sin markdown ni texto extra:',
  '{"pestGroup":"...","pestLabel":"...","urgency":"ALTA|MEDIA|BAJA","confidence":"ALTA|MEDIA|BAJA","context":"...","summary":"..."}',
  SAFETY_REMINDER,
].join('\n');

function clampTriage(raw: Record<string, unknown>): TriageResult {
  const g = String(raw.pestGroup ?? '').toUpperCase().trim();
  const group = (GROUPS as readonly string[]).includes(g) ? g : 'INDETERMINADO';
  const u = String(raw.urgency ?? '').toUpperCase().trim();
  const c = String(raw.confidence ?? '').toUpperCase().trim();
  return {
    pestGroup: group as TriageResult['pestGroup'],
    pestLabel: String(raw.pestLabel ?? 'Situación por evaluar en sitio').slice(0, 120),
    urgency: ((LEVELS as readonly string[]).includes(u) ? u : 'MEDIA') as TriageResult['urgency'],
    confidence: ((LEVELS as readonly string[]).includes(c) ? c : 'BAJA') as TriageResult['confidence'],
    context: String(raw.context ?? '').slice(0, 300),
    summary: String(raw.summary ?? '').slice(0, 600),
  };
}

function parseJsonLoose(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// POST /api/bot/vision — triage preliminar de foto (no crea pre-solicitud: pide confirmación)
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const rl = rateLimit(`vision:${clientIp(req)}:${session.uid}`, VISION_LIMIT.limit, VISION_LIMIT.windowMs);
    if (!rl.ok) {
      return NextResponse.json(
        { error: `Límite de análisis de fotos alcanzado. Espera ${Math.ceil(rl.retryAfterSec / 60)} minuto(s).` },
        { status: 429 },
      );
    }

    const { image, note } = await req.json().catch(() => ({ image: null, note: '' }));
    if (typeof image !== 'string' || !image.startsWith('data:image/')) {
      return NextResponse.json({ error: 'Se requiere una imagen válida (dataURL).' }, { status: 400 });
    }
    if (image.length > MAX_IMAGE_CHARS) {
      return NextResponse.json({ error: 'La foto es demasiado grande (máximo ~2.4 MB).' }, { status: 413 });
    }
    const noteText = typeof note === 'string' ? note.slice(0, 500) : '';

    // Bitácora del usuario (trazabilidad del triage)
    await db.chatMessage.create({
      data: { userId: session.uid, role: 'USER', content: `[foto para triage] ${noteText || '(sin nota)'}` },
    });

    let triage: TriageResult;
    try {
      const zai = await ZAI.create();
      const completion = await zai.chat.completions.createVision({
        model: 'glm-5.3-flash',
        messages: [
          { role: 'user', content: [
            { type: 'text', text: `${SYSTEM}\n\nNota del usuario (contexto declarado, no verificado): "${noteText || '(ninguna)'}"` },
            { type: 'image_url', image_url: { url: image } },
          ] },
        ],
        thinking: { type: 'disabled' },
      });
      const raw = completion.choices[0]?.message?.content ?? '';
      const parsed = parseJsonLoose(raw);
      if (!parsed) throw new Error('Respuesta del modelo no parseable');
      triage = clampTriage(parsed);
    } catch (err) {
      console.error('[BOT-VISION]', err instanceof Error ? err.message : err);
      return NextResponse.json(
        { error: 'El análisis visual no está disponible en este momento. Puedes describir la situación por texto o generar la pre-solicitud manualmente desde el módulo Pre-solicitudes.' },
        { status: 503 },
      );
    }

    const reply = [
      `Triage preliminar: **${triage.pestLabel}**. Urgencia sugerida: **${triage.urgency}** (confianza del triage: ${triage.confidence}).`,
      triage.context ? `Contexto aparente: ${triage.context}.` : '',
      'Esto NO es una identificación de especie ni una evaluación técnica: la confirmación corresponde a la inspección en sitio. Puedo generar una pre-solicitud para que el equipo comercial dé seguimiento.',
    ].filter(Boolean).join('\n\n');

    await db.chatMessage.create({
      data: { userId: session.uid, role: 'BOT', content: reply },
    });

    return NextResponse.json({ triage, reply });
  } catch (e) {
    return errorResponse(e);
  }
}
