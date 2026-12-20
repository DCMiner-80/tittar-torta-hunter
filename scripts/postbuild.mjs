// Ensures dist/worker/index.js matches deploy.json and strips hidden/sourcemap files
// that Freebuff Sites upload rejects.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const distRoot = fileURLToPath(new URL('../dist', import.meta.url))
const targetWorkerDir = join(distRoot, 'worker')

for (const candidate of ['skyraptor_f22', 'skyraptor-f22']) {
  const srcDir = join(distRoot, candidate)
  if (existsSync(join(srcDir, 'index.js'))) {
    mkdirSync(targetWorkerDir, { recursive: true })
    cpSync(srcDir, targetWorkerDir, { recursive: true })
    break
  }
}

if (!existsSync(join(targetWorkerDir, 'index.js'))) {
  throw new Error('Expected built worker at dist/worker/index.js for deploy.json')
}

function clean(dir) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (name.startsWith('.') || name.endsWith('.map')) {
      rmSync(path, { recursive: true, force: true })
      continue
    }
    if (statSync(path).isDirectory()) clean(path)
  }
}

clean(distRoot)
