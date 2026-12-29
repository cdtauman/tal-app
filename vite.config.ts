import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    {
      // The development server needs web sockets; the finished app allows no connection at all.
      name: 'tighten-policy',
      apply: 'build',
      transformIndexHtml: (html) => html.replace(/connect-src [^;]*;/, "connect-src 'self';"),
    },
  ],
  server: { host: '127.0.0.1', port: 5188, strictPort: true, watch: { ignored: ['**/android/**', '**/dist/**'] } },
  build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
