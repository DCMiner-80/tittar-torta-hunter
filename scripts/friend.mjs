// Share the game with a friend on another network, without publishing it.
// 1. Serves dist/client on 127.0.0.1:8080 (this computer only).
// 2. Opens a Cloudflare tunnel and prints the public https link.
//    - Fixed link: when scripts/named-tunnel.json has "hostname" and "uuid" and
//      the tunnel credentials exist (run "bun run tunnel:setup" once).
//    - Random link: a free Cloudflare Quick Tunnel, used when the fixed named
//      tunnel is not set up yet. The link changes on every start.
// Usage: bun run friend   (after: bun run build)
import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const PORT = 8080

if (!existsSync(join(root, 'dist', 'client', 'index.html'))) {
  console.error('No build found. Run "bun run build" first, then "bun run friend".')
  process.exit(1)
}

// Locate or download the cloudflared tunnel client.
const toolsDir = join(root, '.tools')
const exeName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared'
const cfPath = join(toolsDir, exeName)
if (!existsSync(cfPath)) {
  if (process.platform === 'darwin') {
    console.error('On a Mac, install the tunnel client first: brew install cloudflared')
    process.exit(1)
  }
  const asset = process.platform === 'win32' ? 'cloudflared-windows-amd64.exe' : 'cloudflared-linux-amd64'
  const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`
  console.log(`First run: downloading the tunnel client (cloudflared) ...`)
  let res
  try {
    res = await fetch(url)
  } catch (err) {
    console.error(`Download failed: ${err.message}`)
    process.exit(1)
  }
  if (!res.ok) {
    console.error(`Download failed (HTTP ${res.status}). Check your internet connection.`)
    process.exit(1)
  }
  mkdirSync(toolsDir, { recursive: true })
  writeFileSync(cfPath, Buffer.from(await res.arrayBuffer()))
  if (process.platform !== 'win32') chmodSync(cfPath, 0o755)
  console.log('Tunnel client downloaded.')
}

// Fixed named tunnel? It needs the hostname, the tunnel UUID and its credentials.
function loadNamedTunnel() {
  const cfgPath = join(root, 'scripts', 'named-tunnel.json')
  if (!existsSync(cfgPath)) return null
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
    if (!cfg.hostname || !cfg.uuid) return null
    const credFile = join(homedir(), '.cloudflared', `${cfg.uuid}.json`)
    if (!existsSync(credFile)) return null
    return { hostname: cfg.hostname, uuid: cfg.uuid, credFile }
  } catch {
    return null
  }
}

const named = loadNamedTunnel()
let tunnelArgs
let fixedUrl = null
if (named) {
  // cloudflared needs a small config that maps the hostname to the local game.
  const cfgYml = join(toolsDir, 'cloudflared-named.yml')
  const credPath = named.credFile.replace(/\\/g, '/')
  writeFileSync(
    cfgYml,
    `tunnel: ${named.uuid}\ncredentials-file: ${credPath}\ningress:\n  - hostname: ${named.hostname}\n    service: http://127.0.0.1:${PORT}\n  - service: http_status:404\n`,
  )
  tunnelArgs = ['tunnel', '--config', cfgYml, '--no-autoupdate', 'run']
  fixedUrl = `https://${named.hostname}`
} else {
  tunnelArgs = ['tunnel', '--url', `http://127.0.0.1:${PORT}`, '--no-autoupdate']
}

// 1. Local game server (loopback only; the tunnel connects to it).
const server = spawn(process.execPath, [join(root, 'scripts', 'share.mjs'), '--host', '127.0.0.1', '--port', String(PORT)], {
  stdio: 'ignore',
  cwd: root,
})

// 2. Cloudflare tunnel.
const tunnel = spawn(cfPath, tunnelArgs, {
  stdio: ['ignore', 'pipe', 'pipe'],
  cwd: root,
})

let stopping = false
let announced = false
let out = ''

function stop(code = 0) {
  if (stopping) return
  stopping = true
  try {
    server.kill()
  } catch {
    // already gone
  }
  try {
    tunnel.kill()
  } catch {
    // already gone
  }
  setTimeout(() => process.exit(code), 300)
}

function announce(link) {
  if (announced) return
  announced = true
  console.log('')
  console.log('==========================================================')
  console.log(' Your public game link is ready:')
  console.log(`   ${link}`)
  console.log('==========================================================')
  console.log(' Send this link to your friend. It works on any computer or phone.')
  console.log(' Keep this window open while your friend plays.')
  console.log(' Press Ctrl+C to close the link and stop sharing.')
  console.log('')
  console.log(`GAME_URL=${link}`)
}

function onTunnelData(chunk) {
  if (announced) return
  out = (out + String(chunk)).slice(-6000)
  const m = out.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i)
  if (!m) return
  announce(m[0])
}

tunnel.stdout.on('data', onTunnelData)
tunnel.stderr.on('data', onTunnelData)
if (fixedUrl) announce(fixedUrl)

tunnel.on('exit', (code) => {
  if (stopping) return
  console.error(`The tunnel stopped (code ${code}). Check your internet connection, then run "bun run friend" again.`)
  stop(1)
})

tunnel.on('error', (err) => {
  console.error(`Could not start the tunnel client: ${err.message}`)
  stop(1)
})

server.on('exit', (code) => {
  if (stopping) return
  console.error(`The local game server stopped (code ${code}).`)
  stop(1)
})

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
