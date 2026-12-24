import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const srcDir = decodeURIComponent(new URL('./src', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:)/,
  '$1'
);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': srcDir,
    },
    dedupe: ['three', 'react', 'react-dom'],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/[\\/]node_modules[\\/](three-stdlib|troika-[^\\/]+|@use-gesture)[\\/]/.test(id)) {
            return 'three-extras';
          }
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return 'three-core';
          if (/[\\/]node_modules[\\/](gsap|framer-motion)[\\/]/.test(id)) return 'motion';
          if (/[\\/]node_modules[\\/]@supabase[\\/]/.test(id)) return 'supabase';
          return undefined;
        },
      },
    },
  },
});
