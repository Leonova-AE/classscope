import { defineConfig } from 'vite';

export default defineConfig({
  base: '/classscope/',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 10000
  }
});
