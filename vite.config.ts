import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'web-dist',
    emptyOutDir: true
  }
});