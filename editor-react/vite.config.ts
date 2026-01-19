import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Minimal Vite config - dev server only, no build output committed
export default defineConfig({
  plugins: [react()],
  server: {
    port: 8080,
    host: '0.0.0.0', // Accessible from Docker
    watch: {
      usePolling: true,
      interval: 1000,
    },
  },
});
