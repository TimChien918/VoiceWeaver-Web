// Builds the single-file demo page into competition-deliverables/web-embed/ (repo root).
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: resolve(here, 'src/embed'),
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: resolve(here, '../competition-deliverables/web-embed'), emptyOutDir: true, assetsInlineLimit: 100000000 },
  server: { port: 5174, host: true },
});
