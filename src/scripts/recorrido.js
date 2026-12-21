// El recorrido: scroll horizontal nativo, progreso, audioguía, encargos y la puerta
// para entrar en un cuadro. La escena 3D (three.js) se carga aparte y es
// prescindible: sin ella todo esto funciona igual con las fotos normales.
const pared = document.getElementById('pared');
const paneles = [...pared.querySelectorAll('.panel, .portal')];
const portal = pared.querySelector('.portal');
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
  if (dentro) return void (e.key === 'Escape' && sal());
  if (e.target.closest('button, a, input, textarea') && (e.key === ' ' || e.key.startsWith('Arrow'))) return;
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
    suelta();
    document.querySelector(a.hash).scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth', inline: a.hash === '#inicio' ? 'start' : 'center', block: 'nearest' });
    history.replaceState(null, '', a.hash);
  }),
);
let pintado = false;
function progreso() {
  pintado = false;
  nav.style.setProperty('--avance', tope() ? (pared.scrollLeft / tope()).toFixed(4) : 0);
  if (portal) {
    const r = portal.getBoundingClientRect();
    portal.style.setProperty('--p', Math.max(0, Math.min(1, -r.left / Math.max(1, r.width - innerWidth))).toFixed(3));
  }
  const centro = innerWidth / 2;
  const actual = paneles.find((p) => p.getBoundingClientRect().right > centro) ?? paneles.at(-1);
  enlaces.forEach((a) => {
    const aqui = document.querySelector(a.hash).dataset.seccion === actual.dataset.seccion;
    aqui ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  });
  cuenta.textContent = actual.dataset.n ? `${String(actual.dataset.n).padStart(2, '0')} / ${cuenta.dataset.total}` : '';
  if (sonando && !dentro && !visible(sonando)) pausa();
}
const pide = () => pintado || (pintado = true, requestAnimationFrame(progreso));
pared.addEventListener('scroll', pide, { passive: true });
addEventListener('resize', pide);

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
pared.addEventListener('click', (e) => {
  const figura = e.target.closest('.entrar, .obra img')?.closest('figure');
  if (figura?.dataset.prof) entra(figura);
});
mandos.querySelector('.salir').addEventListener('click', sal);

progreso();

// --- Escena 3D: después de que la página ya se ve ---------------------------
if (!quieto.matches) {
  const carga = () => import('./pintura.js').then((m) => m.pinta(pared)).then(pide).catch(() => {});
  'requestIdleCallback' in window ? requestIdleCallback(carga, { timeout: 1500 }) : setTimeout(carga, 300);
}
