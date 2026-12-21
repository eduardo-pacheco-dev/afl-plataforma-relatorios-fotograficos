import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    cssCodeSplit: false,
    // Fontes locais entram como data URI no CSS. O build-gas remove os
    // @font-face do CDN da IBM e divide o restante em partials do Apps Script.
    assetsInlineLimit: 100_000_000,
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
  },
});
