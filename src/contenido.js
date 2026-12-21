// Lee lo que se edita desde /admin. Si falta un dato, la obra se omite o el
// bloque no sale: una ficha a medias nunca rompe la página.
const fichas = import.meta.glob('./content/obras/*.json', { eager: true, import: 'default' });
const salas = import.meta.glob('./content/exposiciones/*.json', { eager: true, import: 'default' });
const partes = import.meta.glob('./content/ajustes/*.json', { eager: true, import: 'default' });
const fotos = import.meta.glob('./assets/obras/*.{jpg,jpeg,png,webp,avif}', { eager: true, import: 'default' });
const mapas = import.meta.glob('./assets/profundidad/*.png', { eager: true, import: 'default' });

const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const enlace = (v) => (/^https:\/\//.test(texto(v)) ? texto(v) : '');
// El audio de una ficha es el archivo que se subió (audios/archivos); la web sirve su versión
// preparada (audios/optimiza.mjs), desde donde diga PUBLIC_AUDIOS o desde la propia web.
const AUDIOS = (import.meta.env.PUBLIC_AUDIOS || `${import.meta.env.BASE_URL.replace(/\/$/, '')}/audios`).replace(/\/$/, '');
const audio = (v) => {
  const archivo = /^\/audios\/archivos\/([^/]+)\.\w+$/.exec(texto(v))?.[1];
  return archivo ? `${AUDIOS}/${encodeURIComponent(archivo)}.m4a` : enlace(v);
};
const nombre = (archivo) => archivo.split('/').pop().replace(/\.json$/, '');
const porOrden = (a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo, 'es');
const lista = (v, campos) =>
  (Array.isArray(v) ? v : []).map((x) => Object.fromEntries(campos.map((c) => [c, texto(x?.[c])]))).filter((x) => x[campos[0]]);
// Cada foto viaja con su mapa de profundidad (lo genera scripts/profundidad.mjs).
const foto = (ruta) => {
  const clave = `./${texto(ruta).replace(/^\/?src\//, '')}`;
  const imagen = fotos[clave];
  const mapa = mapas[clave.replace('/obras/', '/profundidad/').replace(/\.\w+$/, '.png')];
  return imagen && { imagen, prof: mapa?.src ?? '' };
};
const ESTADOS = ['Disponible', 'Reservada', 'Vendida'];

// La obra es el catálogo de Anna. Cada pieza puede, además, colgar en una exposición,
// salir en «Obra» de la portada, estar a la venta o haber sido un encargo.
export const obras = Object.entries(fichas)
  .map(([archivo, o]) => ({
    id: nombre(archivo).replace(/^\d+-/, ''),
    titulo: texto(o.titulo),
    orden: Number(o.order) || 0,
    ...foto(o.imagen),
    audio: audio(o.audio),
    estado: ESTADOS.includes(o.estado) ? o.estado : '',
    exposicion: texto(o.exposicion),
    destacada: o.destacada === true,
    encargo: o.encargo === true,
    dicho: texto(o.texto),
    tecnica: texto(o.tecnica),
    medidas: texto(o.medidas),
    precio: texto(o.precio),
    visible: o.visible !== false,
  }))
  .filter((o) => o.visible && o.titulo && o.imagen)
  .sort(porOrden);

export const seleccion = obras.filter((o) => o.destacada);
export const enVenta = obras.filter((o) => o.estado === 'Disponible');
export const encargados = obras.filter((o) => o.encargo);

// Cada exposición es una sala propia, con su página. Sin obras, no se enseña.
export const exposiciones = Object.entries(salas)
  .map(([archivo, e]) => {
    const id = nombre(archivo);
    const suyas = obras.filter((o) => o.exposicion === id);
    return {
      id,
      titulo: texto(e.titulo),
      orden: Number(e.order) || 0,
      lugar: texto(e.lugar),
      texto: texto(e.texto),
      audio: audio(e.audio),
      portada: foto(e.portada) ?? suyas[0],
      obras: suyas,
      visible: e.visible !== false,
    };
  })
  .filter((e) => e.visible && e.titulo && e.obras.length)
  .sort(porOrden);

// Los textos de cada sección, cada uno en su ficha. Lo que Anna deje vacío usa el texto de siempre.
const a = Object.fromEntries(Object.entries(partes).map(([archivo, v]) => [nombre(archivo), v ?? {}]));
const parte = (n, porDefecto) => {
  const v = a[n] ?? {};
  return { visible: v.visible !== false, ...Object.fromEntries(Object.entries(porDefecto).map(([k, d]) => [k, texto(v[k]) || d])) };
};
export const sitio = {
  seo: parte('seo', { titulo: 'Anna Banana', descripcion: '' }),
  portada: { ...parte('portada', { lema: '', pista: 'Desliza' }), ...foto(a.portada?.imagen) },
  artista: parte('artista', { sobre: 'La artista', titulo: '', texto: '' }),
  obra: parte('obra', { titulo: 'Obra' }),
  proceso: { ...parte('proceso', { sobre: 'Proceso', titulo: '' }), ...foto(a.proceso?.imagen), fases: lista(a.proceso?.fases, ['titulo', 'texto']) },
  venta: parte('venta', { sobre: 'Obra disponible', titulo: 'Para tu casa', texto: '', boton: 'Avísame de obra nueva' }),
  encargos: {
    ...parte('encargos', { sobre: 'Encargos', titulo: 'Una obra para ti', texto: '', estado: '', boton: 'Contárselo a Anna', pasos_titulo: 'Cómo funciona' }),
    preguntas: (Array.isArray(a.encargos?.preguntas) ? a.encargos.preguntas : [])
      .map((p) => ({ titulo: texto(p?.titulo), opciones: (Array.isArray(p?.opciones) ? p.opciones : []).map(texto).filter(Boolean) }))
      .filter((p) => p.titulo && p.opciones.length),
    pasos: lista(a.encargos?.pasos, ['titulo', 'texto']),
  },
  estudio: { ...parte('estudio', { sobre: 'El estudio', direccion: '', nota: '', boton: 'Pedir cita' }), prensa: lista(a.estudio?.prensa, ['medio', 'titulo', 'url']).filter((p) => enlace(p.url)) },
  preguntas: { ...parte('preguntas', { sobre: 'Preguntas frecuentes' }), lista: lista(a.preguntas?.lista, ['pregunta', 'respuesta']) },
  contacto: {
    ...parte('contacto', { sobre: 'Contacto', titulo: 'Hablemos', texto: '', boton: 'Hablar con Anna' }),
    whatsapp: texto(a.contacto?.whatsapp).replace(/\D/g, ''),
    instagram: texto(a.contacto?.instagram).replace(/^@/, ''),
    tiktok: texto(a.contacto?.tiktok).replace(/^@/, ''),
  },
};
export const wa = sitio.contacto.whatsapp && `https://wa.me/${sitio.contacto.whatsapp}`;
export const mensaje = (t) => `${wa}?text=${encodeURIComponent(t)}`;
