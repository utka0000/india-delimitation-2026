import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` -> normal multi-file build in dist/
// `npm run build:single` -> one self-contained dist-single/index.html (used for the hosted preview)
export default defineConfig(({ mode }) => ({
  base: './', // relative paths so the build works on GitHub Pages under /<repo>/
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 2000 },
}));
