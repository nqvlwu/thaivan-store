import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Mọi request /api/* được chuyển tiếp tới ASP.NET Core (http://localhost:5080)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5080', changeOrigin: true },
      '/uploads': { target: 'http://localhost:5080', changeOrigin: true },
    },
  },
})
