import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    open: true,
    proxy: {
      '/api/chat': { target: 'http://localhost:3001', changeOrigin: true },
      '/api/multiplayer': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
  optimizeDeps: { include: ['three'] },
});
