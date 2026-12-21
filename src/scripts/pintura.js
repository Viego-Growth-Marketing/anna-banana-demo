// La sala en 3D.
// · Cada obra es un lienzo con grosor colgado en una pared curva: gira hacia ti al
//   pasar, la luz rasante saca el relieve de la pintura y el oro destella con el ángulo.
// · Al llegar se pinta: lápiz, color y oro.
// · Los cuadros se abren: la pintura se deshace en miles de pinceladas
//   colocadas en profundidad (lo cercano, cerca; el cielo, lejos) y se atraviesan.
// · Pinceladas sueltas, del color de la obra, flotan en profundidad por toda la sala:
//   se mueven solas, el scroll las arrastra y el ratón las aparta.
// · «Obra» se atraviesa en profundidad y «Proceso» pinta un cuadro con el avance.
// Los lienzos se colocan donde están las imágenes de la página, así que el HTML sigue
// mandando; de frente y terminada, cada obra es la foto exacta.
import { WebGLRenderer, Scene, PerspectiveCamera, BoxGeometry, PlaneGeometry, BufferGeometry, BufferAttribute, Mesh, Points, ShaderMaterial, MeshBasicMaterial, Texture, Vector2, Vector3, LinearFilter, NoColorSpace, LinearSRGBColorSpace, ColorManagement } from 'three';

const RUIDO = /* glsl */ `
  float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y);
  }`;

const vertice = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = vec2(uv.x, 1.0 - uv.y); // la foto entra sin voltear
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const frente = /* glsl */ `
  precision highp float;
  uniform sampler2D uFoto;
  uniform vec2 uPixel;    // tamaño de un píxel de la foto
  uniform float uForma;   // ancho / alto
  uniform float uPinta;   // 0 lienzo en blanco · 1 obra terminada
  uniform vec2 uPunto;    // el ratón sobre la obra
  uniform vec3 uLuz;      // dirección de la luz vista desde el lienzo
  uniform vec3 uOjo;      // dirección del espectador vista desde el lienzo
  uniform float uGiro;    // 0 de frente · 1 muy girado
  uniform float uNiebla;  // lo lejano se funde con la pared
  uniform float uTiempo;
  varying vec2 vUv;
  ${RUIDO}
  float gris(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  float manchas(vec2 p) { return 0.55 * ruido(p) + 0.3 * ruido(p * 2.1 + 7.0) + 0.15 * ruido(p * 4.3 + 19.0); }
  vec2 pendiente(vec2 uv) {
    vec2 d = uPixel * max(1.0, 0.0011 / uPixel.y); // trazo igual de fino en fotos grandes y pequeñas
    float a = gris(texture2D(uFoto, uv + d * vec2(-1, -1)).rgb), b = gris(texture2D(uFoto, uv + d * vec2(0, -1)).rgb), c = gris(texture2D(uFoto, uv + d * vec2(1, -1)).rgb);
    float e = gris(texture2D(uFoto, uv + d * vec2(-1, 0)).rgb), g = gris(texture2D(uFoto, uv + d * vec2(1, 0)).rgb);
    float h = gris(texture2D(uFoto, uv + d * vec2(-1, 1)).rgb), i = gris(texture2D(uFoto, uv + d * vec2(0, 1)).rgb), j = gris(texture2D(uFoto, uv + d * vec2(1, 1)).rgb);
    return vec2(c + 2.0 * g + j - a - 2.0 * e - h, h + 2.0 * i + j - a - 2.0 * b - c);
  }

  void main() {
    vec3 foto = texture2D(uFoto, vUv).rgb;
    vec2 p = vec2(vUv.x * uForma, vUv.y);
    vec2 g = pendiente(vUv);

    // 1 · Lápiz: el dibujo aparece de izquierda a derecha, como trazado a mano.
    float trazo = smoothstep(0.0, 0.5, uPinta) * 1.5 - vUv.x - 0.3 * ruido(p * 5.0);
    float lapiz = smoothstep(0.16, 0.62, length(g)) * smoothstep(0.0, 0.15, trazo) * (0.75 + 0.25 * ruido(vUv / uPixel * 0.5));
    vec2 orilla = smoothstep(vec2(0.0), vec2(0.02), vUv) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - vUv);
    lapiz *= orilla.x * orilla.y; // el canto de la foto no es dibujo

    // 2 · Color: entra a manchas, con pinceladas más largas que anchas.
    float mancha = 0.2 + 0.8 * manchas(p * vec2(2.2, 5.5));
    float color = smoothstep(mancha - 0.2, mancha + 0.05, smoothstep(0.28, 1.0, uPinta) * 1.3 - 0.05);
    float humedo = color * (1.0 - color) * 4.0; // cerco oscuro donde la pintura aún está fresca

    vec3 lienzo = vec3(0.925, 0.895, 0.835) * (0.965 + 0.06 * ruido(p * vec2(520.0, 300.0)));
    vec3 tono = mix(mix(lienzo, vec3(0.33, 0.32, 0.3), lapiz * 0.6), foto * (1.0 - 0.14 * humedo), color);

    // 3 · Luz: de frente no cambia nada; girado, la luz rasante saca el relieve de la pintura.
    vec3 n = normalize(vec3(-g.x, g.y, 0.0) * 1.5 + vec3(0.0, 0.0, 1.0));
    float cara = mix(1.0, 0.72 + 0.28 * clamp(uLuz.z / 0.744, 0.0, 1.25), uGiro);
    float relieve = 1.0 + (dot(n, uLuz) - uLuz.z) * 0.55 * uGiro * color;

    // 4 · Oro: solo lo que en la foto es dorado. Destella con el giro y con el ratón.
    float dorado = smoothstep(0.16, 0.34, min(foto.r, foto.g) - foto.b) * smoothstep(0.6, 0.82, foto.r) * smoothstep(0.0, 0.07, foto.r - foto.g);
    float destello = pow(max(dot(n, normalize(uLuz + uOjo)), 0.0), 26.0) * uGiro * 2.2;
    vec2 d = (vUv - uPunto) * vec2(uForma, 1.0);
    float brillo = dorado * (destello + exp(-dot(d, d) * 7.0)) * (0.55 + 0.9 * ruido(vUv / uPixel * 0.35 + uPunto * 9.0 + uLuz.xy * 5.0 + uTiempo * 0.7)) * smoothstep(0.85, 1.0, uPinta);

    gl_FragColor = vec4(mix(tono * cara * relieve + vec3(1.0, 0.9, 0.62) * brillo * 0.6, vec3(0.902, 0.863, 0.804), uNiebla), 1.0);
  }`;

// El reverso: bastidor de madera y tela cruda. Solo se ve cuando un lienzo se da la vuelta.
const reverso = /* glsl */ `
  precision highp float;
  uniform float uForma;
  varying vec2 vUv;
  ${RUIDO}
  void main() {
    vec2 q = vec2(vUv.x * uForma, vUv.y);
    float d = min(min(vUv.x, 1.0 - vUv.x) * uForma, min(vUv.y, 1.0 - vUv.y));
    float liston = max(step(d, 0.075), step(abs(vUv.y - 0.5), 0.03));
    float vertical = step(min(vUv.x, 1.0 - vUv.x) * uForma, 0.075) * step(0.03, abs(vUv.y - 0.5));
    vec3 madera = vec3(0.76, 0.62, 0.44) * (0.84 + 0.26 * ruido(mix(vec2(q.x * 5.0, q.y * 90.0), vec2(q.x * 90.0, q.y * 5.0), vertical)));
    vec3 tela = vec3(0.8, 0.75, 0.66) * (0.93 + 0.1 * ruido(q * vec2(520.0, 300.0))) * (0.86 + 0.14 * smoothstep(0.075, 0.14, d));
    gl_FragColor = vec4(mix(tela, madera, liston), 1.0);
  }`;

const sombra = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  void main() {
    vec2 b = smoothstep(vec2(0.0), vec2(0.16), vUv) * smoothstep(vec2(0.0), vec2(0.16), 1.0 - vUv);
    gl_FragColor = vec4(0.16, 0.12, 0.07, 0.3 * b.x * b.y);
  }`;

// Las pinceladas: una por cada punto de la rejilla, con el color de la foto y la
// profundidad del mapa. Planas forman el cuadro; abiertas, un espacio que se recorre.
const pincelVertice = /* glsl */ `
  uniform sampler2D uFoto;
  uniform sampler2D uProf;
  uniform float uAbre;    // cuánto se separa lo cercano de lo lejano, en píxeles
  uniform float uCentro;  // qué profundidad se queda en el plano del lienzo
  uniform float uTam;     // tamaño de una pincelada en el plano del lienzo
  uniform float uFondo;
  uniform float uPaso;    // separación de la rejilla
  varying vec3 vColor;
  varying float vSemilla;
  varying float vCerca;
  ${RUIDO}
  void main() {
    vSemilla = azar(uv * 91.7);
    vec2 c = uv + (vec2(azar(uv * 13.1), azar(uv * 47.3)) - 0.5) * uPaso * 0.9;
    vColor = texture2D(uFoto, c).rgb;
    float prof = texture2D(uProf, c).r;
    vec4 mv = modelViewMatrix * vec4(c.x - 0.5, 0.5 - c.y, (prof - uCentro + (vSemilla - 0.5) * 0.05) * uAbre, 1.0);
    vCerca = -mv.z;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uTam * (0.7 + 0.7 * vSemilla) * uFondo / max(-mv.z, 40.0), 190.0);
  }`;
const pincelFragmento = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vSemilla;
  varying float vCerca;
  ${RUIDO}
  void main() {
    // Mancha alargada y girada, distinta en cada pincelada, con cerdas y borde irregular.
    float a = vSemilla * 6.283;
    vec2 q = gl_PointCoord - 0.5;
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    float cerdas = ruido(vec2(q.y * 16.0 + vSemilla * 40.0, q.x * 2.5));
    float borde = 0.5 - 0.13 * ruido(q * 7.0 + vSemilla * 30.0);
    if (length(q * vec2(1.0, 1.6)) > borde || vCerca < 150.0) discard;
    gl_FragColor = vec4(vColor * (0.9 + 0.1 * vSemilla + 0.14 * cerdas), 1.0);
  }`;

// Pinceladas sueltas por la sala: salen de los colores de la obra y dan profundidad al recorrido.
const sueltaVertice = /* glsl */ `
  attribute vec3 tinta;
  attribute vec2 rasgo;   // semilla y tamaño
  uniform float uFondo;
  uniform float uRatio;
  uniform float uVaiven;
  uniform float uTiempo;
  uniform vec3 uRaton;    // posición del ratón en pantalla (-1…1) y si está
  uniform float uAspecto;
  varying vec3 vColor;
  varying float vSemilla;
  varying float vGira;
  void main() {
    vColor = tinta;
    vSemilla = rasgo.x;
    // Flotan solas, cada una a su aire, y el scroll las arrastra.
    float s = rasgo.x * 40.0;
    vec3 deriva = vec3(sin(uTiempo * 0.23 + s) * 30.0 + sin(uTiempo * 0.07 + s * 0.3) * 22.0, cos(uTiempo * 0.19 + s * 0.6) * 20.0, sin(uTiempo * 0.13 + s * 0.27) * 70.0);
    vec4 mv = modelViewMatrix * vec4(position + deriva + vec3(uVaiven * 420.0 * (0.25 + rasgo.x), 0.0, 0.0), 1.0);
    gl_Position = projectionMatrix * mv;
    // El ratón las aparta, como al pasar la mano.
    vec2 d = (gl_Position.xy / gl_Position.w - uRaton.xy) * vec2(uAspecto, 1.0);
    float cerca = uRaton.z * exp(-dot(d, d) * 10.0);
    gl_Position.xy += normalize(d + 0.0001) * vec2(1.0 / uAspecto, 1.0) * cerca * 0.1 * gl_Position.w;
    vGira = uTiempo * (rasgo.x - 0.5) * 0.45 + cerca * 2.5;
    gl_PointSize = min(rasgo.y * uRatio * uFondo / max(-mv.z, 40.0) * (1.0 + abs(uVaiven) * 3.0), 420.0); // con velocidad se estiran
  }`;
const sueltaFragmento = /* glsl */ `
  precision highp float;
  uniform float uVaiven;
  varying vec3 vColor;
  varying float vSemilla;
  varying float vGira;
  ${RUIDO}
  void main() {
    float prisa = clamp(abs(uVaiven) * 3.2, 0.0, 1.0); // al correr se tumban y se alargan, como un barrido
    float a = mix(vSemilla * 6.283 + vGira, 0.0, prisa);
    vec2 q = gl_PointCoord - 0.5;
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    float cerdas = ruido(vec2(q.y * 22.0 + vSemilla * 40.0, q.x * 2.0));
    float borde = 0.48 - 0.16 * ruido(q * 6.0 + vSemilla * 30.0);
    float d = length(q * vec2(1.0, mix(3.6, 9.0, prisa)));
    if (d > borde) discard;
    gl_FragColor = vec4(vColor * (0.88 + 0.2 * cerdas), (0.3 + 0.35 * vSemilla) * smoothstep(borde, borde * 0.6, d) * (0.75 + 0.25 * cerdas));
  }`;

const PARED = 900;
const FONDO = 1500; // distancia de la cámara: a esa distancia, 1 unidad = 1 píxel de la página
const LUZ = new Vector3(-0.45, 0.5, 0.75).normalize();
const EJE = new Vector3(0, 1, 0);
const limita = (v, a, b) => Math.max(a, Math.min(b, v));
const mezcla = (a, b, t) => a + (b - a) * t;
const suave = (a, b, v) => { const t = limita((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function pinta(pared) {
  const lienzo = document.getElementById('lienzo');
  const figuras = [...pared.querySelectorAll('.obra img, .destacada img, .pieza img')];
  if (!figuras.length) return;

  ColorManagement.enabled = false; // los colores se escriben y se muestran tal cual
  const render = new WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true, powerPreference: 'high-performance' });
  render.outputColorSpace = LinearSRGBColorSpace;
  render.setClearColor(0x000000, 0);
  const escena = new Scene();
  const camara = new PerspectiveCamera(30, 1, 20, 6000);
  const caja = new BoxGeometry(1, 1, 1);
  const plano = new PlaneGeometry(1, 1);
  const canto = [0xcdbfa9, 0xd6c9b4, 0xf1e9db, 0xb7a992].map((color) => new MeshBasicMaterial({ color }));
  const matSombra = new ShaderMaterial({ vertexShader: vertice, fragmentShader: sombra, transparent: true, depthWrite: false });
  const tactil = matchMedia('(pointer: coarse)').matches;
  const LADO = tactil ? 256 : 384; // pinceladas por lado
  const rejilla = new BufferGeometry();
  {
    const uv = new Float32Array(LADO * LADO * 2);
    for (let i = 0; i < LADO * LADO; i++) { uv[i * 2] = ((i % LADO) + 0.5) / LADO; uv[i * 2 + 1] = (Math.floor(i / LADO) + 0.5) / LADO; }
    rejilla.setAttribute('uv', new BufferAttribute(uv, 2));
    rejilla.setAttribute('position', new BufferAttribute(new Float32Array(LADO * LADO * 3), 3));
  }
  const tablas = [...pared.querySelectorAll('.panel.texto, .panel.obra figcaption')];
  const raton = { x: -1, y: -1, nx: 0, ny: 0 };
  const mira = new Vector2();
  let ancho = 0, alto = 0, pendiente = false, antes = 0, xAntes = pared.scrollLeft, vaiven = 0, cruzando = null, paleta = null, sueltas = null;
  const matSuelta = new ShaderMaterial({
    vertexShader: sueltaVertice,
    fragmentShader: sueltaFragmento,
    uniforms: { uFondo: { value: FONDO }, uRatio: { value: 1 }, uVaiven: { value: 0 }, uTiempo: { value: 0 }, uRaton: { value: new Vector3() }, uAspecto: { value: 1 } },
    transparent: true,
    depthWrite: false,
  });

  const obras = figuras.map((img) => {
    const figura = img.closest('figure');
    const vuelo = img.closest('.vuelo');
    const piezas = vuelo ? [...vuelo.querySelectorAll('img')] : [];
    return { img, figura, vuelo, iv: piezas.indexOf(img), nv: piezas.length, proceso: img.closest('.proceso'), portal: img.closest('.portal'), puerta: !!img.closest('.puerta'), malla: null, pinta: 0, meta: 0, entrada: 1, cruza: 0 };
  });

  const textura = (foto) => {
    const t = new Texture(foto);
    t.colorSpace = NoColorSpace;
    t.flipY = false;
    t.minFilter = t.magFilter = LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  };

  async function monta(o) {
    if (o.malla || o.cargando || !o.img.complete || !o.img.naturalWidth) return;
    o.cargando = true;
    try {
      // Mapa de bits a su tamaño real: la etiqueta <img> informa del tamaño en pantalla, no del de la foto.
      const foto = await createImageBitmap(o.img);
      o.textura = textura(foto);
      const forma = foto.width / foto.height;
      if (!paleta) { paleta = colores(foto); siembra(); }
      o.frente = new ShaderMaterial({
        vertexShader: vertice,
        fragmentShader: frente,
        uniforms: {
          uFoto: { value: o.textura },
          uPixel: { value: new Vector2(1 / foto.width, 1 / foto.height) },
          uForma: { value: forma },
          uPinta: { value: o.pinta },
          uPunto: { value: new Vector2(-9, -9) },
          uLuz: { value: LUZ.clone() },
          uOjo: { value: new Vector3(0, 0, 1) },
          uGiro: { value: 0 },
          uNiebla: { value: 0 },
          uTiempo: { value: 0 },
        },
      });
      o.reverso = new ShaderMaterial({ vertexShader: vertice, fragmentShader: reverso, uniforms: { uForma: { value: forma } } });
      o.malla = new Mesh(caja, [canto[0], canto[1], canto[2], canto[3], o.frente, o.reverso]);
      o.sombra = new Mesh(plano, matSombra);
      o.sombra.renderOrder = -1;
      escena.add(o.sombra, o.malla);
      o.img.style.opacity = 0;
      if (o.portal || o.puerta || o.vuelo) abre(o); // estas se van a atravesar: sus pinceladas, listas cuanto antes
      pide();
    } catch {
      o.fallo = true; // esta obra se queda como imagen normal
    }
    o.cargando = false;
  }

  // Prepara las pinceladas de una obra: necesita su mapa de profundidad.
  async function abre(o) {
    if (!o.figura.dataset.prof) o.sinNube = true;
    if (o.nube || o.abriendo || !o.malla || o.sinNube) return;
    o.abriendo = true;
    try {
      const mapa = await createImageBitmap(await (await fetch(o.figura.dataset.prof)).blob());
      if (!o.malla) throw 0; // se alejó mientras cargaba
      o.prof = textura(mapa);
      o.pincel = new ShaderMaterial({
        vertexShader: pincelVertice,
        fragmentShader: pincelFragmento,
        uniforms: { uFoto: { value: o.textura }, uProf: { value: o.prof }, uAbre: { value: 0 }, uCentro: { value: 0 }, uTam: { value: 1 }, uFondo: { value: FONDO }, uPaso: { value: 1 / LADO } },
      });
      o.nube = new Points(rejilla, o.pincel);
      o.nube.frustumCulled = false;
      o.nube.visible = false;
      escena.add(o.nube);
      pide();
    } catch { o.sinNube = true; /* sin mapa, la obra se queda plana */ }
    o.abriendo = false;
  }

  function desmonta(o) {
    if (!o.malla) return;
    o.img.style.opacity = '';
    escena.remove(o.malla, o.sombra);
    if (o.nube) { escena.remove(o.nube); o.pincel.dispose(); o.prof.image.close?.(); o.prof.dispose(); }
    o.textura.image.close?.();
    o.textura.dispose();
    o.frente.dispose();
    o.reverso.dispose();
    o.malla = o.sombra = o.textura = o.frente = o.reverso = o.nube = o.pincel = o.prof = null;
  }

  // Los colores de las pinceladas sueltas se toman de la primera obra que se monta.
  function colores(foto) {
    const c = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d', { willReadFrequently: true });
    c.drawImage(foto, 0, 0, 16, 16);
    const d = c.getImageData(0, 0, 16, 16).data;
    return Array.from({ length: 256 }, (_, i) => [d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255]);
  }
  // Repartidas a lo largo de toda la pared, en una franja arriba y otra abajo para no
  // tapar ni obra ni texto, y a distintas distancias: al avanzar, unas corren más que otras.
  function siembra() {
    if (!paleta || !ancho) return;
    if (sueltas) { escena.remove(sueltas); sueltas.geometry.dispose(); }
    const largo = pared.scrollWidth;
    const portal = pared.querySelector('.portal');
    const salida = portal ? portal.offsetLeft + portal.offsetWidth - ancho / 2 : 0; // donde sales del cuadro
    const n = Math.min(tactil ? 420 : 900, Math.round((largo / ancho) * (tactil ? 6 : 10)));
    // Los pasos de una sección a otra: ahí se juntan, también cerca de la cámara, y se cruzan al pasar.
    const pasos = [...pared.children].filter((el, i, todos) => i && el.dataset.seccion && el.dataset.seccion !== todos[i - 1].dataset.seccion).map((el) => el.offsetLeft);
    const pos = new Float32Array(n * 3), tinta = new Float32Array(n * 3), rasgo = new Float32Array(n * 2);
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646; // siempre el mismo reparto
    for (let i = 0; i < n; i++) {
      const junto = portal && i < n / 4; // una de cada cuatro te espera al salir del cuadro
      const umbral = !junto && pasos.length && i < n * 0.62;
      const x = junto ? salida + (azar() - 0.5) * ancho * 1.5 : umbral ? pasos[i % pasos.length] + (azar() - 0.5) * ancho * 0.17 : mezcla(portal ? ancho * 1.1 : ancho * 0.3, largo, azar());
      const z = umbral ? mezcla(-820, 640, azar()) : mezcla(-820, 260, azar() * azar());
      const banda = umbral ? (azar() - 0.5) * alto * 0.96 : (azar() < 0.5 ? -1 : 1) * mezcla(0.33, 0.5, azar()) * alto;
      pos.set([x, (banda * (FONDO - z)) / FONDO + (banda < 0 ? alto * 0.06 : 0), z], i * 3);
      tinta.set(paleta[Math.floor(azar() * paleta.length)], i * 3);
      rasgo.set([azar(), mezcla(30, 120, azar() * azar())], i * 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('tinta', new BufferAttribute(tinta, 3));
    g.setAttribute('rasgo', new BufferAttribute(rasgo, 2));
    sueltas = new Points(g, matSuelta);
    sueltas.frustumCulled = false;
    escena.add(sueltas);
  }

  function mide() {
    ancho = lienzo.clientWidth;
    alto = lienzo.clientHeight;
    render.setPixelRatio(Math.min(devicePixelRatio, 2));
    render.setSize(ancho, alto, false);
    camara.fov = (2 * Math.atan(alto / 2 / FONDO) * 180) / Math.PI;
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
    matSuelta.uniforms.uRatio.value = render.getPixelRatio();
    matSuelta.uniforms.uAspecto.value = ancho / alto;
    siembra();
  }

  function cuadro(ahora) {
    pendiente = false;
    const dt = Math.min((ahora - antes) / 1000 || 0, 0.05);
    antes = ahora;
    const t = ahora / 1000;
    let sigue = false;

    // El impulso del scroll hace que los lienzos se ladeen y vuelvan, como colgados.
    const x = pared.scrollLeft;
    const impulso = dt ? limita((xAntes - x) / dt / 4500, -0.32, 0.32) : 0;
    xAntes = x;
    vaiven += (impulso - vaiven) * (1 - Math.exp(-dt * 7));
    if (Math.abs(vaiven) > 0.002 || impulso) sigue = true; else vaiven = 0;

    // El ratón mueve un poco el punto de vista: los cantos y las sombras delatan el volumen.
    const mx = raton.nx * 90, my = -raton.ny * 55;
    mira.x += (mx - mira.x) * (1 - Math.exp(-dt * 5));
    mira.y += (my - mira.y) * (1 - Math.exp(-dt * 5));
    if (Math.abs(mx - mira.x) + Math.abs(my - mira.y) > 0.3) sigue = true;
    camara.position.set(mira.x, mira.y, FONDO);
    camara.lookAt(0, 0, 0);
    if (sueltas) {
      sueltas.position.x = -x - ancho / 2;
      matSuelta.uniforms.uVaiven.value = vaiven;
      matSuelta.uniforms.uTiempo.value = t;
      matSuelta.uniforms.uRaton.value.set(raton.nx, -raton.ny, raton.x >= 0 ? 1 : 0);
    }

    for (const o of obras) {
      const r = o.img.getBoundingClientRect();
      if (!(r.right > -ancho && r.left < ancho * 2)) { desmonta(o); continue; }
      if (o.fallo) continue;
      monta(o);
      if (!o.malla) continue; // la foto aún está bajando; al llegar vuelve a pedir dibujo

      let cx = r.left + r.width / 2 - ancho / 2;
      let cy = alto / 2 - (r.top + r.height / 2);
      let escala = 1, fondo = 0, giroX = 0, abreP = 0, hondo = 0, niebla = 0, fuera = false;
      const lado = cx / (ancho / 2); // -1 borde izquierdo · 0 centro · 1 borde derecho
      const grosor = limita(r.width * 0.04, 14, 34);
      // Pared curva: lo que tienes delante está de frente; lo que entra o se va, girado hacia ti.
      let giro = -Math.sign(lado) * suave(0.22, 1.5, Math.abs(lado)) * 1.05 + vaiven;

      if (o.portal) {
        // La página abre dentro del cuadro de portada, entre sus pinceladas, y la cámara
        // retrocede hasta verlo entero, colgado en la pared.
        if (o.entrada === 1 && (o.sinNube || r.right < 0 || r.left > ancho || document.documentElement.classList.contains('lista'))) o.entrada = 0; // sin pinceladas, fuera de vista o ya enseñada: sin entrada
        if (o.nube && o.entrada > 0) window.__entra = true;
        if (o.nube) o.entrada = Math.max(0, o.entrada - dt / 3.4);
        const e = suave(0, 1, 1 - o.entrada);
        const p = (1 - e) * 0.6;
        const centra = suave(0, 0.3, p);
        o.pinta = 1;
        hondo = o.nube ? suave(0, 0.2, p) : 1; // hasta que están las pinceladas no se enseña nada
        cx = mezcla(cx, 0, centra);
        cy = mezcla(cy, 0, centra);
        escala = mezcla(1, Math.max(ancho / r.width, alto / r.height) * 1.08, centra);
        giro = mezcla(giro, raton.nx * 0.12, centra);
        giroX = centra * raton.ny * 0.08;
        abreP = suave(0, 0.5, p) * 1900;
        fondo = Math.pow(limita((p - 0.08) / 0.92, 0, 1), 1.35) * (FONDO + 1250);
        if (o.entrada > 0) sigue = true;
        if (o.entrada < 0.3) document.documentElement.classList.add('lista'); // ya se ve el cuadro: entra la marca
      } else if (o.vuelo) {
        // Obra: los cuadros cuelgan uno detrás de otro. El que toca está de frente; al avanzar
        // llena la pantalla, se deshace en pinceladas, lo atraviesas y detrás te espera el siguiente.
        const vr = o.vuelo.getBoundingClientRect();
        const p = limita(-vr.left / Math.max(1, vr.width - ancho), 0, 1);
        const d = o.iv - p * o.nv; // cuántos cuadros faltan hasta este
        const q = limita((-d - 0.16) / 0.84, 0, 1); // cuánto llevas atravesado de este
        const lejos = Math.max(d, 0);
        const centra = suave(0, 0.3, q);
        hondo = d <= -0.999 ? -1 : suave(0, 0.2, q);
        escala = mezcla(1, Math.max(ancho / r.width, alto / r.height) * 1.08, centra);
        cx = mezcla(cx, 0, centra);
        cy = mezcla(cy, 0, centra);
        fondo = d > 0 ? -lejos * 1500 : Math.pow(limita((q - 0.08) / 0.92, 0, 1), 1.35) * (FONDO + 1250);
        abreP = suave(0, 0.5, q) * 1900;
        giro = (vaiven * 0.5 + raton.nx * 0.07) * (1 - centra) + raton.nx * 0.12 * centra;
        giroX = raton.ny * 0.06;
        // Los que esperan detrás no asoman hasta que la sala ocupa la pantalla.
        const asoma = d > 0.5 ? suave(0.12, 0, vr.left / ancho) : 1;
        niebla = mezcla(1, limita(lejos / 2.4, 0, 0.85), asoma);
        fuera = d > 2.4 || asoma === 0;
        escribe(o, d > 0.5 ? 0 : q);
        if (vr.left < ancho * 0.75) o.meta = 1; // al entrar en la sala se pintan todos, los de delante antes
        o.pinta += (o.meta - o.pinta) * (1 - Math.exp(-dt * 1.7 / (1 + lejos * 0.8)));
        if (o.meta - o.pinta > 0.002) sigue = true; else o.pinta = o.meta;
      } else if (o.proceso) {
        // Proceso: el avance pinta el cuadro, del lápiz al oro (y lo despinta si vuelves).
        const pr = o.proceso.getBoundingClientRect();
        const p = limita(-pr.left / Math.max(1, pr.width - ancho), 0, 1);
        o.pinta = limita(p / 0.9, 0, 1);
        giro = mezcla(giro, Math.sin(t * 0.7) * 0.24 + raton.nx * 0.1, suave(0.82, 1, p)); // al final se mece para que el oro brille
      } else {
        // Se pinta según entra por la derecha y ya no se despinta.
        o.meta = Math.max(o.meta, limita((ancho * 0.96 - r.left) / (ancho * (tactil ? 0.55 : 0.5)), 0, 1));
        o.pinta += (o.meta - o.pinta) * (1 - Math.exp(-dt * 1.9));
        if (o.meta - o.pinta > 0.002) sigue = true; else o.pinta = o.meta;
      }
      if (o.puerta) {
        // Puerta de una exposición: el cuadro llena la pantalla, se abre y lo cruzas.
        if (o === cruzando) { o.cruza = Math.min(1, o.cruza + dt / 1.25); sigue = o.cruza < 1 || sigue; }
        if (o.cruza) {
          const c = o.cruza, centra = suave(0, 0.35, c);
          hondo = suave(0, 0.22, c);
          cx = mezcla(cx, 0, centra);
          cy = mezcla(cy, 0, centra);
          escala = mezcla(1, Math.max(ancho / r.width, alto / r.height) * 1.08, centra);
          giro = mezcla(giro, 0, centra);
          abreP = suave(0, 0.6, c) * 1700;
          fondo = Math.pow(c, 1.6) * (FONDO + 1150);
        }
      }
      if (cruzando && o !== cruzando) hondo = -1; // al cruzar una puerta, lo demás desaparece

      const plana = hondo >= 0 && hondo < 0.12;
      o.malla.visible = plana && !fuera;
      o.sombra.visible = plana && hondo < 0.02 && !o.vuelo;
      o.malla.position.set(cx, cy, fondo - grosor / 2);
      o.malla.scale.set(r.width * escala, r.height * escala, grosor);
      o.malla.rotation.set(giroX, giro, 0);
      const lejos = (FONDO + PARED) / FONDO; // la sombra cae en una pared lejana: un lienzo girado nunca la atraviesa
      o.sombra.position.set((cx + 18 + Math.sin(giro) * 30) * lejos, (cy - 24) * lejos, -PARED);
      o.sombra.scale.set(r.width * escala * lejos * (1.14 + fondo / 900) * Math.max(0.25, Math.abs(Math.cos(giro))), r.height * escala * lejos * (1.14 + fondo / 900), 1);

      const u = o.frente.uniforms;
      u.uPinta.value = o.pinta;
      u.uNiebla.value = niebla;
      u.uTiempo.value = t;
      u.uGiro.value = Math.min(1, Math.abs(giro) * 1.6);
      u.uLuz.value.copy(LUZ).applyAxisAngle(EJE, -giro);
      u.uOjo.value.set(0, 0, 1).applyAxisAngle(EJE, -giro);
      if (raton.x >= 0) u.uPunto.value.set((raton.x - r.left) / r.width, (raton.y - r.top) / r.height);

      if (hondo > 0) abre(o);
      if (o.nube) {
        o.nube.visible = hondo > 0.001;
        o.nube.position.set(cx, cy, fondo + 1);
        o.nube.scale.set(r.width * escala, r.height * escala, 1);
        o.nube.rotation.set(giroX, giro, 0);
        const v = o.pincel.uniforms;
        v.uAbre.value = abreP;
        v.uCentro.value = 0.38 * suave(0.12, 0.45, hondo); // al abrirse, lo lejano retrocede y lo cercano viene
        v.uTam.value = ((r.width * escala) / LADO) * 2.2 * render.getPixelRatio() * suave(0, 0.12, hondo);
      } else if (hondo > 0.12 && !(o.portal && o.entrada === 1)) {
        o.malla.visible = true; // sin pinceladas todavía: se queda el lienzo
      }
    }
    // La pared curva también dobla los textos: lo que entra o sale gira igual que los lienzos.
    for (const el of tablas) {
      const lado = (el.offsetLeft + el.offsetWidth / 2 - x - ancho / 2) / (ancho / 2);
      const g = Math.abs(lado) > 2.6 ? 0 : -Math.sign(lado) * suave(0.22, 1.5, Math.abs(lado)) * 1.05 + vaiven;
      const giro = Math.abs(g) < 0.003 ? '' : `rotateY(${g.toFixed(3)}rad)`;
      if (el.dataset.giro !== giro) el.style.transform = el.dataset.giro = giro;
    }
    render.render(escena, camara);
    if (sigue) pide(); else if (sueltas?.visible) lento();
  }
  // Solo se dibuja cuando algo cambia: nada de 60 fotogramas por segundo en reposo.
  // En reposo las pinceladas sueltas siguen flotando, a medio gas (unos 30 por segundo)
  // para no gastar batería; con la pestaña oculta el navegador lo para solo.
  let espera = 0;
  const pide = () => {
    if (espera) { clearTimeout(espera); espera = 0; pendiente = false; }
    pendiente || (pendiente = true, requestAnimationFrame(cuadro));
  };
  const lento = () => {
    if (pendiente) return;
    pendiente = true;
    espera = setTimeout(() => { espera = 0; requestAnimationFrame(cuadro); }, 20);
  };

  // Lo que Anna cuenta de cada cuadro de «Obra»: al abrirse, sus palabras salen del fondo de la
  // pintura, se quedan para leerlas y, al seguir, pasan a tu lado una a una hasta el cuadro siguiente.
  const letras = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'letras', ariaHidden: 'true' }));
  const parrafo = letras.appendChild(document.createElement('p'));
  let escrito = null;
  function escribe(o, q) {
    o.dicho ??= o.img.closest('.pieza')?.querySelector('.dicho')?.textContent.trim().split(/\s+/) ?? [];
    const ve = o.dicho.length ? suave(0.26, 0.4, q) * (1 - suave(0.97, 1, q)) : 0;
    if (!ve) {
      if (escrito === o) { escrito = null; letras.style.visibility = ''; }
      return;
    }
    if (escrito !== o) {
      escrito = o;
      parrafo.replaceChildren(...o.dicho.map((w, k) => Object.assign(document.createElement('span'), { textContent: w + (k < o.dicho.length - 1 ? ' ' : '') })));
      letras.style.visibility = 'visible';
    }
    letras.style.setProperty('--vela', (ve * (1 - suave(0.6, 0.85, q))).toFixed(3));
    const n = o.dicho.length;
    [...parrafo.children].forEach((s, k) => {
      const azar = ((k * 7919) % 13) / 13; // cada palabra, a su distancia
      const sale = limita((q - 0.56 - (k / n) * 0.2) / 0.2, 0, 1); // las primeras pasan antes
      const z = -(160 + azar * 340) * (1 - suave(0.26, 0.56, q)) + sale * sale * 830;
      s.style.transform = `translateZ(${z.toFixed(1)}px)`;
      s.style.opacity = (suave(0.26 + azar * 0.07, 0.4 + azar * 0.07, q) * (1 - suave(0.2, 0.7, sale))).toFixed(3);
    });
  }

  lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); obras.forEach(desmonta); });
  lienzo.addEventListener('webglcontextrestored', pide);
  pared.addEventListener('scroll', pide, { passive: true });
  addEventListener('resize', () => { mide(); pide(); });
  // Solo con ratón: con el dedo no hay puntero que seguir.
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    Object.assign(raton, { x: e.clientX, y: e.clientY, nx: (e.clientX / ancho) * 2 - 1, ny: (e.clientY / alto) * 2 - 1 });
    pide();
  }, { passive: true });
  document.addEventListener('cuadro:cruza', (e) => {
    cruzando = obras.find((o) => o.img === e.detail) ?? null;
    pide();
  });
  document.addEventListener('cuadro:reinicia', () => {
    cruzando = null;
    obras.forEach((o) => (o.cruza = 0));
    pide();
  });
  figuras.forEach((img) => img.complete || img.addEventListener('load', pide, { once: true }));
  document.documentElement.classList.add('gl');
  mide();
  pide();
}
