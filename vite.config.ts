import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// BASE lets the static build live under a sub-path, e.g. BASE=/matchdesk/ for GitHub Pages.
export default defineConfig({
  base: process.env.BASE ?? '/',
  plugins: [react()],
  // UI5's component barrel registers every custom element, so the main chunk is ~340 kB gzipped.
  build: { chunkSizeWarningLimit: 1600 },
  server: {
    port: 5180,
    proxy: { '/api': 'http://localhost:8787' },
  },
})
