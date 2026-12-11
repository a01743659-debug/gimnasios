import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Página suelta para probar la compresión en celulares reales (paso B0 del plan).
export default defineConfig({
  root: 'videotest',
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../dist-videotest', emptyOutDir: true },
})
