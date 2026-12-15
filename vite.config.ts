import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serwuje aplikację spod /<repo>/, więc ścieżka bazowa musi się zgadzać.
// W CI nazwa repozytorium przychodzi z BASE_PATH (np. /pdf-insight/).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/pdf-insight/',
  plugins: [react()],
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
})
