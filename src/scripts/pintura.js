// Cada obra se pinta al llegar: primero el lápiz, luego el color y al final el oro.
// Un único shader sobre la foto tal cual: no hay que preparar nada por cuadro.
// Al terminar se ve la foto exacta, sin filtro.
import { WebGLRenderer, Scene, OrthographicCamera, PlaneGeometry, Mesh, ShaderMaterial, Texture, Vector2, LinearFilter, NoColorSpace, LinearSRGBColorSpace } from 'three';

const vertice = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = vec2(uv.x, 1.0 - uv.y); // la foto entra sin voltear
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const fragmento = /* glsl */ `
  precision highp float;
  uniform sampler2D uFoto;
  uniform vec2 uPixel;   // tamaño de un píxel de la foto
  uniform float uForma;  // ancho / alto
  uniform float uPinta;  // 0 lino · 1 obra terminada
  uniform vec2 uLuz;     // de dónde viene la luz, en coordenadas de la obra
  varying vec2 vUv;

  float gris(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y);
  }
  float manchas(vec2 p) { return 0.55 * ruido(p) + 0.3 * ruido(p * 2.1 + 7.0) + 0.15 * ruido(p * 4.3 + 19.0); }
  float borde(vec2 uv) {
    vec2 d = uPixel * max(1.0, 0.0011 / uPixel.y); // trazo igual de fino en fotos grandes y pequeñas
    float a = gris(texture2D(uFoto, uv + d * vec2(-1, -1)).rgb), b = gris(texture2D(uFoto, uv + d * vec2(0, -1)).rgb), c = gris(texture2D(uFoto, uv + d * vec2(1, -1)).rgb);
    float e = gris(texture2D(uFoto, uv + d * vec2(-1, 0)).rgb), g = gris(texture2D(uFoto, uv + d * vec2(1, 0)).rgb);
    float h = gris(texture2D(uFoto, uv + d * vec2(-1, 1)).rgb), i = gris(texture2D(uFoto, uv + d * vec2(0, 1)).rgb), j = gris(texture2D(uFoto, uv + d * vec2(1, 1)).rgb);
    return length(vec2(c + 2.0 * g + j - a - 2.0 * e - h, h + 2.0 * i + j - a - 2.0 * b - c));
  }

  void main() {
    vec3 foto = texture2D(uFoto, vUv).rgb;
    vec2 p = vec2(vUv.x * uForma, vUv.y);

    // 1 · Lápiz: el dibujo aparece de izquierda a derecha, como trazado a mano.
    float trazo = smoothstep(0.0, 0.5, uPinta) * 1.5 - vUv.x - 0.3 * ruido(p * 5.0);
    float lapiz = smoothstep(0.16, 0.62, borde(vUv)) * smoothstep(0.0, 0.15, trazo) * (0.75 + 0.25 * ruido(vUv / uPixel * 0.5));
    vec2 orilla = smoothstep(vec2(0.0), vec2(0.02), vUv) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - vUv);
    lapiz *= orilla.x * orilla.y; // el canto de la foto no es dibujo

    // 2 · Color: entra a manchas, con pinceladas más largas que anchas.
    float mancha = 0.2 + 0.8 * manchas(p * vec2(2.2, 5.5));
    float avance = smoothstep(0.28, 1.0, uPinta) * 1.3 - 0.05;
    float color = smoothstep(mancha - 0.2, mancha + 0.05, avance);
    float humedo = color * (1.0 - color) * 4.0; // cerco oscuro donde la pintura aún está fresca

    // 3 · Oro: solo brilla lo que en la foto es dorado, hacia donde está la luz.
    float dorado = smoothstep(0.16, 0.34, min(foto.r, foto.g) - foto.b) * smoothstep(0.6, 0.82, foto.r) * smoothstep(0.0, 0.07, foto.r - foto.g);
    vec2 d = (vUv - uLuz) * vec2(uForma, 1.0);
    float brillo = dorado * exp(-dot(d, d) * 7.0) * (0.55 + 0.9 * ruido(vUv / uPixel * 0.35 + uLuz * 9.0)) * smoothstep(0.85, 1.0, uPinta);

    vec3 tono = mix(vec3(0.33, 0.32, 0.3), foto * (1.0 - 0.14 * humedo), color) + vec3(1.0, 0.9, 0.62) * brillo * 0.6;
    gl_FragColor = vec4(tono, mix(lapiz * 0.6, 1.0, color));
  }`;

export function pinta(pared) {
  const lienzo = document.getElementById('lienzo');
  const figuras = [...pared.querySelectorAll('.obra img')];
  if (!figuras.length) return;

  const render = new WebGLRenderer({ canvas: lienzo, alpha: true, antialias: false, powerPreference: 'low-power' });
  render.outputColorSpace = LinearSRGBColorSpace; // los colores de la foto pasan sin tocar
  render.setClearColor(0x000000, 0);
  const escena = new Scene();
  const camara = new OrthographicCamera();
  const plano = new PlaneGeometry(1, 1);
  const tactil = matchMedia('(pointer: coarse)').matches;
  const raton = new Vector2(-1, -1);
  let ancho = 0, alto = 0, pendiente = false, antes = 0;

  const obras = figuras.map((img) => ({ img, malla: null, textura: null, pinta: 0, meta: 0 }));

  async function monta(o) {
    if (o.malla || o.cargando || !o.img.complete || !o.img.naturalWidth) return;
    o.cargando = true;
    try {
      // Mapa de bits a su tamaño real: la etiqueta <img> informa del tamaño en pantalla, no del de la foto.
      const foto = await createImageBitmap(o.img);
      o.textura = new Texture(foto);
      o.textura.colorSpace = NoColorSpace;
      o.textura.flipY = false;
      o.textura.minFilter = o.textura.magFilter = LinearFilter;
      o.textura.generateMipmaps = false;
      o.textura.needsUpdate = true;
      o.malla = new Mesh(plano, new ShaderMaterial({
        vertexShader: vertice,
        fragmentShader: fragmento,
        transparent: true,
        depthTest: false,
        uniforms: {
          uFoto: { value: o.textura },
          uPixel: { value: new Vector2(1 / foto.width, 1 / foto.height) },
          uForma: { value: foto.width / foto.height },
          uPinta: { value: o.pinta },
          uLuz: { value: new Vector2(0.5, 0.5) },
        },
      }));
      escena.add(o.malla);
      o.img.style.opacity = 0;
      pide();
    } catch {
      o.fallo = true; // esta obra se queda como imagen normal
    }
    o.cargando = false;
  }
  function desmonta(o) {
    if (!o.malla) return;
    o.img.style.opacity = '';
    o.textura.image.close?.();
    escena.remove(o.malla);
    o.malla.material.dispose();
    o.textura.dispose();
    o.malla = o.textura = null;
  }

  function mide() {
    ancho = lienzo.clientWidth;
    alto = lienzo.clientHeight;
    render.setPixelRatio(Math.min(devicePixelRatio, 2));
    render.setSize(ancho, alto, false);
    Object.assign(camara, { left: 0, right: ancho, top: 0, bottom: -alto, near: -1, far: 1 });
    camara.updateProjectionMatrix();
  }

  function cuadro(ahora) {
    pendiente = false;
    const dt = Math.min((ahora - antes) / 1000 || 0, 0.05);
    antes = ahora;
    let sigue = false;
    for (const o of obras) {
      const r = o.img.getBoundingClientRect();
      const cerca = r.right > -ancho && r.left < ancho * 2;
      if (!cerca) { desmonta(o); continue; }
      if (o.fallo) continue;
      monta(o);
      if (!o.malla) continue; // la foto aún está bajando; al llegar vuelve a pedir dibujo
      // Se pinta según entra por la derecha y ya no se despinta.
      o.meta = Math.max(o.meta, Math.min(1, (ancho * 0.96 - r.left) / (ancho * (tactil ? 0.55 : 0.5))));
      o.pinta += (o.meta - o.pinta) * (1 - Math.exp(-dt * 1.9));
      if (o.meta - o.pinta > 0.002) sigue = true; else o.pinta = o.meta;
      const u = o.malla.material.uniforms;
      u.uPinta.value = o.pinta;
      // La luz sigue al ratón; con el dedo, cruza la obra a medida que pasa por la pantalla.
      if (raton.x >= 0) u.uLuz.value.set((raton.x - r.left) / r.width, (raton.y - r.top) / r.height);
      else u.uLuz.value.set(1.15 - (r.left + r.width / 2) / ancho * 1.3, 0.3);
      o.malla.position.set(r.left + r.width / 2, -(r.top + r.height / 2), 0);
      o.malla.scale.set(r.width, r.height, 1);
    }
    render.render(escena, camara);
    if (sigue) pide();
  }
  // Solo se dibuja cuando algo cambia: nada de 60 fotogramas por segundo en reposo.
  const pide = () => pendiente || (pendiente = true, requestAnimationFrame(cuadro));

  lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); obras.forEach(desmonta); });
  lienzo.addEventListener('webglcontextrestored', pide);
  pared.addEventListener('scroll', pide, { passive: true });
  addEventListener('resize', () => { mide(); pide(); });
  if (!tactil) addEventListener('pointermove', (e) => { raton.set(e.clientX, e.clientY); pide(); }, { passive: true });
  figuras.forEach((img) => img.complete || img.addEventListener('load', pide, { once: true }));
  mide();
  pide();
}
