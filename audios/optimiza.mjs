// Prepara los audios de la audioguía para publicarlos: de `archivos/` (lo que graba Ana) a `publico/`.
// Limpia graves y ruido, atenúa la cola de la sala entre frases, da presencia a la voz, iguala el
// volumen de todos (−16 LUFS, lo habitual en voz) y los deja en AAC mono. Solo hace los que faltan;
// con `--todo` los rehace. Necesita ffmpeg.
import * as cp from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';

const AQUI = new URL('.', import.meta.url).pathname;
const lufs = (archivo) => {
  const r = cp.spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', archivo, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const j = JSON.parse(r.stderr.slice(r.stderr.lastIndexOf('{'), r.stderr.lastIndexOf('}') + 1));
  return { i: +j.input_i, pico: +j.input_tp };
};
const todo = process.argv.includes('--todo');
for (const f of readdirSync(AQUI + 'archivos').filter((n) => /\.(mp3|m4a|wav|ogg|aac)$/i.test(n)).sort()) {
  const entra = AQUI + 'archivos/' + f;
  const sale = AQUI + 'publico/' + f.replace(/\.\w+$/, '.m4a');
  if (!todo && existsSync(sale)) continue;
  const antes = lufs(entra);
  const cadena = [
    'highpass=f=80', // fuera retumbes y golpes de micro
    `volume=${(-20 - antes.i).toFixed(1)}dB`, // todos al mismo punto de partida
    'afftdn=nr=6:nf=-50', // soplido de fondo, suave para no dejar voz metálica
    'agate=threshold=0.012:ratio=2:range=0.4:attack=5:release=300:knee=6', // la cola de la sala entre frases
    'equalizer=f=300:t=q:w=1.2:g=-2.5', // menos «caja»
    'equalizer=f=4200:t=q:w=1:g=2', // más presencia
    'acompressor=threshold=-22dB:ratio=3:attack=10:release=160', // voz pareja
    'loudnorm=I=-16:TP=-3:LRA=9',
    'alimiter=limit=0.67:level=false', // tope a −3,5 dB: al comprimir a AAC los picos suben y así no satura
  ].join(',');
  cp.execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', entra, '-vn', '-af', cadena, '-ac', '1', '-ar', '44100', '-c:a', 'aac_at', '-b:a', '64k', '-movflags', '+faststart', sale]);
  const despues = lufs(sale);
  console.log(`${f}: ${antes.i} → ${despues.i} LUFS, pico ${despues.pico} dBTP`);
}
