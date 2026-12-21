import { defineConfig } from 'astro/config';

// En GitHub Pages la web cuelga de /anna-banana-demo; en su dominio, de la raíz.
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://viego-growth-marketing.github.io',
  base: process.env.BASE_PATH ?? '/anna-banana-demo',
});
