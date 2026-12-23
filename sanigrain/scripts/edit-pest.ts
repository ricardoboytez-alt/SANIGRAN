// Edita la foto base añadiendo evidencia de plaga (SDK images.generations.edit)
import fs from 'fs';
import ZAI from 'z-ai-web-dev-sdk';

async function main() {
  const buf = fs.readFileSync('/tmp/plaga-test.jpg');
  const dataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
  const zai = await ZAI.create();
  const res = await zai.images.generations.edit({
    prompt:
      'Add heavy pest infestation to this corn photo: many small dark brown weevil beetles clearly visible crawling on the corn kernels and on the ground, several kernels with round bore holes, fine white webbing and powdery frass dust between the grains, keep the composition and lighting identical, documentary evidence photo style',
    image: dataUrl,
    size: '1152x864',
  });
  const b64 = res.data?.[0]?.base64;
  if (!b64) throw new Error('sin imagen de respuesta');
  fs.writeFileSync('/tmp/plaga-test2.jpg', Buffer.from(b64, 'base64'));
  console.log('saved /tmp/plaga-test2.jpg');
}

main().catch((e) => {
  console.error('ERR:', e instanceof Error ? e.message : e);
  process.exit(1);
});
