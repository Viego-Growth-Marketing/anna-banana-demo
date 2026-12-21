// El recorrido: scroll horizontal nativo, progreso y audioguía.
// La pintura (three.js) se carga aparte y es prescindible: sin ella todo funciona.
const pared = document.getElementById('pared');
const paneles = [...pared.querySelectorAll('.panel')];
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
const suelta = () => (viajando = false);
pared.addEventListener('pointerdown', suelta, { passive: true });
pared.addEventListener('touchstart', suelta, { passive: true });
pared.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // zoom o gesto lateral: nativo
    e.preventDefault();
    avanza(e.deltaY * (e.deltaMode === 1 ? 32 : 1));
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  if (e.target.closest('button, a, input, textarea') && e.key === ' ') return;
  const paso = innerWidth * 0.8;
  const teclas = { ArrowRight: paso, ArrowDown: paso, PageDown: paso, ' ': paso, ArrowLeft: -paso, ArrowUp: -paso, PageUp: -paso, Home: -1e9, End: 1e9 };
  if (!(e.key in teclas) || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  avanza(teclas[e.key]);
});

// --- Progreso -----------------------------------------------------------
const nav = document.querySelector('.progreso');
const enlaces = [...nav.querySelectorAll('a')];
const cuenta = nav.querySelector('.cuenta');
enlaces.forEach((a) =>
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const destino = document.querySelector(a.hash);
    suelta();
    destino.scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
    history.replaceState(null, '', a.hash);
  }),
);
let pintado = false;
function progreso() {
  pintado = false;
  nav.style.setProperty('--avance', tope() ? (pared.scrollLeft / tope()).toFixed(4) : 0);
  const centro = innerWidth / 2;
  const actual = paneles.find((p) => p.getBoundingClientRect().right > centro) ?? paneles.at(-1);
  enlaces.forEach((a) => {
    const aqui = document.querySelector(a.hash).dataset.seccion === actual.dataset.seccion;
    aqui ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  });
  cuenta.textContent = actual.dataset.n ? `${String(actual.dataset.n).padStart(2, '0')} / ${cuenta.dataset.total}` : '';
  if (sonando && !visible(sonando)) pausa();
}
const pide = () => pintado || (pintado = true, requestAnimationFrame(progreso));
pared.addEventListener('scroll', pide, { passive: true });
addEventListener('resize', pide);
progreso();

// --- Audioguía: un solo reproductor para toda la página -------------------
const audio = document.getElementById('audio');
let sonando = null;
const visible = (boton) => {
  const r = boton.closest('.panel').getBoundingClientRect();
  return r.right > 0 && r.left < innerWidth;
};
function pausa() {
  audio.pause();
  sonando?.setAttribute('aria-pressed', 'false');
}
pared.addEventListener('click', (e) => {
  const boton = e.target.closest('.voz');
  if (!boton) return;
  if (sonando === boton && !audio.paused) return pausa();
  if (sonando !== boton) {
    pausa();
    sonando?.style.removeProperty('--t');
    sonando = boton;
    audio.src = boton.dataset.audio;
  }
  boton.setAttribute('aria-pressed', 'true');
  audio.play().catch(() => boton.setAttribute('aria-pressed', 'false'));
});
audio.addEventListener('timeupdate', () => sonando?.style.setProperty('--t', audio.duration ? (audio.currentTime / audio.duration).toFixed(3) : 0));
audio.addEventListener('ended', () => sonando?.setAttribute('aria-pressed', 'false'));
audio.addEventListener('error', () => sonando?.setAttribute('aria-pressed', 'false'));

// --- Pintura: después de que la página ya se ve --------------------------
if (!quieto.matches) {
  const carga = () => import('./pintura.js').then((m) => m.pinta(pared)).catch(() => {});
  'requestIdleCallback' in window ? requestIdleCallback(carga, { timeout: 1500 }) : setTimeout(carga, 300);
}
