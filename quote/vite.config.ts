import { defineConfig } from 'vite';
import { join } from 'node:path';

const root = import.meta.dirname;
export default defineConfig({ root, base: './', build: { outDir: join(root, '../dist/quote'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: [join(root, 'index.html'), join(root, 'studio/index.html')] } } });
