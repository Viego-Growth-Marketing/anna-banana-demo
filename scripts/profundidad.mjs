// Genera el mapa de profundidad de cada foto (qué está cerca y qué lejos) para
// poder entrar en el cuadro. Solo calcula los que faltan.
import { readdir, access, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ORIGEN = 'src/assets/obras';
const DESTINO = 'src/assets/profundidad';
const LADO = 384;

await mkdir(DESTINO, { recursive: true });
const fotos = (await readdir(ORIGEN)).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f));
const existe = (f) => access(f).then(() => true, () => false);
const faltan = [];
for (const f of fotos) {
  const salida = path.join(DESTINO, f.replace(/\.\w+$/, '.png'));
  if (!(await existe(salida))) faltan.push([f, salida]);
}
if (!faltan.length) {
  console.log(`profundidad: ${fotos.length} al día`);
  process.exit(0);
}

const { pipeline, RawImage } = await import('@huggingface/transformers');
const estima = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { dtype: 'q8' });
for (const [f, salida] of faltan) {
  const { data, info } = await sharp(path.join(ORIGEN, f)).rotate().removeAlpha().resize(518, 518, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  const { depth } = await estima(new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3));
  // Suavizado: las pinceladas de una misma zona viajan juntas en vez de deshilacharse.
  await sharp(Buffer.from(depth.data), { raw: { width: depth.width, height: depth.height, channels: 1 } })
    .resize(LADO, LADO, { fit: 'inside' }).blur(1.2).normalise().png({ compressionLevel: 9 }).toFile(salida);
  console.log('profundidad:', f);
}
