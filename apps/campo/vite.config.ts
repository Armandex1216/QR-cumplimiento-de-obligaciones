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
        globIgnores: ['**/capturas/**', '**/monitoreo.html', '**/assets/monitoreo-*.js', '**/assets/exceljs*.js'],
      },
      manifest: {
        id: './',
        name: 'Cumplimiento SSOMA · Pallancata',
        short_name: 'SSOMA QR',
        description: 'Orden y limpieza, inspecciones, VEO, IP, EPP e IPERC desde el celular, con QR por área y sin señal.',
        lang: 'es-PE',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        background_color: '#1a1917',
        theme_color: '#1a1917',
        categories: ['business', 'productivity', 'utilities'],
        prefer_related_applications: false,
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Escanear QR del área', short_name: 'Escanear', url: './?accion=escanear', icons: [{ src: 'icono-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Mis desviaciones', short_name: 'Desviaciones', url: './?accion=desviaciones', icons: [{ src: 'icono-192.png', sizes: '192x192', type: 'image/png' }] },
        ],
        screenshots: [
          { src: 'capturas/inicio.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Tu avance semanal y escáner QR' },
          { src: 'capturas/menu.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Módulos del área' },
          { src: 'capturas/checklist.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Checklist Cumple / No cumple / N/A' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
});
