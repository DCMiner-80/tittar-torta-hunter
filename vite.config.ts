import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5192,
    strictPort: false,
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
})
