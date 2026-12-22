// Serves the built game (dist/client) to other devices on your network.
// Usage: bun run share            (after: bun run build)
//        node scripts/share.mjs --port 8080 --host 0.0.0.0
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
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
const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const dataDir = join(projectRoot, '.tools')
const boardFile = join(dataDir, 'leaderboard.json')
const MAX_ROWS = 2000
const NAME_RE = /^[A-Z0-9]{1,3}$/
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function normalizeRow(r) {
  if (!r || typeof r !== 'object') return null
  const name = typeof r.name === 'string' ? r.name.trim().toUpperCase() : ''
  if (!NAME_RE.test(name)) return null
  const score = Number(r.score)
  const time = Number(r.time)
  const ts = Number(r.ts)
  if (!Number.isFinite(score) || !Number.isFinite(time)) return null
  return {
    name,
    score: Math.round(Math.min(1000000, Math.max(0, score))),
    time: Math.round(Math.min(3600, Math.max(0, time)) * 100) / 100,
    mode: typeof r.mode === 'string' ? r.mode.replace(/[\u0000-\u001f]/g, '').slice(0, 40) : '',
    day: typeof r.day === 'string' && DAY_RE.test(r.day) ? r.day : '',
    run: typeof r.run === 'string' ? r.run.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '',
    ts: Number.isFinite(ts) ? ts : Date.now(),
  }
}

function readBoard() {
  try {
    const data = JSON.parse(readFileSync(boardFile, 'utf8'))
    if (!Array.isArray(data)) return []
    return data.map(normalizeRow).filter(Boolean)
  } catch {
    return []
  }
}

function writeBoard(rows) {
  mkdirSync(dataDir, { recursive: true })
  const tmp = boardFile + '.tmp'
  writeFileSync(tmp, JSON.stringify(rows))
  renameSync(tmp, boardFile)
}

const byQuality = (a, b) => b.score - a.score || a.time - b.time

function bestRows(rows) {
  const best = new Map()
  for (const row of rows) {
    const cur = best.get(row.name)
    if (!cur || row.score > cur.score || (row.score === cur.score && row.time < cur.time)) best.set(row.name, row)
  }
  return [...best.values()].sort((a, b) => byQuality(a, b) || a.ts - b.ts)
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  res.end(JSON.stringify(body))
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let done = false
    req.on('data', (chunk) => {
      if (done) return
      size += chunk.length
      if (size > limit) {
        done = true
        reject(Object.assign(new Error('body too large'), { status: 413 }))
        req.resume()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!done) resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', (err) => {
      if (!done) {
        done = true
        reject(err)
      }
    })
  })
}

async function handleApi(req, res, urlPath, params) {
  if (urlPath === '/api/win') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'method not allowed' }, { Allow: 'POST' })
      return
    }
    let raw
    try {
      raw = await readBody(req, 4096)
    } catch (err) {
      if (err && err.status === 413) sendJson(res, 413, { ok: false, error: 'body too large' })
      else sendJson(res, 400, { ok: false, error: 'bad request' })
      return
    }
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      sendJson(res, 400, { ok: false, error: 'invalid json' })
      return
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { ok: false, error: 'invalid body' })
      return
    }
    if (
      typeof body.name !== 'string' ||
      typeof body.score !== 'number' ||
      !Number.isFinite(body.score) ||
      typeof body.time !== 'number' ||
      !Number.isFinite(body.time)
    ) {
      sendJson(res, 400, { ok: false, error: 'invalid win' })
      return
    }
    if (body.mode !== undefined && typeof body.mode !== 'string') {
      sendJson(res, 400, { ok: false, error: 'invalid mode' })
      return
    }
    if (body.day !== undefined && typeof body.day !== 'string') {
      sendJson(res, 400, { ok: false, error: 'invalid day' })
      return
    }
    if (body.run !== undefined && typeof body.run !== 'string') {
      sendJson(res, 400, { ok: false, error: 'invalid run' })
      return
    }
    const row = normalizeRow({
      name: body.name,
      score: body.score,
      time: body.time,
      mode: body.mode || '',
      day: body.day || '',
      run: body.run || '',
      ts: Date.now(),
    })
    if (!row) {
      sendJson(res, 400, { ok: false, error: 'invalid win' })
      return
    }
    // A saved run that sends new initials replaces its own earlier row.
    const rows = readBoard().filter((r) => !row.run || r.run !== row.run)
    rows.push(row)
    const kept = rows.sort((a, b) => byQuality(a, b) || b.ts - a.ts).slice(0, MAX_ROWS)
    writeBoard(kept)
    const rank = bestRows(kept).findIndex((r) => r.name === row.name) + 1
    sendJson(res, 200, { ok: true, rank })
    return
  }
  if (urlPath === '/api/leaderboard') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'method not allowed' }, { Allow: 'GET' })
      return
    }
    const rows = readBoard()
    const q = params.get('day') || ''
    const day = DAY_RE.test(q) ? q : localDay()
    const ranked = bestRows(rows)
    const pick = (r) => ({ name: r.name, score: r.score, time: r.time, mode: r.mode, day: r.day, ts: r.ts })
    const today = ranked.filter((r) => r.day === day || (!r.day && localDay(new Date(r.ts)) === day)).slice(0, 5)
    sendJson(res, 200, {
      ok: true,
      top: ranked.slice(0, 10).map(pick),
      today: today.map(pick),
      wins: rows.length,
      players: new Set(rows.map((r) => r.name)).size,
      updated: Date.now(),
    })
    return
  }
  sendJson(res, 404, { ok: false, error: 'not found' })
}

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

const server = createServer(async (req, res) => {
  let urlPath = '/'
  let parsedUrl
  try {
    parsedUrl = new URL(req.url || '/', 'http://localhost')
    urlPath = decodeURIComponent(parsedUrl.pathname)
  } catch {
    res.writeHead(400)
    res.end('Bad request')
    return
  }
  if (urlPath === '/api' || urlPath.startsWith('/api/')) {
    try {
      await handleApi(req, res, urlPath, parsedUrl.searchParams)
    } catch {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'server error' })
      else res.end()
    }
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
