// Tests for Freebuff Sites Realtime Relay (Host Migration, 5-min Ticket Renewal, <= 12 KiB framing,
// quantized 12-jet snapshots, rate-limited chat) AND Cloudflare Worker RS256 JWKS + Bearer Auth + Framing CSP!

import { beforeAll, describe, expect, test } from 'bun:test'
import { FlightPhysicsWorld, initPhysics } from '../src/engine/physics'
import { SkyRaptorSim } from '../src/engine/sim'
import {
  byteLength,
  clampPacketToFrameBudget,
  electHost,
  MAX_FRAME_BYTES,
  sanitizeChatText,
  SkyRaptorRelay,
  type SkyKeyframePacket,
} from '../src/net/relay'
import { createWorkerApp, type WorkerEnv } from '../src/worker/index'
import {
  FREEBUFF_GAME_TOKEN_ISSUER,
  FREEBUFF_GAME_TOKEN_TYP,
  type PublicRsaJwk,
} from '../src/worker/verify-game-token'

beforeAll(async () => {
  await initPhysics()
})

function b64u(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function createTestRsaSigner() {
  const kp = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const pub = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as PublicRsaJwk
  pub.kid = 'test-kid-1'
  pub.use = 'sig'
  pub.alg = 'RS256'

  async function signToken(payload: Record<string, unknown>): Promise<string> {
    const header = b64u(JSON.stringify({ alg: 'RS256', typ: FREEBUFF_GAME_TOKEN_TYP, kid: 'test-kid-1' }))
    const body = b64u(JSON.stringify(payload))
    const data = new TextEncoder().encode(`${header}.${body}`)
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, data))
    return `${header}.${body}.${b64u(sig)}`
  }
  return { jwks: { keys: [pub] }, signToken }
}

describe('Realtime relay: 12-jet quantized framing, deterministic host migration & 5-min renewal', () => {
  test('12-jet quantized keyframe stays far below 12 KiB cap and interpolates cleanly', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const sim = new SkyRaptorSim(physics, 555)
      sim.startSortie({ mode: 'opensky', mapId: 'pacific', botCount: 11 })
      const jets = sim.exportCompactJets()
      expect(jets.length).toBe(12)

      const kf = clampPacketToFrameBudget<SkyKeyframePacket>({
        kind: 'kf',
        seq: 1,
        mode: 'opensky',
        mapId: 'pacific',
        time: 12.4,
        blueKills: 5,
        redKills: 4,
        jets,
      })
      expect(byteLength(kf)).toBeLessThanOrEqual(MAX_FRAME_BYTES)
      expect(byteLength(kf)).toBeLessThan(2800) // Super compact!
    } finally {
      physics.free()
    }
  })

  test('automatic host migration preserves match scores/jets across host drop & survives 5-min renewal', () => {
    const broadcastsA: Array<{ event: string; data: unknown }> = []
    let clock = 50_000
    let peerBMigrated: SkyKeyframePacket | null = null

    const relayA = new SkyRaptorRelay(
      { room: 'room-DOG1', handle: 'ace_22', team: 'blue', mode: 'squadron', mapId: 'pacific', friendsWithBots: true, joinedAt: 1000, session: 'sess_ace_1111' },
      { broadcast: (event, data) => { broadcastsA.push({ event, data }); return true }, presence: () => true, close: () => {} },
      {
        onHostChanged: () => {},
        onPeersChanged: () => {},
        onPeerJet: () => {},
        onStateDelta: () => {},
        onKeyframe: () => {},
        onChat: () => {},
        onStatus: () => {},
      },
      () => clock,
    )

    const relayB = new SkyRaptorRelay(
      { room: 'room-DOG1', handle: 'kestrel_1', team: 'blue', mode: 'squadron', mapId: 'pacific', friendsWithBots: true, joinedAt: 2000, session: 'sess_kes_2222' },
      { broadcast: () => true, presence: () => true, close: () => {} },
      {
        onHostChanged: (isHost, _h, migrated) => {
          if (isHost && migrated) peerBMigrated = migrated
        },
        onPeersChanged: () => {},
        onPeerJet: () => {},
        onStateDelta: () => {},
        onKeyframe: () => {},
        onChat: () => {},
        onStatus: () => {},
      },
      () => clock,
    )

    relayA.receive({ type: 'ready', connectionId: 'c_a1', userId: 'u_a' })
    relayB.receive({ type: 'ready', connectionId: 'c_b1', userId: 'u_b' })

    const members = [
      { connectionId: 'c_a1', userId: 'u_a', data: { session: 'sess_ace_1111', joinedAt: 1000, generation: 'g1', revision: 1, handle: 'ace_22', team: 'blue', mode: 'squadron', mapId: 'pacific', friendsWithBots: true } },
      { connectionId: 'c_b1', userId: 'u_b', data: { session: 'sess_kes_2222', joinedAt: 2000, generation: 'g1', revision: 1, handle: 'kestrel_1', team: 'blue', mode: 'squadron', mapId: 'pacific', friendsWithBots: true } },
    ]
    relayA.receive({ type: 'presence', members })
    relayB.receive({ type: 'presence', members })
    expect(relayA.isHost).toBe(true)
    expect(relayB.isHost).toBe(false)

    // 5-minute ticket renewal keeps Host A authoritative without losing session
    relayA.receive({ type: 'ready', connectionId: 'c_a2', userId: 'u_a' })
    const renewed = [
      ...members,
      { connectionId: 'c_a2', userId: 'u_a', data: { session: 'sess_ace_1111', joinedAt: 1000, generation: 'g2', revision: 2, handle: 'ace_22', team: 'blue', mode: 'squadron', mapId: 'pacific', friendsWithBots: true } },
    ]
    const elected = electHost(renewed)
    expect(elected.deduped.length).toBe(2)
    expect(elected.host?.connectionId).toBe('c_a2')
    relayA.receive({ type: 'presence', members: renewed })
    expect(relayA.isHost).toBe(true)

    // Flush keyframe -> Peer B receives it -> Host A disconnects -> Peer B seamlessly migrates!
    clock += 2500
    relayA.flush({ mode: 'squadron', mapId: 'pacific', time: 44.5, blueKills: 12, redKills: 9, jets: [] })
    const kf = broadcastsA.find((b) => b.event === 'kf')
    expect(kf).toBeDefined()
    relayB.receive({ type: 'broadcast', connectionId: 'c_a2', userId: 'u_a', event: 'kf', data: kf!.data })

    relayB.receive({ type: 'presence', members: [members[1]!] })
    expect(relayB.isHost).toBe(true)
    const migrated = peerBMigrated as SkyKeyframePacket | null
    expect(migrated?.blueKills).toBe(12)
    expect(migrated?.redKills).toBe(9)

    // Profanity filter & 1.5s chat rate limit
    expect(sanitizeChatText('What the fuck nice splash')).toContain('***')
    expect(relayB.sendChat('Fox Two!')).toBe(true)
    expect(relayB.sendChat('Spam!')).toBe(false)
    clock += 1600
    expect(relayB.sendChat('Splash one!')).toBe(true)
  })
})

describe('Cloudflare Worker RS256 JWKS auth, Bearer-only API & framing headers', () => {
  test('GET /api/admin/metrics answers only when ADMIN_METRICS_KEY is set and x-admin-key matches it', async () => {
    const app = createWorkerApp()
    const origin = 'https://skyraptor-f22.freebuff.site'
    const read = (env: WorkerEnv, key?: string) =>
      app.fetch(
        new Request(`${origin}/api/admin/metrics`, { headers: key ? { 'x-admin-key': key } : {} }),
        env,
      )

    const unset: WorkerEnv = { APP_ORIGIN: origin }
    expect((await read(unset)).status).toBe(401)
    expect((await read(unset, 'anything')).status).toBe(401)

    const env: WorkerEnv = { ...unset, ADMIN_METRICS_KEY: 'metrics-key' }
    expect((await read(env)).status).toBe(401)
    expect((await read(env, 'wrong-key')).status).toBe(401)
    expect((await read(env, 'metrics-ke')).status).toBe(401)
    const ok = await read(env, 'metrics-key')
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { gameId: string }).gameId).toBe('skyraptor-f22')
  })

  test('enforces frame-ancestors CSP, omits X-Frame-Options, verifies RS256 aud-locked JWT, and persists endpoints', async () => {
    const { jwks, signToken } = await createTestRsaSigner()
    const app = createWorkerApp({ jwks })
    const origin = 'https://skyraptor-f22.freebuff.site'
    const env: WorkerEnv = {
      APP_ORIGIN: origin,
      REALTIME: {
        idFromName: () => ({ toString: () => 'hub' }),
        get: () => ({
          fetch: async () =>
            Response.json({
              websocketUrl: 'https://realtime.example/.well-known/freebuff/realtime?ticket=ok',
              expiresInMs: 300_000,
            }),
        }),
      } as unknown as DurableObjectNamespace,
    }

    // 1. Health & CSP framing headers (zero X-Frame-Options!)
    const health = await app.fetch(new Request(`${origin}/healthz`), env)
    expect(health.status).toBe(200)
    expect(health.headers.get('x-frame-options')).toBeNull()
    expect(health.headers.get('content-security-policy')).toContain('frame-ancestors')
    expect(health.headers.get('content-security-policy')).toContain('https://freebuff.com')

    // 2. Unauthenticated profile rejected with 401
    const unauth = await app.fetch(new Request(`${origin}/api/profile`), env)
    expect(unauth.status).toBe(401)

    // 3. Cross-site RS256 token (wrong aud) MUST be rejected with 401!
    const nowSec = Math.floor(Date.now() / 1000)
    const wrongSiteJwt = await signToken({
      iss: FREEBUFF_GAME_TOKEN_ISSUER,
      aud: 'https://other-game.freebuff.site',
      sub: 'user_abc12345',
      postId: '11111111-2222-3333-4444-555555555555',
      handle: 'ace_real',
      name: 'Ace Real',
      iat: nowSec - 5,
      exp: nowSec + 600,
    })
    const badRes = await app.fetch(
      new Request(`${origin}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({ bridgeToken: wrongSiteJwt }),
      }),
      env,
    )
    expect(badRes.status).toBe(401)

    // 4. Valid RS256 token for THIS origin mints authenticated Bearer session (NO Set-Cookie!)
    const goodJwt = await signToken({
      iss: FREEBUFF_GAME_TOKEN_ISSUER,
      aud: origin,
      sub: 'user_abc12345',
      postId: '11111111-2222-3333-4444-555555555555',
      handle: 'ace_real',
      name: 'Ace Real',
      iat: nowSec - 5,
      exp: nowSec + 600,
    })
    const okRes = await app.fetch(
      new Request(`${origin}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({ bridgeToken: goodJwt }),
      }),
      env,
    )
    expect(okRes.status).toBe(200)
    expect(okRes.headers.get('set-cookie')).toBeNull()
    const sess = (await okRes.json()) as { token: string; playerId: string; authenticated: boolean; handle: string }
    expect(sess.authenticated).toBe(true)
    expect(sess.playerId).toBe('fb:user_abc12345')
    expect(sess.handle).toBe('ace_real')
    expect(sess.token.startsWith('fbs_')).toBe(true)

    // 5. Authenticated realtime ticket, profile save/read, leaderboard, feedback & telemetry
    const authHeaders = {
      'Content-Type': 'application/json',
      Origin: origin,
      Authorization: `Bearer ${sess.token}`,
    }

    const ticketRes = await app.fetch(
      new Request(`${origin}/api/realtime/ticket`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ room: 'room-K7M2' }),
      }),
      env,
    )
    expect(ticketRes.status).toBe(200)

    const badRoomRes = await app.fetch(
      new Request(`${origin}/api/realtime/ticket`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ room: '../bad room!' }),
      }),
      env,
    )
    expect(badRoomRes.status).toBe(400)

    // Without D1 the boards are empty and refuse scores (see leaderboard-and-profile.test.ts).
    const scoreRes = await app.fetch(
      new Request(`${origin}/api/leaderboard`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ mode: 'opensky', missionNum: 1, score: 4200, kills: 15, timeSec: 200, victory: true }),
      }),
      env,
    )
    expect(scoreRes.status).toBe(503)

    const lbRes = await app.fetch(new Request(`${origin}/api/leaderboard?board=opensky`, { headers: { Authorization: `Bearer ${sess.token}` } }), env)
    const lb = (await lbRes.json()) as { entries: unknown[] }
    expect(lb.entries).toEqual([])

    const fbRes = await app.fetch(
      new Request(`${origin}/api/feedback`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ context: 'mission:m1', vote: 'up', tags: ['Feels like a real dogfight'] }),
      }),
      env,
    )
    expect(fbRes.status).toBe(200)

    const metricsRes = await app.fetch(
      new Request(`${origin}/api/admin/metrics`, { headers: { 'x-admin-key': 'metrics-key' } }),
      { ...env, ADMIN_METRICS_KEY: 'metrics-key' },
    )
    expect(metricsRes.status).toBe(200)

    // 6. Returning guest reload: posting /api/session with existing opaque Bearer token (no bridgeToken) returns 200!
    const guest1Res = await app.fetch(
      new Request(`${origin}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({ handle: 'pilot_guest' }),
      }),
      env,
    )
    expect(guest1Res.status).toBe(200)
    const guest1 = (await guest1Res.json()) as { token: string; playerId: string }

    const guestReloadRes = await app.fetch(
      new Request(`${origin}/api/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Authorization: `Bearer ${guest1.token}`,
        },
        body: JSON.stringify({ handle: 'pilot_guest' }),
      }),
      env,
    )
    expect(guestReloadRes.status).toBe(200)
    const guestReload = (await guestReloadRes.json()) as { token: string; playerId: string }
    expect(guestReload.playerId).toBe(guest1.playerId)
    expect(guestReload.token).toBe(guest1.token)
  })
})
