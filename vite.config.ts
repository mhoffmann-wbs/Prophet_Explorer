import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths, so the build works under GitHub Pages' /Prophet_Explorer/ subpath.
  base: './',
  plugins: [react()],
  // Model fits run in a Web Worker (M3); ES module workers keep imports working in the build.
  worker: { format: 'es' },
})
