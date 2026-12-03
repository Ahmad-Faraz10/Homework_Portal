import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Express server serves the production build from frontend/dist.
// During local development, /api and /uploads are proxied to the API server.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
