import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backend = { target: 'http://localhost:5000', ws: true };

export default defineConfig({
  plugins: [react()],
  css: { postcss: {} },
  // In production the ingress does this split, see k8s/ingress.yaml.
  server: { port: 5173, proxy: { '/api': backend, '/s/': backend, '/socket.io': backend } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
  },
});
