import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';

export default defineConfig({
  envDir: '.',
  // Rutas relativas: la app funciona en su dominio y bajo /cumplimiento/ del Portal de Seguridad
  base: './',
  build: {
    rollupOptions: {
      input: { app: resolve(__dirname, 'index.html'), monitoreo: resolve(__dirname, 'monitoreo.html') },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // Monitoreo (panel, siempre en línea) no se guarda en caché: así cada cambio se ve al recargar
        globIgnores: ['**/monitoreo.html', '**/assets/monitoreo-*.js', '**/assets/exceljs*.js'],
      },
      manifest: {
        name: 'Cumplimiento DS 024 (QR)',
        short_name: 'DS 024 QR',
        description: 'Checklists de cumplimiento Art. 38 y 44 del DS 024-2016-EM, sin internet',
        lang: 'es-PE',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f7f2e8',
        theme_color: '#1a1917',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
});
