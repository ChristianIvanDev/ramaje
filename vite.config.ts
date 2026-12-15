/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Publicado en GitHub Pages bajo /ramaje/
  base: process.env.GITHUB_PAGES ? '/ramaje/' : '/',
  plugins: [react()],
  test: { environment: 'node' },
});
