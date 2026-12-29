import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const lanProxy = {
  '/api/lan': {
    target: 'http://127.0.0.1:8787',
    changeOrigin: true,
    rewrite: (p: string) => p.replace(/^\/api\/lan/, ''),
  },
};

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/qishan-racer/' : '/',
  plugins: [react()],
  server: {
    port: 5178,
    proxy: lanProxy,
  },
  preview: {
    port: 4173,
    proxy: lanProxy,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2200,
  },
});
