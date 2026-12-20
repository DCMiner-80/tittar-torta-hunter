// Serves the built game (dist/client) to other devices on your network.
// Usage: bun run share            (after: bun run build)
//        node scripts/share.mjs --port 8080 --host 0.0.0.0
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const port = Number(getArg('--port', process.env.PORT || 8080))
const host = getArg('--host', process.env.HOST || '0.0.0.0')
const root = fileURLToPath(new URL('../dist/client', import.meta.url))

if (!existsSync(join(root, 'index.html'))) {
  console.error('No build found. Run "bun run build" first, then "bun run share".')
  process.exit(1)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
}

const server = createServer((req, res) => {
  let urlPath = '/'
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  } catch {
    res.writeHead(400)
    res.end('Bad request')
    return
  }
  let file = normalize(join(root, urlPath))
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  try {
    const data = readFileSync(file)
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Try another one: node scripts/share.mjs --port 8081`)
  } else {
    console.error(`Could not start the server: ${err.message}`)
  }
  process.exit(1)
})

server.listen(port, host, () => {
  console.log(`\nTIT-TAR is being served on port ${port}.`)
  console.log(`On this computer:  http://127.0.0.1:${port}`)
  if (host === '0.0.0.0' || host === '::') {
    const ips = []
    for (const list of Object.values(networkInterfaces())) {
      for (const n of list || []) {
        if (n.family === 'IPv4' && !n.internal) ips.push(n.address)
      }
    }
    if (ips.length) {
      console.log('\nSend one of these links to a friend on the same Wi-Fi:')
      for (const ip of ips) console.log(`  http://${ip}:${port}`)
    } else {
      console.log('\nNo network address found. Connect this computer to Wi-Fi or a router first.')
    }
    console.log('\nWindows may ask to let Node.js through the firewall. Allow it on private networks.')
    console.log('Keep this window open while your friend plays. Press Ctrl+C to stop.\n')
  }
})
