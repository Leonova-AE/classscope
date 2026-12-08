import { defineConfig } from 'vite';

// TypeScript Compiler API поставляется пакетом typescript и собирается в браузерный
// бандл, поэтому размер чанка большой — это ожидаемо и не является ошибкой.
export default defineConfig({
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 10000
  }
});
