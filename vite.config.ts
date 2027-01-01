import path from 'node:path'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = process.env.API_ORIGIN ?? 'http://127.0.0.1:2027'

export default defineConfig({
  root: 'web',
  plugins: [react(), tailwind()],
  resolve: { alias: { '@': path.resolve('web/src'), '@shared': path.resolve('shared') } },
  build: { outDir: '../dist/web', emptyOutDir: true, target: 'es2023' },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': { target: api, xfwd: true, headers: {} },
      '/media': api,
      '/ws': { target: api, ws: true, xfwd: true },
    },
  },
})
