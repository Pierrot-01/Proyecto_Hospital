import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@hhrh/contracts': fileURLToPath(
        new URL('../../packages/contracts/src/index.ts', import.meta.url),
      ),
    },
  },
  server: {
    port: process.env.E2E_API_TARGET ? 5187 : 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.E2E_API_TARGET ?? 'http://localhost:3000', changeOrigin: false },
    },
  },
  build: {
    sourcemap: true,
  },
});
