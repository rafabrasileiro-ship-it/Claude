import { defineConfig } from 'vite';
import vivacril from './tools/vite-plugin-vivacril.js';

// Núcleo web único: o mesmo build alimenta o APK (Capacitor Android), o app iOS (Capacitor iOS) e o PWA.
export default defineConfig({
  root: 'web',
  base: './',                                   // caminhos relativos: funciona em capacitor://, https://localhost e subpastas
  publicDir: 'public',
  plugins: [vivacril()],
  build: {
    outDir: '../dist-web',
    emptyOutDir: true,
    target: ['es2020', 'safari15', 'chrome90'],
    chunkSizeWarningLimit: 2000,
  },
  worker: { format: 'iife' },                   // o loader do LiteRT.js usa importScripts: precisa de Worker clássico
  server: { fs: { allow: ['..'] } },
  preview: { port: 4173, host: '127.0.0.1' },
});
