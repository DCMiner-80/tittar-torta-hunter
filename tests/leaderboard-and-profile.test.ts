// Worker leaderboards and saved progress, run against a real SQLite database behind a small
// D1-shaped adapter so the SQL itself (best-per-player upserts, ranks, rate limit) is tested.

import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { checkRun, LEADERBOARDS } from '../src/engine/leaderboards'
import {
  absorbGuestProgress,
  createDefaultProfile,
  mergeProgress,
  sanitizeProfile,
  spentCredits,
} from '../src/engine/progression'
import { createWorkerApp, SCORE_SUBMISSIONS_PER_MINUTE, type WorkerEnv } from '../src/worker/index'
import { FREEBUFF_GAME_TOKEN_ISSUER, FREEBUFF_GAME_TOKEN_TYP, type PublicRsaJwk } from '../src/worker/verify-game-token'

class FakeStatement {
  private params: unknown[] = []
  constructor(
    private db: Database,
    private sql: string,
  ) {}
  bind(...params: unknown[]): FakeStatement {
    this.params = params.map((p) => (typeof p === 'boolean' ? Number(p) : p))
    return this
  }
  async all<T>(): Promise<{ results: T[]; success: true; meta: Record<string, unknown> }> {
    return { results: this.db.query(this.sql).all(...(this.params as never[])) as T[], success: true, meta: {} }
  }
  async first<T>(): Promise<T | null> {
    return (this.db.query(this.sql).get(...(this.params as never[])) as T | undefined) ?? null
  }
  async run(): Promise<{ success: true; meta: { changes: number } }> {
    const res = this.db.query(this.sql).run(...(this.params as never[]))
    return { success: true, meta: { changes: res.changes } }
  }
}

function fakeD1(db = new Database(':memory:')): D1Database {
  return {
    prepare: (sql: string) => new FakeStatement(db, sql),
    batch: async (stmts: FakeStatement[]) => {
      const out: unknown[] = []
      db.transaction(() => {
        for (const s of stmts) out.push(s.run())
      })()
      return Promise.all(out)
    },
    exec: async (sql: string) => {
      db.exec(sql)
      return { count: 1, duration: 0 }
    },
  } as unknown as D1Database
}

const origin = 'https://skyraptor-f22.freebuff.site'

function b64u(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A test key pair standing in for Freebuff's token signer (never a real key). */
async function testSigner() {
  const kp = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const pub = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as PublicRsaJwk
  pub.kid = 'test-kid'
  pub.use = 'sig'
  pub.alg = 'RS256'
  const sign = async (sub: string, handle: string, name: string) => {
    const now = Math.floor(Date.now() / 1000)
    const header = b64u(JSON.stringify({ alg: 'RS256', typ: FREEBUFF_GAME_TOKEN_TYP, kid: 'test-kid' }))
    const body = b64u(
      JSON.stringify({ iss: FREEBUFF_GAME_TOKEN_ISSUER, aud: origin, sub, postId: '11111111-2222-3333-4444-555555555555', handle, name, iat: now - 5, exp: now + 600 }),
    )
    const sig = new Uint8Array(
      await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(`${header}.${body}`)),
    )
    return `${header}.${body}.${b64u(sig)}`
  }
  return { jwks: { keys: [pub] }, sign }
}

async function startSession(
  app: ReturnType<typeof createWorkerApp>,
  env: WorkerEnv,
  payload: Record<string, unknown>,
  bearer?: string,
) {
  const res = await app.fetch(
    new Request(`${origin}/api/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: origin,
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(payload),
    }),
    env,
  )
  expect(res.status).toBe(200)
  const body = (await res.json()) as { token: string; playerId: string; handle: string; authenticated: boolean }
  return asPlayer(app, env, body)
}

function asPlayer(
  app: ReturnType<typeof createWorkerApp>,
  env: WorkerEnv,
  body: { token: string; playerId: string; handle: string; authenticated: boolean },
) {
  const headers = { 'Content-Type': 'application/json', Origin: origin, Authorization: `Bearer ${body.token}` }
  return {
    ...body,
    post: (path: string, payload: unknown) =>
      app.fetch(new Request(`${origin}${path}`, { method: 'POST', headers, body: JSON.stringify(payload) }), env),
    get: (path: string) => app.fetch(new Request(`${origin}${path}`, { headers }), env),
  }
}

/** Guests choose no name: the server picks pilot_xxxx so nobody can pose as a Freebuff player. */
function newGuest(app: ReturnType<typeof createWorkerApp>, env: WorkerEnv, wantedHandle = 'anything') {
  return startSession(app, env, { handle: wantedHandle })
}

type BoardResponse = {
  entries: Array<{ rank: number; handle: string; value: number; isSelf: boolean }>
  self: { rank: number; value: number } | null
}

function run(over: Partial<{ mode: string; missionNum: number; score: number; kills: number; timeSec: number; victory: boolean }>) {
  return { mode: 'opensky', missionNum: 1, score: 1200, kills: 4, timeSec: 180, victory: false, ...over }
}

describe('Run checks', () => {
  test('bounds per metric', () => {
    expect(checkRun(run({}))).toMatchObject({ ok: true })
    // Score no round could produce for that many kills.
    expect(checkRun(run({ score: 9000, kills: 2 }))).toMatchObject({ ok: false })
    // More kills than seconds allow, or than a round ends at.
    expect(checkRun(run({ kills: 12, timeSec: 10, score: 2400 }))).toMatchObject({ ok: false })
    expect(checkRun(run({ kills: 25, timeSec: 240, score: 5000 }))).toMatchObject({ ok: false })
    expect(checkRun(run({ timeSec: 900 }))).toMatchObject({ ok: false })
    expect(checkRun(run({ score: -5 }))).toMatchObject({ ok: false })
    expect(checkRun(run({ score: 12.5 }))).toMatchObject({ ok: false })
    expect(checkRun(run({ mode: 'deathmatch' }))).toMatchObject({ ok: false })
    // A mission clear faster than possible.
    expect(checkRun(run({ mode: 'campaign', missionNum: 2, victory: true, timeSec: 3 }))).toMatchObject({ ok: false })
    expect(checkRun(run({ mode: 'campaign', missionNum: 13, victory: true, timeSec: 60 }))).toMatchObject({ ok: false })
    // The twelve-mission campaign: mission 12 has a board.
    expect(checkRun(run({ mode: 'campaign', missionNum: 12, victory: true, timeSec: 200 }))).toMatchObject({ ok: true })
  })

  test('which boards a run counts for', () => {
    const os = checkRun(run({ score: 1500, kills: 5 }))
    expect(os.ok && os.entries.map((e) => [e.board.id, e.value])).toEqual([
      ['opensky', 1500],
      ['opensky-kills', 5],
    ])
    const clear = checkRun(run({ mode: 'campaign', missionNum: 3, victory: true, timeSec: 74.36 }))
    expect(clear.ok && clear.entries.map((e) => [e.board.id, e.value])).toEqual([['mission-3', 74.4]])
    // A lost mission and a scoreless round rank nowhere.
    const lost = checkRun(run({ mode: 'campaign', missionNum: 3, victory: false, timeSec: 40 }))
    expect(lost.ok && lost.entries).toEqual([])
    const nothing = checkRun(run({ score: 0, kills: 0 }))
    expect(nothing.ok && nothing.entries).toEqual([])
  })
})

describe('Worker leaderboards', () => {
  test('a fresh game has empty boards: nothing seeded, no bots, no invented rooms', async () => {
    const app = createWorkerApp()
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    for (const board of LEADERBOARDS) {
      const res = await app.fetch(new Request(`${origin}/api/leaderboard?board=${board.id}`), env)
      expect(res.status).toBe(200)
      const body = (await res.json()) as BoardResponse
      expect(body.entries).toEqual([])
      expect(body.self).toBeNull()
    }
    const rooms = (await (await app.fetch(new Request(`${origin}/api/rooms`), env)).json()) as { rooms: unknown[] }
    expect(rooms.rooms).toEqual([])
    const unknown = await app.fetch(new Request(`${origin}/api/leaderboard?board=campaign`), env)
    expect(unknown.status).toBe(404)
  })

  test('keeps each player best, ranks times lowest first, and shows handles only', async () => {
    const app = createWorkerApp()
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    const ace = await newGuest(app, env)
    const rookie = await newGuest(app, env)

    // Open Sky: a better score replaces, a worse one does not.
    let res = await ace.post('/api/leaderboard', run({ score: 1400, kills: 5 }))
    expect(res.status).toBe(200)
    res = await ace.post('/api/leaderboard', run({ score: 900, kills: 3 }))
    const worse = (await res.json()) as { results: Array<{ board: string; improved: boolean; best: number; rank: number }> }
    expect(worse.results.find((r) => r.board === 'opensky')).toMatchObject({ improved: false, best: 1400, rank: 1 })
    await rookie.post('/api/leaderboard', run({ score: 2100, kills: 6 }))

    const board = (await (await ace.get('/api/leaderboard?board=opensky')).json()) as BoardResponse
    expect(board.entries.map((e) => [e.handle, e.value])).toEqual([
      [rookie.handle, 2100],
      [ace.handle, 1400],
    ])
    expect(board.entries[1]?.isSelf).toBe(true)
    expect(board.self).toEqual({ rank: 2, value: 1400 })
    expect(JSON.stringify(board)).not.toContain('guest:')

    const kills = (await (await rookie.get('/api/leaderboard?board=opensky-kills')).json()) as BoardResponse
    expect(kills.entries.map((e) => e.value)).toEqual([6, 5])

    // Mission times: lower is better and a slower clear never replaces a faster one.
    await ace.post('/api/leaderboard', run({ mode: 'campaign', missionNum: 2, victory: true, timeSec: 95.2 }))
    await ace.post('/api/leaderboard', run({ mode: 'campaign', missionNum: 2, victory: true, timeSec: 120 }))
    await rookie.post('/api/leaderboard', run({ mode: 'campaign', missionNum: 2, victory: true, timeSec: 88.04 }))
    const m2 = (await (await ace.get('/api/leaderboard?board=mission-2')).json()) as BoardResponse
    expect(m2.entries.map((e) => [e.handle, e.value])).toEqual([
      [rookie.handle, 88],
      [ace.handle, 95.2],
    ])

    // Out-of-bounds runs are refused and change nothing.
    res = await ace.post('/api/leaderboard', run({ score: 39_000, kills: 3 }))
    expect(res.status).toBe(400)
    const after = (await (await ace.get('/api/leaderboard?board=opensky')).json()) as BoardResponse
    expect(after.entries[0]?.value).toBe(2100)
  })

  test('refuses anonymous submissions and rate-limits each player', async () => {
    let now = 1_800_000_000_000
    const app = createWorkerApp({ nowMs: () => now })
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    const anon = await app.fetch(
      new Request(`${origin}/api/leaderboard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify(run({})),
      }),
      env,
    )
    expect(anon.status).toBe(401)

    const p = await newGuest(app, env)
    for (let i = 0; i < SCORE_SUBMISSIONS_PER_MINUTE; i++) {
      expect((await p.post('/api/leaderboard', run({ score: 100 + i }))).status).toBe(200)
    }
    expect((await p.post('/api/leaderboard', run({ score: 5000, kills: 6 }))).status).toBe(429)
    now += 61_000
    expect((await p.post('/api/leaderboard', run({ score: 700 }))).status).toBe(200)
    const board = (await (await p.get('/api/leaderboard?board=opensky')).json()) as BoardResponse
    expect(board.self?.value).toBe(700)
  })

  test('carries real legacy Open Sky rows over and leaves impossible ones behind', async () => {
    const sqlite = new Database(':memory:')
    sqlite.exec(`CREATE TABLE scores (id INTEGER PRIMARY KEY AUTOINCREMENT, player_id TEXT NOT NULL, handle TEXT NOT NULL,
      display_name TEXT NOT NULL, board TEXT NOT NULL, score INTEGER NOT NULL, is_bot INTEGER NOT NULL DEFAULT 0,
      meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL)`)
    const ins = sqlite.query(
      'INSERT INTO scores (player_id, handle, display_name, board, score, is_bot, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    ins.run('guest:old1', 'old_timer', 'Old Timer', 'opensky', 2400, 0, '{"kills":6}', 1)
    ins.run('guest:old1', 'old_timer', 'Old Timer', 'opensky', 1800, 0, '{"kills":4}', 2)
    ins.run('guest:cheat', 'cheater', 'Cheater', 'opensky', 60000, 0, '{"kills":1}', 3)
    ins.run('bot_x', 'bot_x', 'bot_x', 'opensky', 3000, 1, '{"kills":9}', 4)
    ins.run('guest:cut', 'cut_meta', 'Cut', 'opensky', 500, 0, '{"kills":2,"ma', 5)
    const app = createWorkerApp()
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1(sqlite) }
    const score = (await (await app.fetch(new Request(`${origin}/api/leaderboard?board=opensky`), env)).json()) as BoardResponse
    // A cut-off meta still counts when the score is within what a round scores without kills.
    expect(score.entries.map((e) => [e.handle, e.value])).toEqual([
      ['old_timer', 2400],
      ['cut_meta', 500],
    ])
    const kills = (await (await app.fetch(new Request(`${origin}/api/leaderboard?board=opensky-kills`), env)).json()) as BoardResponse
    expect(kills.entries.map((e) => [e.handle, e.value])).toEqual([
      ['old_timer', 6],
      ['cheater', 1],
    ])
  })
})

describe('Saved progress', () => {
  test('server save and load round trip, and a stale save never rolls progress back', async () => {
    const app = createWorkerApp()
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    const p = await newGuest(app, env)

    const fresh = createDefaultProfile()
    const advanced = sanitizeProfile({
      ...fresh,
      credits: 400,
      creditsEarned: 400 + 180,
      xp: 900,
      completedMissions: [1, 2, 3],
      upgrades: { ...fresh.upgrades, engines: 1 },
      bestMissionTimeSec: { '1': 41.2, '2': 77 },
      bestOpenSkyScore: 1800,
      selectedLivery: 'navy_blue',
      savedAt: 2000,
    })
    expect((await p.post('/api/profile', { profile: advanced })).status).toBe(200)

    const loaded = (await (await p.get('/api/profile')).json()) as { profile: unknown }
    expect(sanitizeProfile(loaded.profile)).toEqual(advanced)

    // A tab that loaded before any of that saves later, with a newer clock.
    const stale = sanitizeProfile({ ...fresh, xp: 120, completedMissions: [1], selectedAirframe: 'f22', savedAt: 3000 })
    const res = await p.post('/api/profile', { profile: stale })
    const merged = sanitizeProfile(((await res.json()) as { profile: unknown }).profile)
    expect(merged.completedMissions).toEqual([1, 2, 3])
    expect(merged.xp).toBe(900)
    expect(merged.upgrades.engines).toBe(1)
    expect(merged.credits).toBe(400)
    expect(merged.bestMissionTimeSec).toEqual({ '1': 41.2, '2': 77 })
    expect(merged.bestOpenSkyScore).toBe(1800)

    const unauth = await app.fetch(new Request(`${origin}/api/profile`), env)
    expect(unauth.status).toBe(401)
  })

  test('merging two copies unions unlocks, keeps bests and derives credits from what is owned', () => {
    const base = createDefaultProfile()
    // Device A earned 1000 and bought engines 1 (180). Device B, from an older copy, bought vectoring 1.
    const a = sanitizeProfile({ ...base, creditsEarned: 1000, credits: 820, upgrades: { ...base.upgrades, engines: 1 }, savedAt: 10 })
    const b = sanitizeProfile({
      ...base,
      creditsEarned: 500,
      credits: 320,
      upgrades: { ...base.upgrades, vectoring: 1 },
      bestMissionTimeSec: { '4': 120 },
      selectedLivery: 'navy_blue',
      soundMuted: true,
      theme: 'light',
      savedAt: 20,
    })
    const m = mergeProgress(a, b)
    expect(m.upgrades.engines).toBe(1)
    expect(m.upgrades.vectoring).toBe(1)
    expect(m.creditsEarned).toBe(1000)
    expect(spentCredits(m)).toBe(360)
    expect(m.credits).toBe(640)
    // Settings come from the copy saved last.
    expect(m.selectedLivery).toBe('navy_blue')
    expect(m.soundMuted).toBe(true)
    expect(m.theme).toBe('light')
    expect(m.musicOn).toBe(true)
    expect(m.bestMissionTimeSec).toEqual({ '4': 120 })
    expect(mergeProgress(b, a)).toEqual(m)

    // A profile saved before lifetime credits existed keeps its balance.
    const legacy = sanitizeProfile({ credits: 250, upgrades: { engines: 2 }, completedMissions: [1, 2] })
    expect(legacy.credits).toBe(250)
    expect(legacy.creditsEarned).toBe(250 + 180 + 340)
  })
})

describe('Freebuff accounts and guests', () => {
  test('a guest keeps one identity across visits and cannot take a Freebuff name', async () => {
    const app = createWorkerApp()
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    const first = await newGuest(app, env, 'victor')
    expect(first.handle).toMatch(/^pilot_[a-z0-9_-]{4}$/)
    expect(first.playerId.startsWith('guest:')).toBe(true)
    // A returning guest sends its stored token and gets the same pilot back.
    const again = await startSession(app, env, {}, first.token)
    expect(again.playerId).toBe(first.playerId)
    expect(again.handle).toBe(first.handle)
  })

  test('a bridged session is its own fb: player under its Freebuff name, with its own profile', async () => {
    const { jwks, sign } = await testSigner()
    const app = createWorkerApp({ jwks })
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    const guest = await newGuest(app, env)
    await guest.post('/api/profile', { profile: { ...createDefaultProfile(), xp: 300, completedMissions: [1] } })

    const acct = asPlayer(app, env, await startSession(app, env, { bridgeToken: await sign('user_pairabc1', 'sky_ace', 'Sky Ace') }))
    expect(acct.playerId).toBe('fb:user_pairabc1')
    expect(acct.handle).toBe('sky_ace')
    expect(acct.authenticated).toBe(true)
    const fresh = (await (await acct.get('/api/profile')).json()) as { profile: unknown }
    expect(fresh.profile).toBeNull()

    await acct.post('/api/leaderboard', run({ score: 1600, kills: 5 }))
    const board = (await (await acct.get('/api/leaderboard?board=opensky')).json()) as BoardResponse
    expect(board.entries[0]).toMatchObject({ handle: 'sky_ace', value: 1600, isSelf: true })

    // A tampered or wrong-site token never becomes an account.
    const bad = await app.fetch(
      new Request(`${origin}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({ bridgeToken: (await sign('user_pairxxxx', 'x', 'X')).slice(0, -4) + 'AAAA' }),
      }),
      env,
    )
    expect(bad.status).toBe(401)
  })

  test("signing in brings the guest's progress and best scores to the account, once", async () => {
    const { jwks, sign } = await testSigner()
    const app = createWorkerApp({ jwks })
    const env: WorkerEnv = { APP_ORIGIN: origin, DB: fakeD1() }
    const base = createDefaultProfile()

    const guest = await newGuest(app, env)
    await guest.post('/api/profile', {
      profile: { ...base, xp: 700, creditsEarned: 900, credits: 900, completedMissions: [1, 2, 3], bestMissionTimeSec: { '2': 70 }, totalSorties: 4, savedAt: 5 },
    })
    await guest.post('/api/leaderboard', run({ score: 2200, kills: 7 }))
    await guest.post('/api/leaderboard', run({ mode: 'campaign', missionNum: 2, victory: true, timeSec: 70 }))

    const acct = asPlayer(app, env, await startSession(app, env, { bridgeToken: await sign('user_pair0007', 'wing_7', 'Wing') }))
    await acct.post('/api/profile', {
      profile: { ...base, xp: 200, creditsEarned: 300, credits: 120, upgrades: { ...base.upgrades, engines: 1 }, bestMissionTimeSec: { '2': 64 }, totalSorties: 2, savedAt: 9 },
    })
    await acct.post('/api/leaderboard', run({ score: 1500, kills: 4 }))
    await acct.post('/api/leaderboard', run({ mode: 'campaign', missionNum: 2, victory: true, timeSec: 64 }))

    // Only a signed-in account can claim, and only with a real guest session.
    expect((await guest.post('/api/profile/claim-guest', { guestToken: guest.token })).status).toBe(403)
    expect((await acct.post('/api/profile/claim-guest', { guestToken: 'fbs_not_a_session' })).status).toBe(400)

    // This browser's copy has one more cleared mission than the guest ever saved.
    const local = { ...base, xp: 700, creditsEarned: 900, credits: 900, completedMissions: [1, 2, 3, 4], totalSorties: 4, savedAt: 6 }
    const claim = (await (await acct.post('/api/profile/claim-guest', { guestToken: guest.token, guestProfile: local })).json()) as {
      merged: boolean
      profile: unknown
    }
    expect(claim.merged).toBe(true)
    const p = sanitizeProfile(claim.profile)
    expect(p.completedMissions).toEqual([1, 2, 3, 4])
    expect(p.xp).toBe(900)
    expect(p.totalSorties).toBe(6)
    expect(p.creditsEarned).toBe(1200)
    expect(p.upgrades.engines).toBe(1)
    expect(p.credits).toBe(1200 - 180)
    expect(p.bestMissionTimeSec['2']).toBe(64)

    // One pilot, one row: the account keeps the better of both, the guest rows are gone.
    const os = (await (await acct.get('/api/leaderboard?board=opensky')).json()) as BoardResponse
    expect(os.entries.map((e) => [e.handle, e.value])).toEqual([['wing_7', 2200]])
    const kills = (await (await acct.get('/api/leaderboard?board=opensky-kills')).json()) as BoardResponse
    expect(kills.entries.map((e) => [e.handle, e.value])).toEqual([['wing_7', 7]])
    const m2 = (await (await acct.get('/api/leaderboard?board=mission-2')).json()) as BoardResponse
    expect(m2.entries.map((e) => [e.handle, e.value])).toEqual([['wing_7', 64]])

    // Claiming again (every signed-in visit does) changes nothing and never double-counts.
    const again = (await (await acct.post('/api/profile/claim-guest', { guestToken: guest.token, guestProfile: local })).json()) as {
      merged: boolean
      profile: unknown
    }
    expect(again.merged).toBe(false)
    expect(sanitizeProfile(again.profile).xp).toBe(900)

    // Another account on the same browser cannot take the same guest.
    const other = asPlayer(app, env, await startSession(app, env, { bridgeToken: await sign('user_pair0008', 'other_8', 'Other') }))
    const stolen = (await (await other.post('/api/profile/claim-guest', { guestToken: guest.token })).json()) as { merged: boolean }
    expect(stolen.merged).toBe(false)
    expect((await (await other.get('/api/profile')).json()) as { profile: unknown }).toEqual({ profile: null })

    // The guest itself still has its progress for signed-out play.
    const guestStill = (await (await guest.get('/api/profile')).json()) as { profile: unknown }
    expect(sanitizeProfile(guestStill.profile).completedMissions).toEqual([1, 2, 3])
  })

  test('absorbing adds up two pilots and refunds a duplicate purchase', () => {
    const base = createDefaultProfile()
    const a = sanitizeProfile({ ...base, xp: 100, creditsEarned: 500, credits: 300, upgrades: { ...base.upgrades, avionics: 1 } })
    const g = sanitizeProfile({ ...base, xp: 50, creditsEarned: 400, credits: 200, upgrades: { ...base.upgrades, avionics: 1 } })
    const m = absorbGuestProgress(a, g)
    expect(m.xp).toBe(150)
    expect(m.creditsEarned).toBe(900)
    // Both bought avionics 1 (200 each); the merged pilot owns it once.
    expect(m.credits).toBe(700)
  })
})
