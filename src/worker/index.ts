// Cloudflare Worker + D1 + Freebuff Sites Realtime backend for Dogfight Simulator.
// Platform Invariants enforced strictly:
// 1. Authorization: Bearer <token> on /api/* (NO cookies in cross-origin iframes!)
// 2. Cryptographic RS256 JWKS verification via verbatim `verify-game-token.ts` (zero hardcoded secrets!)
// 3. NEVER send X-Frame-Options; ALWAYS send frame-ancestors CSP allowing freebuff.com & localhost.
// 4. Idempotent WeakMap-cached D1 schema initialization on first request.
// 5. Loopback WebSocket proxy for /.well-known/freebuff/realtime so local Vite + Wrangler dev works on one port.

import { Hono } from 'hono'
import { checkRun, getBoard, LEADERBOARDS, type BoardDef } from '../engine/leaderboards'
import { absorbGuestProgress, mergeProgress, sanitizeProfile } from '../engine/progression'
import {
  FREEBUFF_FRAME_ANCESTORS_CSP,
  createGameSessionStore,
  isLoopbackRequest,
  isSameOriginWrite,
  resolveExpectedOrigin,
  type JwkSet,
} from './verify-game-token'

export interface WorkerEnv {
  ASSETS?: Fetcher
  DB?: D1Database
  REALTIME?: DurableObjectNamespace
  APP_ORIGIN?: string
  ADMIN_METRICS_KEY?: string
}

interface SessionUser {
  playerId: string
  handle: string
  displayName: string
  authenticated: boolean
}

type HonoEnv = {
  Bindings: WorkerEnv
  Variables: { user: SessionUser }
}

const REALTIME_PATH = '/.well-known/freebuff/realtime'
const ROOM_REGEX = /^(public-[1-8]|room-[A-Z0-9]{4,8}|world-[a-z0-9-]{2,24})$/
const FRAME_ANCESTORS_CSP = FREEBUFF_FRAME_ANCESTORS_CSP

/** Runs a player may submit per minute. A sortie takes far longer than ten seconds. */
export const SCORE_SUBMISSIONS_PER_MINUTE = 6
const LEADERBOARD_PAGE = 10

const initializedDbs = new WeakMap<D1Database, Promise<void>>()

function initializeDb(db: D1Database): Promise<void> {
  let pending = initializedDbs.get(db)
  if (!pending) {
    pending = db
      .batch([
        db.prepare(
          `CREATE TABLE IF NOT EXISTS rooms (
            room TEXT PRIMARY KEY,
            mode TEXT NOT NULL,
            map_id TEXT NOT NULL DEFAULT 'pacific',
            players INTEGER NOT NULL DEFAULT 1,
            bots INTEGER NOT NULL DEFAULT 11,
            status TEXT NOT NULL DEFAULT 'open',
            updated_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id TEXT NOT NULL,
            handle TEXT NOT NULL,
            display_name TEXT NOT NULL,
            board TEXT NOT NULL,
            score INTEGER NOT NULL,
            is_bot INTEGER NOT NULL DEFAULT 0,
            meta TEXT NOT NULL DEFAULT '{}',
            created_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_scores_board ON scores(board, score DESC, created_at DESC)`),
        // One row per player per board: their best. `scores` is the retired per-run history.
        db.prepare(
          `CREATE TABLE IF NOT EXISTS leaderboard (
            board TEXT NOT NULL,
            player_id TEXT NOT NULL,
            handle TEXT NOT NULL,
            value REAL NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (board, player_id)
          )`,
        ),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_leaderboard_value ON leaderboard(board, value)`),
        // A guest identity folds into at most one Freebuff account, once.
        db.prepare(
          `CREATE TABLE IF NOT EXISTS guest_claims (
            guest_id TEXT PRIMARY KEY,
            account_id TEXT NOT NULL,
            claimed_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS score_rate (
            player_id TEXT PRIMARY KEY,
            window_start INTEGER NOT NULL,
            count INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS profiles (
            player_id TEXT PRIMARY KEY,
            data TEXT NOT NULL,
            updated_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id TEXT NOT NULL,
            context TEXT NOT NULL,
            vote TEXT NOT NULL,
            tags TEXT NOT NULL DEFAULT '[]',
            note TEXT NOT NULL DEFAULT '',
            created_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS telemetry_rollups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            player_id TEXT NOT NULL,
            event_name TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS human_play_profiles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id TEXT NOT NULL,
            mode TEXT NOT NULL,
            avg_speed REAL NOT NULL DEFAULT 0,
            turn_g_avg REAL NOT NULL DEFAULT 1,
            missile_gun_ratio REAL NOT NULL DEFAULT 0.5,
            flare_timing_ms REAL NOT NULL DEFAULT 0,
            fps_p50 REAL NOT NULL DEFAULT 60,
            created_at INTEGER NOT NULL
          )`,
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS bot_stats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            archetype TEXT NOT NULL,
            handle TEXT NOT NULL,
            kills INTEGER NOT NULL DEFAULT 0,
            deaths INTEGER NOT NULL DEFAULT 0,
            missile_accuracy REAL NOT NULL DEFAULT 0,
            gun_kills INTEGER NOT NULL DEFAULT 0,
            flares_success INTEGER NOT NULL DEFAULT 0,
            terrain_crashes INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL
          )`,
        ),
      ])
      .then(() => carryOverLegacyScores(db))
      .catch((err) => {
        initializedDbs.delete(db)
        throw err
      })
    initializedDbs.set(db, pending)
  }
  return pending
}

/**
 * Real players' Open Sky and Squadron bests from the old per-run `scores` table, within what a
 * round can score. Nothing writes `scores` any more, so this settles after the first run.
 * The old mixed "campaign" board cannot be split by mission and is left behind.
 */
async function carryOverLegacyScores(db: D1Database): Promise<void> {
  try {
    // CASE keeps json_extract away from rows whose meta is not JSON (old rows were cut at 400 chars).
    const kills = `CAST(CASE WHEN json_valid(meta) THEN json_extract(meta, '$.kills') END AS INTEGER)`
    await db.batch([
      db.prepare(
        `INSERT OR IGNORE INTO leaderboard (board, player_id, handle, value, updated_at)
         SELECT board, player_id, MAX(handle), MAX(score), MAX(created_at) FROM scores
         WHERE is_bot = 0 AND board IN ('opensky', 'squadron') AND score > 0
           AND score <= COALESCE(${kills}, 0) * (CASE WHEN board = 'opensky' THEN 1000 ELSE 400 END) + 2650
         GROUP BY board, player_id`,
      ),
      db.prepare(
        `INSERT OR IGNORE INTO leaderboard (board, player_id, handle, value, updated_at)
         SELECT 'opensky-kills', player_id, MAX(handle), MAX(${kills}), MAX(created_at) FROM scores
         WHERE is_bot = 0 AND board = 'opensky' AND COALESCE(${kills}, 0) BETWEEN 1 AND 20
         GROUP BY player_id`,
      ),
    ])
  } catch {
    // An old row we cannot read never blocks the API.
  }
}

interface MemoryStore {
  rooms: Map<string, { room: string; mode: string; mapId: string; players: number; bots: number; updatedAt: number }>
  profiles: Map<string, string>
  feedback: Array<{ player_id: string; context: string; vote: string; tags: string; note: string; created_at: number }>
  telemetry: Array<{ session_id: string; player_id: string; event_name: string; payload: string; created_at: number }>
}

const memStore: MemoryStore = {
  rooms: new Map(),
  profiles: new Map(),
  feedback: [],
  telemetry: [],
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** Keeps a player's best on a board and says where it ranks now. */
async function submitBest(
  db: D1Database,
  board: BoardDef,
  user: SessionUser,
  value: number,
  now: number,
): Promise<{ board: string; value: number; best: number; improved: boolean; rank: number }> {
  const better = board.order === 'asc' ? '<' : '>'
  const write = await db
    .prepare(
      `INSERT INTO leaderboard (board, player_id, handle, value, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(board, player_id) DO UPDATE SET
         value = excluded.value, handle = excluded.handle, updated_at = excluded.updated_at
       WHERE excluded.value ${better} leaderboard.value`,
    )
    .bind(board.id, user.playerId, user.handle, value, now)
    .run()
  const improved = (write.meta?.changes ?? 0) > 0
  const own = await db
    .prepare('SELECT value, updated_at FROM leaderboard WHERE board = ? AND player_id = ?')
    .bind(board.id, user.playerId)
    .first<{ value: number; updated_at: number }>()
  const best = own?.value ?? value
  const ahead = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM leaderboard WHERE board = ?
       AND (value ${better} ? OR (value = ? AND updated_at < ?))`,
    )
    .bind(board.id, best, best, own?.updated_at ?? now)
    .first<{ n: number }>()
  return { board: board.id, value, best, improved, rank: (ahead?.n ?? 0) + 1 }
}

function withFramingHeaders(res: Response): Response {
  if (res.status === 101) return res
  const headers = new Headers(res.headers)
  headers.delete('X-Frame-Options')
  headers.set('Content-Security-Policy', FRAME_ANCESTORS_CSP)
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  })
}

/** False unless the secret is set and matches; compared as SHA-256 digests, in constant time. */
async function metricsSecretMatches(
  provided: string | null | undefined,
  secret: string | undefined,
): Promise<boolean> {
  if (!secret || !provided) return false
  const encoder = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(secret)),
  ])
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!
  return diff === 0
}

export interface CreateWorkerAppOptions {
  jwks?: JwkSet
  fetchImpl?: typeof fetch
  nowMs?: () => number
}

export function createWorkerApp(options?: CreateWorkerAppOptions) {
  const app = new Hono<HonoEnv>()
  const sessionStore = createGameSessionStore({
    ttlMs: 30 * 86_400_000,
    guestPrefix: 'pilot',
    jwks: options?.jwks,
    fetchImpl: options?.fetchImpl,
    nowMs: options?.nowMs,
  })

  app.use('*', async (c, next) => {
    await next()
    c.res = withFramingHeaders(c.res)
  })

  app.get('/healthz', (c) =>
    c.json({
      ok: true,
      gameId: 'skyraptor-f22',
      version: '1.0.0',
      realtime: Boolean(c.env.REALTIME),
      db: Boolean(c.env.DB),
    }),
  )

  // Loopback WebSocket proxy for local Vite + Wrangler realtime dev
  app.get(REALTIME_PATH, async (c) => {
    if (
      isLoopbackRequest(c.req.raw) &&
      c.env.REALTIME &&
      c.req.header('upgrade')?.toLowerCase() === 'websocket'
    ) {
      return c.env.REALTIME.get(c.env.REALTIME.idFromName('hub')).fetch(c.req.raw)
    }
    return c.json({ error: 'Realtime socket endpoint unavailable.' }, 404)
  })

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    const expectedOrigin = resolveExpectedOrigin(c.req.raw, c.env)
    if (c.req.method !== 'GET' && !isSameOriginWrite(c.req.raw, expectedOrigin)) {
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    }
    if (c.env.DB) await initializeDb(c.env.DB)

    const user = await sessionStore.authenticateRequest(c.req.raw, expectedOrigin, c.env.DB)
    if (user) {
      c.set('user', {
        playerId: user.playerId,
        handle: user.handle,
        displayName: user.displayName,
        authenticated: user.authenticated,
      })
    }

    const path = c.req.path
    const isPublicRead =
      c.req.method === 'GET' &&
      (path === '/api/rooms' || path === '/api/leaderboard' || path === '/api/admin/metrics')
    if (path !== '/api/session' && !isPublicRead && !user) {
      return c.json({ error: 'Missing or invalid Bearer token.' }, 401)
    }
    await next()
  })

  // 1. Instant zero-block guest OR cryptographically verified Freebuff Bridge session (Bearer only!)
  app.post('/api/session', async (c) => {
    const existing = c.get('user')
    let body: { bridgeToken?: string | null; handle?: string; displayName?: string } = {}
    try {
      body = await c.req.json()
    } catch {
      body = {}
    }

    const rawBridge = typeof body.bridgeToken === 'string' ? body.bridgeToken.trim() : ''
    if (existing && !rawBridge) {
      const auth = c.req.header('authorization')?.slice(7).trim() ?? ''
      return c.json({
        playerId: existing.playerId,
        handle: existing.handle,
        displayName: existing.displayName,
        authenticated: existing.authenticated,
        token: auth,
      })
    }

    const expectedOrigin = resolveExpectedOrigin(c.req.raw, c.env)
    // Freebuff players get their Freebuff handle from the signed token. Guests get a server-picked
    // pilot_xxxx, so nobody can take a Freebuff player's name onto the leaderboards.
    const issued = await sessionStore.issueSession(
      { bridgeToken: rawBridge || undefined, handle: undefined, displayName: undefined },
      expectedOrigin,
      c.env.DB,
    )
    if (!issued.ok) {
      return c.json({ error: issued.error }, issued.status)
    }

    return c.json({
      playerId: issued.user.playerId,
      handle: issued.user.handle,
      displayName: issued.user.displayName,
      authenticated: issued.user.authenticated,
      token: issued.token,
    })
  })

  // 2. Freebuff Sites Realtime Ticket endpoint
  app.post('/api/realtime/ticket', async (c) => {
    if (!c.env.REALTIME) return c.json({ error: 'Realtime is not enabled in this environment.' }, 503)
    const user = c.get('user')
    let body: { room?: unknown }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON body.' }, 400)
    }
    if (typeof body.room !== 'string' || !ROOM_REGEX.test(body.room)) {
      return c.json({ error: 'Invalid room name.' }, 400)
    }

    const origin = resolveExpectedOrigin(c.req.raw, c.env)
    if (!origin) return c.json({ error: 'Untrusted site origin.' }, 403)
    let response: Response
    try {
      response = await c.env.REALTIME.get(c.env.REALTIME.idFromName('hub')).fetch(
        new Request('https://realtime/ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            room: body.room,
            userId: user.playerId,
            origin,
            publish: true,
            presence: true,
          }),
        }),
      )
    } catch {
      return c.json({ error: 'Realtime helper is currently unavailable.' }, 503)
    }
    if (!response.ok) {
      return c.json({ error: 'Realtime ticket unavailable.' }, response.status === 429 ? 429 : 503)
    }
    const ticket = (await response.json()) as { websocketUrl: string; expiresInMs?: number }
    if (isLoopbackRequest(c.req.raw)) {
      const socket = new URL(ticket.websocketUrl)
      const appUrl = new URL(c.req.url)
      socket.protocol = appUrl.protocol === 'https:' ? 'wss:' : 'ws:'
      socket.host = appUrl.host
      ticket.websocketUrl = socket.href
    }
    return c.json(ticket)
  })

  // 3. Public Rooms List & Heartbeat
  app.get('/api/rooms', async (c) => {
    const cutoff = Date.now() - 120_000
    const live: Array<{ room: string; mode: string; mapId: string; players: number; bots: number; status: string }> = []
    if (c.env.DB) {
      const res = await c.env.DB.prepare(
        'SELECT room, mode, map_id, players, bots, status FROM rooms WHERE updated_at > ? ORDER BY players DESC LIMIT 16',
      )
        .bind(cutoff)
        .all<{ room: string; mode: string; map_id: string; players: number; bots: number; status: string }>()
      for (const row of res.results) {
        live.push({
          room: row.room,
          mode: row.mode,
          mapId: row.map_id,
          players: row.players,
          bots: row.bots,
          status: row.status,
        })
      }
    } else {
      for (const r of memStore.rooms.values()) {
        if (r.updatedAt > cutoff) {
          live.push({ room: r.room, mode: r.mode, mapId: r.mapId, players: r.players, bots: r.bots, status: 'open' })
        }
      }
    }
    return c.json({ rooms: live })
  })

  app.post('/api/rooms/heartbeat', async (c) => {
    let body: { room?: string; mode?: string; mapId?: string; players?: number; bots?: number }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON.' }, 400)
    }
    if (typeof body.room !== 'string' || !ROOM_REGEX.test(body.room)) {
      return c.json({ error: 'Invalid room.' }, 400)
    }
    const mode = typeof body.mode === 'string' ? body.mode.slice(0, 24) : 'opensky'
    const mapId = typeof body.mapId === 'string' ? body.mapId.slice(0, 24) : 'pacific'
    const players = Math.max(1, Math.min(12, Math.round(Number(body.players ?? 1))))
    const bots = Math.max(0, Math.min(12, Math.round(Number(body.bots ?? 11))))
    const now = Date.now()

    if (c.env.DB) {
      await c.env.DB.prepare(
        `INSERT INTO rooms (room, mode, map_id, players, bots, status, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?)
         ON CONFLICT(room) DO UPDATE SET mode = excluded.mode, map_id = excluded.map_id, players = excluded.players, bots = excluded.bots, updated_at = excluded.updated_at`,
      )
        .bind(body.room, mode, mapId, players, bots, now)
        .run()
    } else {
      memStore.rooms.set(body.room, { room: body.room, mode, mapId, players, bots, updatedAt: now })
    }
    return c.json({ ok: true })
  })

  // 4. Leaderboards: best per player per board (mission clear times, Open Sky score and kills,
  //    Squadron score). Only real players' checked runs; nothing is seeded.
  app.get('/api/leaderboard', async (c) => {
    const board = getBoard(c.req.query('board') ?? '')
    if (!board) return c.json({ error: 'Unknown board.' }, 404)
    const user = c.get('user')
    const base = { board: board.id, metric: board.metric, order: board.order }
    if (!c.env.DB) return c.json({ ...base, entries: [], self: null })

    const dir = board.order === 'asc' ? 'ASC' : 'DESC'
    const top = await c.env.DB.prepare(
      `SELECT player_id, handle, value FROM leaderboard WHERE board = ?
       ORDER BY value ${dir}, updated_at ASC LIMIT ${LEADERBOARD_PAGE}`,
    )
      .bind(board.id)
      .all<{ player_id: string; handle: string; value: number }>()
    const entries = top.results.map((r, i) => ({
      rank: i + 1,
      handle: r.handle,
      value: r.value,
      isSelf: Boolean(user && r.player_id === user.playerId),
    }))

    let self: { rank: number; value: number } | null = null
    if (user) {
      const own = await c.env.DB.prepare('SELECT value, updated_at FROM leaderboard WHERE board = ? AND player_id = ?')
        .bind(board.id, user.playerId)
        .first<{ value: number; updated_at: number }>()
      if (own) {
        const ahead = await c.env.DB.prepare(
          `SELECT COUNT(*) AS n FROM leaderboard WHERE board = ?
           AND (value ${board.order === 'asc' ? '<' : '>'} ? OR (value = ? AND updated_at < ?))`,
        )
          .bind(board.id, own.value, own.value, own.updated_at)
          .first<{ n: number }>()
        self = { rank: (ahead?.n ?? 0) + 1, value: own.value }
      }
    }
    return c.json({ ...base, entries, self })
  })

  app.post('/api/leaderboard', async (c) => {
    const user = c.get('user')
    if (!c.env.DB) return c.json({ error: 'Leaderboards are offline.' }, 503)
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON.' }, 400)
    }
    const check = checkRun(body)
    if (!check.ok) return c.json({ error: check.error }, 400)

    const now = options?.nowMs?.() ?? Date.now()
    const rate = await c.env.DB.prepare(
      `INSERT INTO score_rate (player_id, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(player_id) DO UPDATE SET
         count = CASE WHEN score_rate.window_start <= ? THEN 1 ELSE score_rate.count + 1 END,
         window_start = CASE WHEN score_rate.window_start <= ? THEN excluded.window_start ELSE score_rate.window_start END
       RETURNING count`,
    )
      .bind(user.playerId, now, now - 60_000, now - 60_000)
      .first<{ count: number }>()
    if ((rate?.count ?? 0) > SCORE_SUBMISSIONS_PER_MINUTE) {
      return c.json({ error: 'Too many scores at once. Try again in a minute.' }, 429)
    }

    const results: Array<{ board: string; value: number; best: number; improved: boolean; rank: number }> = []
    for (const { board, value } of check.entries) {
      results.push(await submitBest(c.env.DB, board, user, value, now))
    }
    return c.json({ ok: true, results })
  })

  // 5. Player Hangar Profile Persistence
  app.get('/api/profile', async (c) => {
    const user = c.get('user')
    let raw: string | null = null
    if (c.env.DB) {
      const row = await c.env.DB.prepare('SELECT data FROM profiles WHERE player_id = ?')
        .bind(user.playerId)
        .first<{ data: string }>()
      raw = row?.data ?? null
    } else {
      raw = memStore.profiles.get(user.playerId) ?? null
    }
    return c.json({ profile: raw ? parseJson(raw) : null })
  })

  app.post('/api/profile', async (c) => {
    const user = c.get('user')
    let body: { profile?: unknown }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON.' }, 400)
    }
    if (!body.profile || typeof body.profile !== 'object') return c.json({ error: 'Missing profile.' }, 400)
    if (JSON.stringify(body.profile).length > 8_192) return c.json({ error: 'Profile payload too large.' }, 413)
    const now = Date.now()
    // Merge with what is stored, so a stale tab or device never rolls progress back.
    let stored: unknown = null
    if (c.env.DB) {
      const row = await c.env.DB.prepare('SELECT data FROM profiles WHERE player_id = ?')
        .bind(user.playerId)
        .first<{ data: string }>()
      stored = row ? parseJson(row.data) : null
    } else {
      const raw = memStore.profiles.get(user.playerId)
      stored = raw ? parseJson(raw) : null
    }
    const merged = stored ? mergeProgress(stored, body.profile) : sanitizeProfile(body.profile)
    const serialized = JSON.stringify(merged)
    if (c.env.DB) {
      await c.env.DB.prepare(
        `INSERT INTO profiles (player_id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(player_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
        .bind(user.playerId, serialized, now)
        .run()
    } else {
      memStore.profiles.set(user.playerId, serialized)
    }
    return c.json({ ok: true, profile: merged })
  })

  // A guest who signs in on Freebuff brings their progress and best scores along, once.
  app.post('/api/profile/claim-guest', async (c) => {
    const user = c.get('user')
    if (!user.authenticated || !user.playerId.startsWith('fb:')) {
      return c.json({ error: 'Sign in on Freebuff to keep guest progress.' }, 403)
    }
    if (!c.env.DB) return c.json({ error: 'Saving is offline.' }, 503)
    const db = c.env.DB
    let body: { guestToken?: unknown; guestProfile?: unknown }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON.' }, 400)
    }
    if (typeof body.guestToken !== 'string' || !body.guestToken) return c.json({ error: 'Missing guest session.' }, 400)
    const guest = await sessionStore.authenticateRequest(
      new Request(c.req.url, { headers: { Authorization: `Bearer ${body.guestToken}` } }),
      resolveExpectedOrigin(c.req.raw, c.env),
      db,
    )
    if (!guest || !guest.playerId.startsWith('guest:')) return c.json({ error: 'Invalid guest session.' }, 400)

    const readProfile = async (id: string) => {
      const row = await db.prepare('SELECT data FROM profiles WHERE player_id = ?').bind(id).first<{ data: string }>()
      return row ? parseJson(row.data) : null
    }
    const accountStored = await readProfile(user.playerId)
    const claimed = await db.prepare('SELECT account_id FROM guest_claims WHERE guest_id = ?').bind(guest.playerId).first()
    if (claimed) return c.json({ ok: true, merged: false, profile: accountStored ? sanitizeProfile(accountStored) : null })

    // The guest's progress is what its server copy and this browser's copy together hold.
    const guestStored = await readProfile(guest.playerId)
    const guestProfile =
      body.guestProfile && typeof body.guestProfile === 'object' && JSON.stringify(body.guestProfile).length <= 8_192
        ? guestStored
          ? mergeProgress(guestStored, body.guestProfile)
          : sanitizeProfile(body.guestProfile)
        : guestStored
    const merged = guestProfile
      ? absorbGuestProgress(accountStored ?? {}, guestProfile)
      : sanitizeProfile(accountStored ?? {})

    // Every write is conditional on the claim not existing yet, and the claim is written last in
    // the same transaction, so two tabs claiming at once merge exactly once.
    const unclaimed = 'NOT EXISTS (SELECT 1 FROM guest_claims WHERE guest_id = ?)'
    const ascBoards = LEADERBOARDS.filter((b) => b.order === 'asc').map((b) => `'${b.id}'`).join(', ')
    const now = Date.now()
    await db.batch([
      db
        .prepare(
          `INSERT INTO profiles (player_id, data, updated_at) SELECT ?, ?, ? WHERE ${unclaimed}
           ON CONFLICT(player_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        )
        .bind(user.playerId, JSON.stringify(merged), now, guest.playerId),
      db
        .prepare(
          `INSERT INTO leaderboard (board, player_id, handle, value, updated_at)
           SELECT board, ?, ?, value, updated_at FROM leaderboard WHERE player_id = ? AND ${unclaimed}
           ON CONFLICT(board, player_id) DO UPDATE SET
             value = excluded.value, handle = excluded.handle, updated_at = excluded.updated_at
           WHERE CASE WHEN leaderboard.board IN (${ascBoards})
             THEN excluded.value < leaderboard.value ELSE excluded.value > leaderboard.value END`,
        )
        .bind(user.playerId, user.handle, guest.playerId, guest.playerId),
      // The scores now live on the account; listing them twice would show one pilot twice.
      db.prepare(`DELETE FROM leaderboard WHERE player_id = ? AND ${unclaimed}`).bind(guest.playerId, guest.playerId),
      db
        .prepare('INSERT INTO guest_claims (guest_id, account_id, claimed_at) VALUES (?, ?, ?) ON CONFLICT(guest_id) DO NOTHING')
        .bind(guest.playerId, user.playerId, now),
    ])
    const claim = await db
      .prepare('SELECT account_id, claimed_at FROM guest_claims WHERE guest_id = ?')
      .bind(guest.playerId)
      .first<{ account_id: string; claimed_at: number }>()
    const after = await readProfile(user.playerId)
    return c.json({
      ok: true,
      merged: claim?.account_id === user.playerId && claim.claimed_at === now,
      profile: after ? sanitizeProfile(after) : null,
    })
  })

  // 6. Post-Sortie Quick Feedback
  app.post('/api/feedback', async (c) => {
    const user = c.get('user')
    let body: { context?: string; vote?: string; tags?: string[]; note?: string }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON.' }, 400)
    }
    if (body.vote !== 'up' && body.vote !== 'down') {
      return c.json({ error: 'Vote must be up or down.' }, 400)
    }
    const context = typeof body.context === 'string' ? body.context.slice(0, 64) : 'general'
    const tags = Array.isArray(body.tags) ? body.tags.filter((t) => typeof t === 'string').slice(0, 8) : []
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : ''
    const now = Date.now()

    if (c.env.DB) {
      await c.env.DB.prepare(
        'INSERT INTO feedback (player_id, context, vote, tags, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
        .bind(user.playerId, context, body.vote, JSON.stringify(tags), note, now)
        .run()
    } else {
      memStore.feedback.push({
        player_id: user.playerId,
        context,
        vote: body.vote,
        tags: JSON.stringify(tags),
        note,
        created_at: now,
      })
    }
    return c.json({ ok: true })
  })

  // 7. Gameplay, Flight Style & Bot KPI Telemetry
  app.post('/api/telemetry', async (c) => {
    const user = c.get('user')
    let body: {
      sessionId?: string
      events?: Array<{ name: string; at?: number; data?: Record<string, unknown> }>
      botStats?: Array<{
        archetype?: string
        handle?: string
        kills?: number
        deaths?: number
        missileAccuracy?: number
        gunKills?: number
        flaresSuccess?: number
        terrainCrashes?: number
      }>
    }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Invalid JSON.' }, 400)
    }

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.slice(0, 64) : 'unknown'
    const events = Array.isArray(body.events) ? body.events.slice(0, 25) : []
    const botStats = Array.isArray(body.botStats) ? body.botStats.slice(0, 12) : []
    const now = Date.now()

    if (c.env.DB) {
      const stmts: D1PreparedStatement[] = []
      for (const ev of events) {
        const name = typeof ev.name === 'string' ? ev.name.slice(0, 32) : 'event'
        const payload = JSON.stringify(ev.data ?? {}).slice(0, 600)
        stmts.push(
          c.env.DB.prepare(
            'INSERT INTO telemetry_rollups (session_id, player_id, event_name, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          ).bind(sessionId, user.playerId, name, payload, now),
        )
        if (name === 'human_style' && ev.data) {
          stmts.push(
            c.env.DB.prepare(
              `INSERT INTO human_play_profiles (player_id, mode, avg_speed, turn_g_avg, missile_gun_ratio, flare_timing_ms, fps_p50, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(
              user.playerId,
              String(ev.data.mode ?? 'campaign').slice(0, 24),
              Number(ev.data.avgSpeed ?? 0) || 0,
              Number(ev.data.turnGAvg ?? 1) || 1,
              Number(ev.data.missileVsGunRatio ?? 0.5) || 0.5,
              Number(ev.data.flareTimingMs ?? 0) || 0,
              Number(ev.data.fpsP50 ?? 60) || 60,
              now,
            ),
          )
        }
      }
      for (const bs of botStats) {
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO bot_stats (archetype, handle, kills, deaths, missile_accuracy, gun_kills, flares_success, terrain_crashes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            String(bs.archetype ?? 'turn_fighter').slice(0, 24),
            String(bs.handle ?? 'bot').slice(0, 24),
            Math.round(Number(bs.kills ?? 0)),
            Math.round(Number(bs.deaths ?? 0)),
            Number(bs.missileAccuracy ?? 0) || 0,
            Math.round(Number(bs.gunKills ?? 0)),
            Math.round(Number(bs.flaresSuccess ?? 0)),
            Math.round(Number(bs.terrainCrashes ?? 0)),
            now,
          ),
        )
      }
      if (stmts.length) await c.env.DB.batch(stmts)
    } else {
      for (const ev of events) {
        memStore.telemetry.push({
          session_id: sessionId,
          player_id: user.playerId,
          event_name: String(ev.name ?? 'event').slice(0, 32),
          payload: JSON.stringify(ev.data ?? {}).slice(0, 600),
          created_at: now,
        })
      }
    }

    return c.json({ ok: true, accepted: events.length })
  })

  // 8. Aggregated Coordinator Metrics (zero PII)
  app.get('/api/admin/metrics', async (c) => {
    if (!(await metricsSecretMatches(c.req.header('x-admin-key'), c.env.ADMIN_METRICS_KEY))) {
      return c.json({ error: 'Unauthorized metrics read.' }, 401)
    }
    const since = Date.now() - 86_400_000
    if (c.env.DB) {
      const plays = await c.env.DB.prepare(
        "SELECT COUNT(*) AS n, COUNT(DISTINCT player_id) AS u FROM telemetry_rollups WHERE event_name = 'session_start' AND created_at >= ?",
      )
        .bind(since)
        .first<{ n: number; u: number }>()
      const fb = await c.env.DB.prepare(
        'SELECT context, SUM(CASE WHEN vote = "up" THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN vote = "down" THEN 1 ELSE 0 END) AS down FROM feedback WHERE created_at >= ? GROUP BY context',
      )
        .bind(since)
        .all()
      const humanStyle = await c.env.DB.prepare(
        'SELECT AVG(avg_speed) AS avgSpeed, AVG(turn_g_avg) AS turnGAvg, AVG(missile_gun_ratio) AS missileVsGunRatio, AVG(flare_timing_ms) AS flareTimingMs, AVG(fps_p50) AS fpsP50 FROM human_play_profiles WHERE created_at >= ?',
      )
        .bind(since)
        .first()
      const bots = await c.env.DB.prepare(
        'SELECT archetype, COUNT(*) AS matches, AVG(kills) AS avgKills, AVG(deaths) AS avgDeaths, AVG(missile_accuracy) AS avgMissileAcc, AVG(terrain_crashes) AS avgCrashes FROM bot_stats WHERE created_at >= ? GROUP BY archetype',
      )
        .bind(since)
        .all()
      return c.json({
        gameId: 'skyraptor-f22',
        windowHours: 24,
        plays24h: plays?.n ?? 0,
        uniquePlayers24h: plays?.u ?? 0,
        feedbackByContext: fb.results,
        humanStyle: humanStyle ?? {},
        botStats: bots.results,
      })
    }

    return c.json({
      gameId: 'skyraptor-f22',
      windowHours: 24,
      plays24h: memStore.telemetry.filter((t) => t.event_name === 'session_start').length,
      uniquePlayers24h: new Set(memStore.telemetry.map((t) => t.player_id)).size,
      feedbackCount: memStore.feedback.length,
      humanStyle: {},
      botStats: [],
    })
  })

  app.notFound(async (c) => {
    if (c.req.path.startsWith('/api/')) return withFramingHeaders(c.json({ error: 'Not found.' }, 404))
    if (c.env.ASSETS) return withFramingHeaders(await c.env.ASSETS.fetch(c.req.raw))
    return withFramingHeaders(c.text('Dogfight Simulator worker online', 200))
  })

  return app
}

const app = createWorkerApp()

export default {
  fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx)
  },
}
