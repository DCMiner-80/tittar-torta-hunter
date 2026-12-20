// Self-contained Freebuff Community Game Bridge SDK (`fb-game-v1`) for Dogfight Simulator.
// Works seamlessly inside freebuff.com/community iframes, popped-out fullscreen tabs (#fb_auth=...&fs=1),
// and standalone browser tabs via POST /api/session with zero blocking on auth!

export const FB_PROTOCOL = 'fb-game-v1' as const

export interface FreebuffPlayer {
  authenticated: boolean
  userId: string
  handle: string
  displayName: string
  avatarUrl: string | null
  league: 'bronze' | 'silver' | 'gold' | null
  token: string | null
  tokenExpiresAt: number | null
}

export interface SyncParams {
  room?: string
  code?: string
  mode?: string
  level?: string
  world?: string
  team?: string
  seed?: string
}

export interface ScoreReport {
  board: string
  score: number
  sortOrder?: 'desc' | 'asc'
  metricLabel?: string
  meta?: Record<string, string | number | boolean>
}

export interface ProgressReport {
  chapter?: string
  level?: string
  completed?: boolean
  xpDelta?: number
  prizeId?: string
  prizeLabel?: string
}

export interface FeedbackReport {
  context: string
  vote: 'up' | 'down'
  tags?: string[]
  note?: string
}

export interface TelemetryEvent {
  name:
    | 'session_start'
    | 'level_start'
    | 'level_complete'
    | 'level_fail'
    | 'match_end'
    | 'invite_copied'
    | 'invite_joined'
    | 'perf_sample'
    | 'human_style'
  at: number
  data: Record<string, string | number | boolean>
}

export interface BridgeInitState {
  inIframe: boolean
  postId: string | null
  communityUrl: string | null
  params: Record<string, string>
  subscribed: boolean
  fullscreen: boolean
  needsFsGesture: boolean
  player: FreebuffPlayer
}

const ALLOWED_ORIGINS = [
  /^https:\/\/freebuff\.com$/,
  /^https:\/\/[a-z0-9-]+\.freebuff\.com$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
]

function isTrustedOrigin(origin: string): boolean {
  return ALLOWED_ORIGINS.some((re) => re.test(origin))
}

function sanitizeParam(val: string | undefined): string | undefined {
  if (!val) return undefined
  const clean = val.trim()
  return /^[a-zA-Z0-9_-]{1,32}$/.test(clean) ? clean : undefined
}

/** Only guest sessions are kept here: a signed-in player gets a fresh Freebuff token every visit. */
const GUEST_STORAGE_KEY = 'skyraptor_f22_guest_session_v1'
/** Community answers fb:ready after minting a token; give it time before starting as a guest. */
const BRIDGE_INIT_WAIT_MS = 3000

interface StoredGuestSession {
  userId: string
  handle: string
  displayName: string
  token: string
}

export class FreebuffGameSDK {
  readonly gameId: string
  readonly version: string
  readonly sessionId: string

  state: BridgeInitState
  private parentOrigin: string | null = null
  private refreshTimer: ReturnType<typeof setTimeout> | null = null
  private copyResolvers: Array<(res: { ok: boolean; url: string }) => void> = []
  private listeners = new Set<(state: BridgeInitState) => void>()
  private telemetryQueue: TelemetryEvent[] = []
  private telemetryTimer: ReturnType<typeof setInterval> | null = null
  private destroyed = false
  private initialized = false
  /** Signed Freebuff identity from Community (fb:init / fb:token) or a pop-out tab's #fb_auth. */
  private bridgeToken: string | null = null
  /** This browser's guest identity, kept across visits and while signed in (for the one-time merge). */
  private guestSession: StoredGuestSession | null = null

  constructor(gameId = 'skyraptor-f22', version = '1.0.0') {
    this.gameId = gameId
    this.version = version
    this.sessionId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `sr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`

    const inIframe = typeof window !== 'undefined' && window.parent !== window
    const initialParams = this.extractInitialParams()
    const rndTag = Math.floor(1000 + Math.random() * 9000)

    this.state = {
      inIframe,
      postId: initialParams.postId,
      communityUrl: null,
      params: initialParams.params,
      subscribed: false,
      fullscreen: initialParams.fs,
      needsFsGesture: initialParams.fs,
      player: {
        authenticated: false,
        userId: `guest_${Math.random().toString(36).slice(2, 10)}`,
        handle: `pilot_${rndTag}`,
        displayName: `Pilot_${rndTag}`,
        avatarUrl: null,
        league: null,
        token: null,
        tokenExpiresAt: null,
      },
    }
    this.bridgeToken = initialParams.hashToken
  }

  private extractInitialParams(): {
    params: Record<string, string>
    hashToken: string | null
    fs: boolean
    postId: string | null
  } {
    if (typeof window === 'undefined') {
      return { params: {}, hashToken: null, fs: false, postId: null }
    }
    const params: Record<string, string> = {}
    const search = new URLSearchParams(window.location.search)
    for (const k of ['room', 'code', 'mode', 'level', 'world', 'team', 'seed', 'autofs']) {
      const v = sanitizeParam(search.get(k) ?? undefined)
      if (v) params[k] = v
    }

    let hashToken: string | null = null
    let fs = params.autofs === '1'
    let postId: string | null = null

    if (window.location.hash && window.location.hash.length > 1) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1))
      const tok = hashParams.get('fb_auth')
      if (tok && tok.length <= 2048) hashToken = tok
      if (hashParams.get('fs') === '1') fs = true
      const p = sanitizeParam(hashParams.get('post') ?? undefined)
      if (p) postId = p
      for (const k of ['room', 'code', 'mode', 'level', 'world', 'team', 'seed']) {
        const v = sanitizeParam(hashParams.get(k) ?? undefined)
        if (v) params[k] = v
      }
      if (tok || hashParams.has('fs') || hashParams.has('post')) {
        const cleanUrl = `${window.location.pathname}${window.location.search}`
        try {
          window.history.replaceState(null, '', cleanUrl)
        } catch {
          // ignore
        }
      }
    }

    return { params, hashToken, fs, postId }
  }

  onChange(fn: (state: BridgeInitState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.state)
  }

  private handleMessage = (ev: MessageEvent): void => {
    if (this.destroyed || !isTrustedOrigin(ev.origin)) return
    const msg = ev.data as Record<string, unknown> | null
    if (!msg || msg.protocol !== FB_PROTOCOL || typeof msg.type !== 'string') return

    this.parentOrigin = ev.origin

    if (msg.type === 'fb:init') {
      const p = (msg.player ?? {}) as Partial<FreebuffPlayer>
      const mergedParams: Record<string, string> = { ...this.state.params }
      if (msg.params && typeof msg.params === 'object') {
        for (const [k, v] of Object.entries(msg.params as Record<string, unknown>)) {
          if (typeof v === 'string') {
            const clean = sanitizeParam(v)
            if (clean) mergedParams[k] = clean
          }
        }
      }
      // Signed out, Community sends a placeholder ("guest"); the game keeps its own guest pilot.
      const signedIn = Boolean(p.authenticated) && typeof p.token === 'string' && p.token.length > 0
      const wasGuest = !this.state.player.authenticated
      if (signedIn) {
        this.bridgeToken = p.token!
        this.state.player = {
          ...this.state.player,
          authenticated: true,
          handle: typeof p.handle === 'string' && p.handle ? p.handle : this.state.player.handle,
          displayName: typeof p.displayName === 'string' && p.displayName ? p.displayName : this.state.player.displayName,
          avatarUrl: typeof p.avatarUrl === 'string' ? p.avatarUrl : null,
          league: p.league === 'bronze' || p.league === 'silver' || p.league === 'gold' ? p.league : null,
          tokenExpiresAt: typeof p.tokenExpiresAt === 'number' ? p.tokenExpiresAt : Date.now() + 14 * 60_000,
        }
      }
      this.state = {
        ...this.state,
        postId: typeof msg.postId === 'string' ? msg.postId : this.state.postId,
        communityUrl: typeof msg.communityUrl === 'string' ? msg.communityUrl : null,
        params: mergedParams,
        subscribed: Boolean(msg.subscribed),
        fullscreen: Boolean(msg.fullscreen),
      }
      this.scheduleTokenRefresh()
      // Community answered after the game had already started as a guest: switch to the account.
      if (this.initialized && signedIn && wasGuest) {
        void this.ensureWorkerSession().then(() => this.emit())
      } else {
        this.emit()
      }
    } else if (msg.type === 'fb:token') {
      // The game keeps its own 30-day session; a fresh bridge token only matters for the next exchange.
      if (typeof msg.token === 'string' && msg.token) {
        this.bridgeToken = msg.token
        this.state.player.tokenExpiresAt =
          typeof msg.tokenExpiresAt === 'number' ? msg.tokenExpiresAt : Date.now() + 14 * 60_000
        this.scheduleTokenRefresh()
      }
    } else if (msg.type === 'fb:copy-result') {
      const res = {
        ok: Boolean(msg.ok),
        url: typeof msg.url === 'string' ? msg.url : this.buildInviteUrl(this.state.params),
      }
      const resolvers = this.copyResolvers.splice(0)
      for (const r of resolvers) r(res)
    } else if (msg.type === 'fb:subscribed') {
      this.state.subscribed = Boolean(msg.subscribed)
      this.emit()
    }
  }

  private postToParent(payload: Record<string, unknown>): boolean {
    if (typeof window === 'undefined' || !this.state.inIframe) return false
    try {
      window.parent.postMessage({ protocol: FB_PROTOCOL, ...payload }, this.parentOrigin ?? '*')
      return true
    } catch {
      return false
    }
  }

  private scheduleTokenRefresh(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer)
    if (!this.state.inIframe || !this.state.player.tokenExpiresAt) return
    const msLeft = this.state.player.tokenExpiresAt - Date.now()
    const delay = Math.max(30_000, msLeft - 3 * 60_000)
    this.refreshTimer = setTimeout(() => {
      if (!this.destroyed) this.postToParent({ type: 'fb:refresh-token' })
    }, delay)
  }

  async init(): Promise<BridgeInitState> {
    if (typeof window !== 'undefined') {
      window.addEventListener('message', this.handleMessage)
      if (this.state.inIframe) {
        await new Promise<void>((resolve) => {
          let done = false
          const finish = () => {
            if (done) return
            done = true
            unsub()
            resolve()
          }
          const unsub = this.onChange(() => finish())
          this.postToParent({
            type: 'fb:ready',
            gameId: this.gameId,
            version: this.version,
            capabilities: ['multiplayer', 'fullscreen', 'scores', 'feedback', 'notifications'],
          })
          setTimeout(finish, BRIDGE_INIT_WAIT_MS)
        })
      }
    }

    this.guestSession = this.readGuestSession()
    await this.ensureWorkerSession()
    // fb:init can land while the guest exchange is in flight.
    if (this.bridgeToken && !this.state.player.userId.startsWith('fb:')) await this.ensureWorkerSession()
    this.initialized = true

    this.track('session_start', {
      inIframe: this.state.inIframe,
      mode: this.state.params.mode ?? 'campaign',
    })
    if (typeof window !== 'undefined' && !this.telemetryTimer) {
      this.telemetryTimer = setInterval(() => {
        void this.flushTelemetry()
      }, 30_000)
    }

    return this.state
  }

  private readGuestSession(): StoredGuestSession | null {
    try {
      const raw = localStorage.getItem(GUEST_STORAGE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<StoredGuestSession>
      // Older builds stored a signed-in session here; it is not a guest and is not reused.
      if (!parsed.token || (parsed.userId && parsed.userId.startsWith('fb:'))) return null
      return {
        userId: parsed.userId ?? '',
        handle: parsed.handle ?? this.state.player.handle,
        displayName: parsed.displayName ?? parsed.handle ?? this.state.player.displayName,
        token: parsed.token,
      }
    } catch {
      return null // storage blocked in a strict iframe
    }
  }

  private async postSession(body: Record<string, unknown>, bearer: string | null) {
    const res = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      body: JSON.stringify(body),
    })
    if (!res.ok) return null
    return (await res.json()) as {
      playerId?: string
      handle?: string
      displayName?: string
      token?: string
      authenticated?: boolean
    }
  }

  /**
   * Signed in on Freebuff: trade the signed token for this game's session as `fb:<sub>`, under the
   * player's Freebuff handle. Otherwise resume this browser's guest (or start one) and remember it.
   */
  async ensureWorkerSession(): Promise<void> {
    if (typeof fetch === 'undefined') return
    try {
      if (this.bridgeToken) {
        const data = await this.postSession({ bridgeToken: this.bridgeToken }, null)
        if (data?.token && data.playerId?.startsWith('fb:')) {
          this.state.player = {
            ...this.state.player,
            authenticated: true,
            userId: data.playerId,
            handle: data.handle ?? this.state.player.handle,
            displayName: data.displayName ?? this.state.player.displayName,
            token: data.token,
          }
          this.emit()
          return
        }
        // Expired or wrong-site token: play on as a guest.
        this.bridgeToken = null
        this.state.player.authenticated = false
      }

      const data = await this.postSession({}, this.guestSession?.token ?? null)
      if (!data?.token || !data.playerId) return
      this.guestSession = {
        userId: data.playerId,
        handle: data.handle ?? 'pilot',
        displayName: data.displayName ?? data.handle ?? 'Pilot',
        token: data.token,
      }
      this.state.player = {
        ...this.state.player,
        authenticated: false,
        userId: data.playerId,
        handle: this.guestSession.handle,
        displayName: this.guestSession.displayName,
        token: data.token,
      }
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(this.guestSession))
      } catch {
        // ignore
      }
      this.emit()
    } catch {
      // static / offline preview stays playable
    }
  }

  /** This browser's guest session while a Freebuff account is playing, for the one-time merge. */
  getGuestToken(): string | null {
    return this.state.player.userId.startsWith('fb:') ? (this.guestSession?.token ?? null) : null
  }

  getAuthHeader(): string | null {
    return this.state.player.token ? `Bearer ${this.state.player.token}` : null
  }

  async apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T | null> {
    if (typeof fetch === 'undefined') return null
    try {
      const headers = new Headers(init.headers)
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json')
      }
      const auth = this.getAuthHeader()
      if (auth) headers.set('Authorization', auth)
      const res = await fetch(path, { ...init, headers, cache: 'no-store' })
      if (!res.ok) return null
      return (await res.json()) as T
    } catch {
      return null
    }
  }

  syncParams(next: SyncParams): void {
    const clean: Record<string, string> = {}
    for (const [k, v] of Object.entries(next)) {
      const s = sanitizeParam(v)
      if (s) clean[k] = s
    }
    this.state.params = clean
    this.postToParent({ type: 'fb:sync-params', params: clean })
    if (typeof window !== 'undefined' && !this.state.inIframe) {
      const url = new URL(window.location.href)
      for (const k of ['room', 'code', 'mode', 'level', 'world', 'team', 'seed']) {
        if (clean[k]) url.searchParams.set(k, clean[k]!)
        else url.searchParams.delete(k)
      }
      try {
        window.history.replaceState(null, '', `${url.pathname}${url.search}`)
      } catch {
        // ignore
      }
    }
    this.emit()
  }

  buildInviteUrl(params: SyncParams = this.state.params): string {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      const s = sanitizeParam(v)
      if (s) qs.set(k, s)
    }
    const query = qs.toString()
    if (this.state.communityUrl) {
      return query ? `${this.state.communityUrl}?${query}` : this.state.communityUrl
    }
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://skyraptor-f22.freebuff.site/'
    return query ? `${base}?${query}` : base
  }

  async copyInvite(params: SyncParams = this.state.params): Promise<{ ok: boolean; url: string }> {
    const url = this.buildInviteUrl(params)
    this.track('invite_copied', { room: params.room ?? '', mode: params.mode ?? '' })
    if (this.state.inIframe) {
      return new Promise((resolve) => {
        this.copyResolvers.push(resolve)
        this.postToParent({ type: 'fb:copy-invite', params })
        setTimeout(() => {
          const idx = this.copyResolvers.indexOf(resolve)
          if (idx >= 0) {
            this.copyResolvers.splice(idx, 1)
            void this.copyStandalone(url).then(resolve)
          }
        }, 700)
      })
    }
    return this.copyStandalone(url)
  }

  private async copyStandalone(url: string): Promise<{ ok: boolean; url: string }> {
    try {
      await navigator.clipboard.writeText(url)
      return { ok: true, url }
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = url
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        return { ok, url }
      } catch {
        return { ok: false, url }
      }
    }
  }

  requestFullscreen(mode: 'inline' | 'new-tab' = 'inline'): void {
    this.state.needsFsGesture = false
    this.postToParent({ type: 'fb:request-fullscreen', mode })
    if (mode === 'inline' && typeof document !== 'undefined') {
      const el = document.documentElement
      if (!document.fullscreenElement && el.requestFullscreen) {
        void el.requestFullscreen().catch(() => {})
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {})
      }
    }
    this.emit()
  }

  /** Tells the Community page about a score; the game's own boards get the run from main.ts. */
  reportScore(report: ScoreReport): void {
    this.postToParent({ type: 'fb:report-score', ...report })
  }

  reportProgress(report: ProgressReport): void {
    this.postToParent({ type: 'fb:report-progress', ...report })
  }

  async submitFeedback(report: FeedbackReport): Promise<boolean> {
    this.postToParent({ type: 'fb:feedback', ...report })
    const res = await this.apiFetch<{ ok?: boolean }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(report),
    })
    return Boolean(res?.ok ?? true)
  }

  promptSubscribe(reason = 'Get notified when new jets, liveries & missions drop'): void {
    this.postToParent({ type: 'fb:subscribe-prompt', reason })
    this.state.subscribed = true
    this.emit()
  }

  track(name: TelemetryEvent['name'], data: Record<string, string | number | boolean>): void {
    this.telemetryQueue.push({ name, at: Date.now(), data })
    if (this.telemetryQueue.length >= 12) {
      void this.flushTelemetry()
    }
  }

  async flushTelemetry(extraBotStats?: Array<Record<string, string | number>>): Promise<void> {
    if (this.telemetryQueue.length === 0 && !extraBotStats?.length) return
    const events = this.telemetryQueue.splice(0, 20)
    if (events.length) {
      this.postToParent({
        type: 'fb:telemetry',
        sessionId: this.sessionId,
        events,
      })
    }
    await this.apiFetch('/api/telemetry', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: this.sessionId,
        events,
        botStats: extraBotStats ?? [],
      }),
    })
  }

  destroy(): void {
    this.destroyed = true
    if (this.refreshTimer) clearTimeout(this.refreshTimer)
    if (this.telemetryTimer) clearInterval(this.telemetryTimer)
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', this.handleMessage)
    }
  }
}
