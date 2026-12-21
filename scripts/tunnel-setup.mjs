// One-time setup for the fixed, easy-to-remember game link (named Cloudflare tunnel).
// Run this after the domain in scripts/named-tunnel.json is Active in Cloudflare:
//   bun run tunnel:setup
// It signs in to Cloudflare in the browser when needed, creates the tunnel,
// points the hostname at it and saves the tunnel UUID in scripts/named-tunnel.json.
// After that, "bun run friend" and "bun run friend:stay" always use the fixed link.
// Use "node scripts/tunnel-setup.mjs --check" to only print what is missing.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const checkOnly = process.argv.includes('--check')
const cfDir = join(homedir(), '.cloudflared')
const cfHome = join(root, '.tools', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared')

function fail(msg) {
  console.error(msg)
  process.exit(1)
}

const cfgPath = join(root, 'scripts', 'named-tunnel.json')
if (!existsSync(cfgPath)) fail('Missing scripts/named-tunnel.json.')
let cfg
try {
  cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
} catch {
  fail('scripts/named-tunnel.json is not valid JSON.')
}
if (!cfg.hostname || !cfg.tunnel) fail('scripts/named-tunnel.json needs "hostname" and "tunnel".')

if (!existsSync(cfHome)) {
  fail('The tunnel client is missing. Run "bun run friend" once to download it, then run "bun run tunnel:setup" again.')
}

const certFile = join(cfDir, 'cert.pem')
const credFile = cfg.uuid ? join(cfDir, `${cfg.uuid}.json`) : ''

if (checkOnly) {
  console.log(
    JSON.stringify(
      {
        cloudflared: cfHome,
        hostname: cfg.hostname,
        tunnel: cfg.tunnel,
        uuid: cfg.uuid || null,
        signedIn: existsSync(certFile),
        credentials: Boolean(credFile) && existsSync(credFile),
      },
      null,
      2,
    ),
  )
  process.exit(0)
}

function run(args) {
  return spawnSync(cfHome, args, { cwd: root, encoding: 'utf8' })
}

// 1. Sign in to Cloudflare (opens the browser) and pick the domain.
if (!existsSync(certFile)) {
  console.log(`Opening Cloudflare sign-in in your browser. Pick the domain ${cfg.hostname} and allow access.`)
  const login = spawnSync(cfHome, ['tunnel', 'login'], { cwd: root, stdio: 'inherit' })
  if (login.status !== 0 || !existsSync(certFile)) {
    fail('Cloudflare sign-in did not finish. Check that the domain is Active in Cloudflare, then run "bun run tunnel:setup" again.')
  }
}

// 2. Find the tunnel by name, or create it.
let uuid = ''
const list = run(['tunnel', 'list', '--output', 'json'])
if (list.status === 0) {
  try {
    const tunnels = JSON.parse(list.stdout)
    const found = tunnels.find((t) => t.name === cfg.tunnel)
    if (found) uuid = found.id
  } catch {
    // create it below
  }
}
if (!uuid) {
  const created = run(['tunnel', 'create', cfg.tunnel])
  const text = `${created.stdout || ''}\n${created.stderr || ''}`
  const m = text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
  if (created.status !== 0 || !m) fail('Could not create the tunnel:\n' + text.trim())
  uuid = m[0]
}
if (!existsSync(join(cfDir, `${uuid}.json`))) {
  fail(`Tunnel credentials file is missing: ${join(cfDir, `${uuid}.json`)}`)
}
cfg.uuid = uuid
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n')

// 3. Point the hostname at the tunnel (adds a DNS record in the Cloudflare zone).
const route = run(['tunnel', 'route', 'dns', '--overwrite-dns', uuid, cfg.hostname])
const rtext = `${route.stdout || ''}\n${route.stderr || ''}`.trim()
if (route.status !== 0) fail(`Could not set the DNS route for ${cfg.hostname}:\n${rtext}`)

console.log(`Fixed address is ready: https://${cfg.hostname}`)
console.log('Run "bun run friend" or "bun run friend:stay" to share it.')
