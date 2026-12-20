import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}
const localHelper =
  'skyraptor-realtime-' +
  createHash('sha256')
    .update(realpathSync(fileURLToPath(new URL('.', import.meta.url))))
    .digest('hex')
    .slice(0, 12)

export default defineConfig({
  plugins: [
    cloudflare({
      config: {
        durable_objects: {
          bindings: [
            {
              name: 'REALTIME',
              class_name: 'FreebuffRealtime',
              script_name: localHelper,
            },
          ],
        },
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: '127.0.0.1',
    port: 5192,
    strictPort: false,
  },
  build: {
    chunkSizeWarningLimit: 5000,
  },
})
