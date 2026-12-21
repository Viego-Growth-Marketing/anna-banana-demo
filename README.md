# Anna Banana

Prototipo de la web de Anna Banana: un recorrido horizontal por una sala en 3D. Los cuadros son lienzos con volumen que se pintan al llegar, y se puede entrar en ellos: la pintura se abre en pinceladas colocadas en profundidad.

## Editar el contenido

En `/admin` se cambian los textos, las obras, su orden y sus fotos. Cada cambio se guarda en este repositorio y la web se vuelve a publicar sola.

- Las fotos se suben tal cual: se reducen y comprimen al subirlas, y la web genera el tamaño que necesita cada pantalla.
- Una obra sin título o sin foto no se muestra; no rompe la página.

## Desarrollo

```
nvm use
npm install
npm run dev
```

- `src/content/`: lo que se edita desde `/admin` (obras y textos).
- `src/pages/index.astro`: la página. Todo el contenido sale en el HTML.
- `src/scripts/recorrido.js`: scroll horizontal, progreso, audioguía, encargos y entrada a los cuadros.
- `src/scripts/pintura.js`: la escena 3D (three.js). Se carga después y es prescindible: sin WebGL, o con «reducir movimiento» activado, se ven las fotos normales.
- `scripts/profundidad.mjs`: genera el mapa de profundidad de cada foto nueva. Se ejecuta solo antes de compilar.
