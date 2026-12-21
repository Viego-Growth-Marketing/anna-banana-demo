// El recorrido: scroll horizontal nativo, progreso, audioguía, encargos y la puerta
// para entrar en un cuadro. La escena 3D (three.js) se carga aparte y es
// prescindible: sin ella todo esto funciona igual con las fotos normales.
const pared = document.getElementById('pared');
const paneles = [...pared.querySelectorAll('.panel, .portal, .vuelo, .proceso')];
const vuelo = pared.querySelector('.vuelo');
const piezas = vuelo ? [...vuelo.querySelectorAll('.pieza')] : [];
const proceso = pared.querySelector('.proceso');
const tramo = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, -r.left / Math.max(1, r.width - innerWidth))); };
const portal = pared.querySelector('.portal');
const llegada = portal?.querySelector('.llegada');
const gl = () => document.documentElement.classList.contains('gl');
window.__vivo = true; // el aviso de que las entradas animadas tienen quien las destape
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const tope = () => pared.scrollWidth - pared.clientWidth;
const limita = (v) => Math.max(0, Math.min(tope(), v));

// --- Rueda y teclado: bajar es avanzar ---------------------------------
let meta = 0;
let pos = 0; // posición con decimales: scrollLeft redondea a píxeles enteros
let viajando = false;
function viaja() {
  if (!viajando) return;
  pos += (meta - pos) * 0.14;
  if (Math.abs(meta - pos) < 0.5 || quieto.matches) {
    pos = meta;
    viajando = false;
  }
  pared.scrollLeft = pos;
  if (viajando) requestAnimationFrame(viaja);
}
function avanza(delta) {
  if (!viajando) pos = meta = pared.scrollLeft;
  meta = limita(meta + delta);
  if (!viajando) {
    viajando = true;
    requestAnimationFrame(viaja);
  }
}
// Cualquier otro gesto (dedo, barra, menú) manda sobre el viaje en curso.
let tocado = false; // hasta que alguien mueve la pared, manda el enlace con el que se llegó
const suelta = () => ((tocado = true), (viajando = false));
pared.addEventListener('pointerdown', suelta, { passive: true });
pared.addEventListener('touchstart', suelta, { passive: true });
pared.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // zoom o gesto lateral: nativo
    e.preventDefault();
    tocado = true;
    avanza(e.deltaY * (e.deltaMode === 1 ? 32 : 1));
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  if (dentro) return void (e.key === 'Escape' && sal());
  if (e.target.closest('button, a, input, textarea') && (e.key === ' ' || e.key.startsWith('Arrow'))) return;
  const paso = innerWidth * 0.8;
  const teclas = { ArrowRight: paso, ArrowDown: paso, PageDown: paso, ' ': paso, ArrowLeft: -paso, ArrowUp: -paso, PageUp: -paso, Home: -1e9, End: 1e9 };
  if (!(e.key in teclas) || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  tocado = true;
  avanza(teclas[e.key]);
});

// --- Progreso -----------------------------------------------------------
const nav = document.querySelector('.progreso');
const enlaces = [...nav.querySelectorAll('a[href^="#"]')];
const suavidad = () => (quieto.matches ? 'auto' : 'smooth');
const finPortal = () => portal.offsetLeft + portal.offsetWidth - innerWidth; // donde sales del cuadro
const cuenta = nav.querySelector('.cuenta');
enlaces.forEach((a) =>
  a.addEventListener('click', (e) => {
    e.preventDefault();
    suelta();
    ve(document.querySelector(a.hash), suavidad());
    history.replaceState(null, '', a.hash);
  }),
);
function ve(destino, behavior) {
  if (gl() && destino === llegada) pared.scrollTo({ left: finPortal(), behavior });
  else destino.scrollIntoView({ behavior, inline: destino.offsetWidth > innerWidth ? 'start' : 'center', block: 'nearest' });
}
// Si se llega con un enlace a una sección (al volver de una exposición), se aparece en ella.
const situa = () => {
  const destino = !tocado && location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (destino) ve(destino, 'auto');
  return !!destino;
};
let pintado = false;
function progreso() {
  pintado = false;
  nav.style.setProperty('--avance', tope() ? (pared.scrollLeft / tope()).toFixed(4) : 0);
  const centro = innerWidth / 2;
  let llegado = false;
  if (portal) {
    const r = portal.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, -r.left / Math.max(1, r.width - innerWidth)));
    portal.style.setProperty('--p', p.toFixed(3));
    // Con la escena 3D sales del cuadro al final del tramo; sin ella, la presentación es el panel siguiente.
    llegado = !!llegada && (gl() ? p > 0.74 : llegada.getBoundingClientRect().left < centro);
    llegada?.querySelector('.texto').classList.toggle('visto', gl() ? llegado : llegada.getBoundingClientRect().left < innerWidth * 0.8);
  }
  // Obra: qué cuadro toca. Proceso: en qué fase va la pintura.
  const toca = vuelo ? Math.round(tramo(vuelo) * (piezas.length - 1)) : 0;
  piezas.forEach((p, i) => p.classList.toggle('actual', i === toca));
  if (proceso) proceso.dataset.fase = gl() ? (tramo(proceso) < 0.36 ? 1 : tramo(proceso) < 0.8 ? 2 : 3) : 0;
  const actual = paneles.find((p) => p.getBoundingClientRect().right > centro) ?? paneles.at(-1);
  const seccion = actual === portal && llegado ? llegada.dataset.seccion : actual.dataset.seccion;
  enlaces.forEach((a) => {
    const aqui = document.querySelector(a.hash).dataset.seccion === seccion;
    aqui ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  });
  const dos = (v) => String(v).padStart(2, '0');
  cuenta.textContent = actual === vuelo ? `${dos(toca + 1)} / ${dos(piezas.length)}` : actual.dataset.n ? `${actual.dataset.n} / ${actual.dataset.total}` : '';
  if (sonando && !dentro && !visible(sonando)) pausa();
}
const pide = () => pintado || (pintado = true, requestAnimationFrame(progreso));
pared.addEventListener('scroll', pide, { passive: true });
addEventListener('resize', pide);

// --- Entradas: cada bloque aparece al llegar a él ---------------------------
const mira = new IntersectionObserver(
  (vistos) => vistos.forEach((v) => v.isIntersecting && (v.target.classList.add('visto'), mira.unobserve(v.target))),
  { root: pared, threshold: 0.2 },
);
pared.querySelectorAll('.texto, .obra figcaption').forEach((el) => {
  [...el.children].forEach((hijo, i) => hijo.style.setProperty('--i', i));
  if (!el.closest('.llegada')) mira.observe(el);
});

// --- Audioguía: un solo reproductor para toda la página -------------------
const audio = document.getElementById('audio');
let sonando = null;
const visible = (boton) => {
  const r = boton.closest('.panel')?.getBoundingClientRect();
  return !r || (r.right > 0 && r.left < innerWidth);
};
const marca = (pulsado) => document.querySelectorAll('.voz').forEach((b) => b.setAttribute('aria-pressed', String(pulsado && b.dataset.audio === sonando?.dataset.audio)));
function pausa() {
  audio.pause();
  marca(false);
}
document.addEventListener('click', (e) => {
  const boton = e.target.closest('.voz');
  if (!boton) return;
  if (sonando?.dataset.audio === boton.dataset.audio && !audio.paused) return pausa();
  if (sonando?.dataset.audio !== boton.dataset.audio) {
    pausa();
    audio.src = boton.dataset.audio;
  }
  sonando = boton;
  marca(true);
  audio.play().catch(() => marca(false));
});
audio.addEventListener('timeupdate', () => {
  const t = audio.duration ? (audio.currentTime / audio.duration).toFixed(3) : 0;
  document.querySelectorAll('.voz[aria-pressed="true"]').forEach((b) => b.style.setProperty('--t', t));
});
audio.addEventListener('ended', () => marca(false));
audio.addEventListener('error', () => marca(false));

// --- Encargos: tres toques y el mensaje sale escrito -----------------------
const brief = document.querySelector('.brief');
brief?.addEventListener('change', () => {
  const d = new FormData(brief);
  const que = d.get('que');
  const partes = [`Hola Anna, me gustaría encargarte ${que ? que.toLowerCase() : 'una obra'}.`];
  if (d.get('tamano')) partes.push(`Tamaño: ${d.get('tamano').toLowerCase()}.`);
  if (d.get('cuando')) partes.push(`Plazo: ${d.get('cuando').toLowerCase()}.`);
  brief.querySelector('a').href = `${brief.dataset.whatsapp}?text=${encodeURIComponent(partes.join(' '))}`;
});

// --- Entrar en un cuadro ---------------------------------------------------
const telon = document.querySelector('.telon');
const mandos = document.querySelector('.mandos');
let dentro = null;
function entra(figura) {
  if (dentro || !document.documentElement.classList.contains('gl')) return;
  dentro = figura;
  suelta();
  const voz = figura.querySelector('.voz');
  const mia = mandos.querySelector('.voz');
  mandos.querySelector('.rotulo').textContent = figura.dataset.titulo;
  mandos.querySelector('.ayuda').textContent = matchMedia('(pointer: coarse)').matches ? 'Arrastra para mirar dentro' : 'Mueve el ratón para mirar dentro';
  mia.hidden = !voz;
  if (voz) {
    mia.dataset.audio = voz.dataset.audio;
    mia.setAttribute('aria-pressed', voz.getAttribute('aria-pressed') ?? 'false');
  }
  telon.hidden = mandos.hidden = false;
  pared.inert = nav.inert = true;
  document.documentElement.classList.add('dentro');
  mandos.querySelector('.salir').focus({ preventScroll: true });
  document.dispatchEvent(new CustomEvent('cuadro:entra', { detail: figura.querySelector('img') }));
}
function sal() {
  if (!dentro) return;
  const figura = dentro;
  dentro = null;
  telon.hidden = mandos.hidden = true;
  pared.inert = nav.inert = false;
  document.documentElement.classList.remove('dentro');
  figura.querySelector('.entrar')?.focus({ preventScroll: true });
  document.dispatchEvent(new CustomEvent('cuadro:sale'));
}
// --- Puertas: cruzar un cuadro para entrar en su exposición -----------------
function cruza(puerta, e) {
  const figura = puerta.querySelector('figure');
  const destino = puerta.querySelector('.cruza').href;
  if (!gl() || !figura.dataset.prof || e.metaKey || e.ctrlKey || e.shiftKey) return void (e.target.closest('a') || (location.href = destino));
  e.preventDefault();
  suelta();
  pausa();
  pared.inert = nav.inert = true;
  document.documentElement.classList.add('cruzando');
  document.dispatchEvent(new CustomEvent('cuadro:cruza', { detail: figura.querySelector('img') }));
  setTimeout(() => (location.href = destino), 950);
}
// Si vuelves atrás y el navegador recupera la página tal como la dejaste, se recoloca todo.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  pared.inert = nav.inert = false;
  document.documentElement.classList.remove('cruzando');
  document.dispatchEvent(new CustomEvent('cuadro:reinicia'));
});

pared.addEventListener('click', (e) => {
  const puerta = e.target.closest('.puerta');
  if (puerta) return void (e.target.closest('img, .cruza') && cruza(puerta, e));
  const figura = e.target.closest('.entrar, .obra img')?.closest('figure');
  if (figura?.dataset.prof) entra(figura);
});
mandos.querySelector('.salir').addEventListener('click', sal);

situa();
progreso();

// --- Escena 3D: después de que la página ya se ve ---------------------------
if (!quieto.matches) {
  const carga = () =>
    import('./pintura.js')
      .then((m) => {
        // Con la escena, el tramo de portada se alarga: quien ya estaba más allá no debe notar el salto.
        const pasado = portal && portal.getBoundingClientRect().right < innerWidth / 2;
        const ancla = pasado ? paneles.find((p) => p.getBoundingClientRect().right > innerWidth / 2) : null;
        const izq = ancla ? ancla.getBoundingClientRect().left : 0;
        m.pinta(pared);
        if (!situa() && ancla) {
          const salto = ancla.getBoundingClientRect().left - izq;
          pos += salto;
          meta += salto;
          pared.scrollLeft += salto;
        }
        pide();
      })
      .catch((e) => console.warn('Sin escena 3D:', e));
  'requestIdleCallback' in window ? requestIdleCallback(carga, { timeout: 1500 }) : setTimeout(carga, 300);
}
