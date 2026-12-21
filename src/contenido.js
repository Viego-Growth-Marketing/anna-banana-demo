// Lee lo que se edita desde /admin. Si falta un dato, la obra se omite o el
// texto queda vacío: una ficha a medias nunca rompe la página.
const fichas = import.meta.glob('./content/obras/*.json', { eager: true, import: 'default' });
const fotos = import.meta.glob('./assets/obras/*.{jpg,jpeg,png,webp,avif}', { eager: true, import: 'default' });
import ajustes from './content/ajustes/sitio.json';

const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const foto = (ruta) => fotos[`./${texto(ruta).replace(/^\/?src\//, '')}`];

export const obras = Object.entries(fichas)
  .map(([archivo, o]) => ({
    id: archivo.split('/').pop().replace(/\.json$/, '').replace(/^\d+-/, ''),
    titulo: texto(o.titulo),
    orden: Number(o.order) || 0,
    imagen: foto(o.imagen),
    audio: /^https:\/\//.test(texto(o.audio)) ? texto(o.audio) : '',
    visible: o.visible !== false,
  }))
  .filter((o) => o.visible && o.titulo && o.imagen)
  .sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo, 'es'));

export const sitio = {
  seo: { titulo: texto(ajustes.seo?.titulo) || 'Anna Banana', descripcion: texto(ajustes.seo?.descripcion) },
  lema: texto(ajustes.lema),
  exposicion: {
    titulo: texto(ajustes.exposicion?.titulo),
    texto: texto(ajustes.exposicion?.texto),
    audio: texto(ajustes.exposicion?.audio),
  },
  contacto: {
    texto: texto(ajustes.contacto?.texto),
    whatsapp: texto(ajustes.contacto?.whatsapp).replace(/\D/g, ''),
    instagram: texto(ajustes.contacto?.instagram).replace(/^@/, ''),
    tiktok: texto(ajustes.contacto?.tiktok).replace(/^@/, ''),
  },
};
