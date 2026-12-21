// Los audios de la audioguía, servidos desde Cloudflare. Los coge de la web (carpeta /audios,
// donde los deja cada publicación) y los guarda en su caché: así los visitantes no gastan el
// tráfico del alojamiento de la web y un audio nuevo sale solo, sin publicar nada aquí.
// Responde por trozos (Range), que Safari en iPhone exige para reproducir y para saltar.
export default {
  async fetch(peticion, env, ctx) {
    if (!['GET', 'HEAD'].includes(peticion.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    const archivo = /^\/([^/]+\.m4a)$/.exec(new URL(peticion.url).pathname)?.[1];
    if (!archivo) return new Response('No encontrado', { status: 404 });
    const origen = new Request(`${env.ORIGEN}/${archivo}`);
    let entero = await caches.default.match(origen);
    const guardado = !!entero;
    if (!entero) {
      const r = await fetch(origen);
      if (!r.ok) return new Response('No encontrado', { status: 404 });
      entero = new Response(r.body, { headers: { 'Content-Type': 'audio/mp4', 'Content-Length': r.headers.get('Content-Length') ?? '', 'Cache-Control': 'public, max-age=86400' } });
      ctx.waitUntil(caches.default.put(origen, entero.clone()));
    }
    const cabeceras = new Headers({ 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=3600', 'X-Cache': guardado ? 'HIT' : 'MISS' });
    const trozo = /^bytes=(\d*)-(\d*)$/.exec(peticion.headers.get('Range') ?? '');
    const datos = await entero.arrayBuffer();
    const total = datos.byteLength;
    if (!trozo || (!trozo[1] && !trozo[2])) {
      cabeceras.set('Content-Length', String(total));
      return new Response(peticion.method === 'HEAD' ? null : datos, { headers: cabeceras });
    }
    const desde = trozo[1] ? +trozo[1] : Math.max(0, total - +trozo[2]);
    const hasta = trozo[1] && trozo[2] ? Math.min(+trozo[2], total - 1) : total - 1;
    if (desde > hasta) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    cabeceras.set('Content-Range', `bytes ${desde}-${hasta}/${total}`);
    cabeceras.set('Content-Length', String(hasta - desde + 1));
    return new Response(peticion.method === 'HEAD' ? null : datos.slice(desde, hasta + 1), { status: 206, headers: cabeceras });
  },
};
