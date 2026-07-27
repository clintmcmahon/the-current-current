import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:5090'
    }
  },
  build: {
    outDir: '../TheCurrentCurrent.Api/wwwroot',
    emptyOutDir: true
  }
})
