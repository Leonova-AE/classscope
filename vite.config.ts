import { defineConfig } from 'vite';

// TypeScript Compiler API поставляется пакетом typescript и собирается в браузерный
export default defineConfig({
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 10000
  }
});
