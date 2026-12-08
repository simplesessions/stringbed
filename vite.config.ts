import { defineConfig } from 'vite';

export default defineConfig({
  root: 'site',
  base: '/',
  publicDir: '../assets',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
