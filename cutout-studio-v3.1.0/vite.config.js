import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

// Два HTML-входа с одним приложением: / (логотипы) и /portraits (портреты).
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        portraits: resolve(__dirname, 'portraits/index.html'),
      },
    },
  },
});
