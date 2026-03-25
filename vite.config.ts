import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // Keep the Vite dep cache outside node_modules so dev works even if
  // dependencies were installed with the wrong ownership.
  cacheDir: '.vite',
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:3001',
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
