// Sirve los audios de `publico/`. Lo único que añade a los archivos estáticos es responder por
// trozos (Range), que Safari en iPhone exige para reproducir y para saltar dentro del audio.
export default {
  async fetch(peticion, env) {
    if (!['GET', 'HEAD'].includes(peticion.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    const entero = await env.ASSETS.fetch(new Request(peticion.url));
    if (!entero.ok) return entero;
    const cabeceras = new Headers(entero.headers);
    cabeceras.set('Accept-Ranges', 'bytes');
    cabeceras.set('Cache-Control', 'public, max-age=86400');
    const trozo = /^bytes=(\d*)-(\d*)$/.exec(peticion.headers.get('Range') ?? '');
    if (!trozo || (!trozo[1] && !trozo[2])) return new Response(peticion.method === 'HEAD' ? null : entero.body, { headers: cabeceras });
    const datos = await entero.arrayBuffer();
    const total = datos.byteLength;
    const desde = trozo[1] ? +trozo[1] : Math.max(0, total - +trozo[2]);
    const hasta = trozo[1] && trozo[2] ? Math.min(+trozo[2], total - 1) : total - 1;
    if (desde > hasta) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    cabeceras.set('Content-Range', `bytes ${desde}-${hasta}/${total}`);
    cabeceras.set('Content-Length', String(hasta - desde + 1));
    return new Response(peticion.method === 'HEAD' ? null : datos.slice(desde, hasta + 1), { status: 206, headers: cabeceras });
  },
};
