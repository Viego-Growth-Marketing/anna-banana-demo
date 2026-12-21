// Lee lo que se edita desde /admin. Si falta un dato, la obra se omite o el
// bloque no sale: una ficha a medias nunca rompe la página.
const fichas = import.meta.glob('./content/obras/*.json', { eager: true, import: 'default' });
const salas = import.meta.glob('./content/exposiciones/*.json', { eager: true, import: 'default' });
const fotos = import.meta.glob('./assets/obras/*.{jpg,jpeg,png,webp,avif}', { eager: true, import: 'default' });
const mapas = import.meta.glob('./assets/profundidad/*.png', { eager: true, import: 'default' });
import ajustes from './content/ajustes/sitio.json';

const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const enlace = (v) => (/^https:\/\//.test(texto(v)) ? texto(v) : '');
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
const SERIES = ['exposicion', 'disponible', 'encargo'];

export const obras = Object.entries(fichas)
  .map(([archivo, o]) => ({
    id: nombre(archivo).replace(/^\d+-/, ''),
    titulo: texto(o.titulo),
    orden: Number(o.order) || 0,
    ...foto(o.imagen),
    audio: enlace(o.audio),
    estado: ESTADOS.includes(o.estado) ? o.estado : '',
    serie: SERIES.includes(o.serie) ? o.serie : 'exposicion',
    exposicion: texto(o.exposicion),
    destacada: o.destacada === true,
    tecnica: texto(o.tecnica),
    medidas: texto(o.medidas),
    precio: texto(o.precio),
    visible: o.visible !== false,
  }))
  .filter((o) => o.visible && o.titulo && o.imagen)
  .sort(porOrden);

// Las que se atraviesan en «Obra», en la página principal.
export const seleccion = obras.filter((o) => o.destacada);
export const serie = (cual) => obras.filter((o) => o.serie === cual);

// Cada exposición es una sala propia, con su página. Sin obras, no se enseña.
export const exposiciones = Object.entries(salas)
  .map(([archivo, e]) => {
    const id = nombre(archivo);
    const suyas = obras.filter((o) => o.serie === 'exposicion' && o.exposicion === id);
    return {
      id,
      titulo: texto(e.titulo),
      orden: Number(e.order) || 0,
      lugar: texto(e.lugar),
      texto: texto(e.texto),
      audio: enlace(e.audio),
      portada: foto(e.portada) ?? suyas[0],
      obras: suyas,
      visible: e.visible !== false,
    };
  })
  .filter((e) => e.visible && e.titulo && e.obras.length)
  .sort(porOrden);

const a = ajustes;
export const sitio = {
  seo: { titulo: texto(a.seo?.titulo) || 'Anna Banana', descripcion: texto(a.seo?.descripcion) },
  lema: texto(a.lema),
  portada: foto(a.portada?.imagen),
  artista: { titulo: texto(a.artista?.titulo), texto: texto(a.artista?.texto) },
  proceso: { titulo: texto(a.proceso?.titulo), ...foto(a.proceso?.imagen), fases: lista(a.proceso?.fases, ['titulo', 'texto']) },
  disponible: { texto: texto(a.disponible?.texto) },
  encargos: { texto: texto(a.encargos?.texto), estado: texto(a.encargos?.estado), pasos: lista(a.encargos?.pasos, ['titulo', 'texto']) },
  preguntas: lista(a.preguntas, ['pregunta', 'respuesta']),
  estudio: { direccion: texto(a.estudio?.direccion), nota: texto(a.estudio?.nota) },
  prensa: lista(a.prensa, ['medio', 'titulo', 'url']).filter((p) => enlace(p.url)),
  contacto: {
    texto: texto(a.contacto?.texto),
    whatsapp: texto(a.contacto?.whatsapp).replace(/\D/g, ''),
    instagram: texto(a.contacto?.instagram).replace(/^@/, ''),
    tiktok: texto(a.contacto?.tiktok).replace(/^@/, ''),
  },
};
export const wa = sitio.contacto.whatsapp && `https://wa.me/${sitio.contacto.whatsapp}`;
export const mensaje = (t) => `${wa}?text=${encodeURIComponent(t)}`;
