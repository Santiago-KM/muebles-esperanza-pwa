import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: realpathSync(fileURLToPath(new URL('.', import.meta.url))),
  base: './',
  server: { proxy: { '/api': 'http://127.0.0.1:4173', '/reporte': 'http://127.0.0.1:4173' } },
  resolve: { alias: [{ find: /^react-native$/, replacement: 'react-native-web' }] },
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    includeAssets: ['icons/*.png'],
    manifest: {
      id: './', name: 'Muebles Esperanza', short_name: 'Esperanza', lang: 'es-MX',
      description: 'Catálogo y operaciones del taller, disponibles sin conexión.',
      start_url: './', scope: './', display: 'standalone',
      theme_color: '#174c3c', background_color: '#f5f6f4',
      icons: [192, 512].map(size => ({ src: `icons/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' })),
    },
    workbox: { globPatterns: ['**/*.{js,css,html,png,woff2}'], navigateFallback: 'index.html', navigateFallbackDenylist: [/^\/api\//, /^\/reporte/], cleanupOutdatedCaches: true },
  })],
});
