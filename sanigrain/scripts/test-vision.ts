// Prueba directa del análisis visual del SDK (mismo método que /api/bot/vision)
import fs from 'fs';
import ZAI from 'z-ai-web-dev-sdk';

async function main() {
  const buf = fs.readFileSync('/tmp/plaga-test2.jpg');
  const dataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
  const zai = await ZAI.create();
  const completion = await zai.chat.completions.createVision({
    model: 'glm-5.3-flash',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Evalúa la foto de una bodega de granos. Responde SOLO JSON: {"group":"COLEOPTERA|LEPIDOPTERA|HONGOS|ACAROS|ROEDOR|SIN_EVIDENCIA|INDETERMINADO","urgency":"ALTA|MEDIA|BAJA","note":"una frase"}' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
    thinking: { type: 'disabled' },
  });
  console.log('RAW:', completion.choices[0]?.message?.content?.slice(0, 600));
}

main().catch((e) => {
  console.error('ERR:', e instanceof Error ? e.message : e);
  process.exit(1);
});
