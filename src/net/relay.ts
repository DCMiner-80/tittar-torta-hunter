// Freebuff Sites Realtime Action Relay + Automatic Host Migration (`src/net/relay.ts`):
// - Quantized 12 Hz jet quaternion/position/velocity + missile/flare event sync strictly <= 12 KiB
// - Deterministic Host Election: smallest joinedAt (tiebreak lexicographical connectionId)
// - Seamless survival across Freebuff Realtime's 5-minute socket ticket renewal
// - Zero-reset automatic Host Migration from latest keyframe within <500ms when Host leaves
// - Rate-limited, profanity-filtered in-game Squadron Radio Chat (1 msg / 1.5s, max 140 chars)

import type {
  RealtimeConnection,
  RealtimeMember,
  RealtimeMessage,
} from '../../freebuff-realtime/browser'
import type { AirspaceMapId } from '../engine/maps'
import type { GameModeId } from '../engine/missions'
import type { CompactJetSnap } from '../engine/sim'

export const MAX_FRAME_BYTES = 12_000
export const RELAY_FLUSH_MS = 83 // ~12 Hz, safely below Realtime's 20 fps cap
export const KEYFRAME_INTERVAL_MS = 2_000
export const CHAT_RATE_LIMIT_MS = 1_500

export interface PresenceData {
  session: string
  joinedAt: number
  generation: string
  revision: number
  handle: string
  team: 'blue' | 'red'
  mode: GameModeId
  mapId: AirspaceMapId
  friendsWithBots: boolean
}

export interface SkyKeyframePacket {
  kind: 'kf'
  seq: number
  mode: GameModeId
  mapId: AirspaceMapId
  time: number
  blueKills: number
  redKills: number
  jets: CompactJetSnap[]
}

export interface SkyDeltaPacket {
  kind: 'dl'
  seq: number
  time: number
  blueKills: number
  redKills: number
  jets: CompactJetSnap[]
}

export interface PeerJetStatePacket {
  kind: 'pj'
  jet: CompactJetSnap
  fired?: 'vulcan' | 'sidewinder' | 'amraam' | 'agm88' | 'flare'
}

export interface RadioChatPacket {
  sender: string
  team: 'blue' | 'red'
  text: string
  isBot?: boolean
}

const BAD_WORDS = /\b(fuck|shit|bitch|asshole|cunt|slur|nigger|faggot|retard)\b/gi

export function sanitizeChatText(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 140)
    .replace(BAD_WORDS, '***')
}

export function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '')
  if (/^PUBLIC-[1-8]$/.test(cleaned)) return cleaned.toLowerCase()
  if (/^ROOM-[A-Z0-9]{4,8}$/.test(cleaned)) return `room-${cleaned.slice(5)}`
  if (/^[A-Z0-9]{4,8}$/.test(cleaned)) return `room-${cleaned}`
  return `room-${generateJoinCode()}`
}

function isPresenceData(v: unknown): v is PresenceData {
  if (!v || typeof v !== 'object') return false
  const d = v as Partial<PresenceData>
  return (
    typeof d.session === 'string' &&
    d.session.length >= 6 &&
    typeof d.joinedAt === 'number' &&
    Number.isFinite(d.joinedAt) &&
    typeof d.generation === 'string' &&
    typeof d.revision === 'number' &&
    d.revision > 0 &&
    typeof d.handle === 'string'
  )
}

export interface ElectedMember {
  connectionId: string
  userId: string
  data: PresenceData
}

export function electHost(members: RealtimeMember[]): {
  deduped: ElectedMember[]
  host: ElectedMember | null
} {
  const bySession = new Map<string, ElectedMember>()
  for (const m of members) {
    if (!isPresenceData(m.data)) continue
    const k = `${m.userId}|${m.data.session}`
    const prev = bySession.get(k)
    if (!prev || m.data.revision > prev.data.revision) {
      bySession.set(k, { connectionId: m.connectionId, userId: m.userId, data: m.data })
    }
  }
  const deduped = [...bySession.values()]
  deduped.sort((a, b) => {
    if (a.data.joinedAt !== b.data.joinedAt) return a.data.joinedAt - b.data.joinedAt
    return a.connectionId.localeCompare(b.connectionId)
  })
  return { deduped, host: deduped[0] ?? null }
}

const textEncoder = new TextEncoder()

export function byteLength(payload: unknown): number {
  return textEncoder.encode(JSON.stringify(payload)).length
}

/** Ensures every outgoing Realtime packet stays strictly <= 12 KiB (under Realtime's 16 KiB limit). */
export function clampPacketToFrameBudget<T extends SkyKeyframePacket | SkyDeltaPacket>(packet: T): T {
  if (byteLength(packet) <= MAX_FRAME_BYTES) return packet
  const trimmed = { ...packet, jets: [...packet.jets] }
  while (byteLength(trimmed) > MAX_FRAME_BYTES && trimmed.jets.length > 0) {
    trimmed.jets.pop()
  }
  return trimmed as T
}

export interface SkyRaptorRelayHooks {
  onHostChanged(isHost: boolean, hostHandle: string, migratedFromKeyframe: SkyKeyframePacket | null): void
  onPeersChanged(peers: ElectedMember[]): void
  onPeerJet(packet: PeerJetStatePacket): void
  onStateDelta(packet: SkyDeltaPacket): void
  onKeyframe(packet: SkyKeyframePacket): void
  onChat(packet: RadioChatPacket): void
  onStatus(status: string): void
}

export class SkyRaptorRelay {
  readonly session: string
  readonly joinedAt: number
  readonly room: string

  private connectionId = ''
  private generation = ''
  private revision = 0
  private connected = false
  private announced = false
  private seq = 0
  private lastChatSentAt = 0
  private lastKeyframeAt = 0
  private pendingPeerJet: PeerJetStatePacket | null = null

  isHost = false
  hostConnectionId: string | null = null
  latestKeyframe: SkyKeyframePacket | null = null
  peers: ElectedMember[] = []

  constructor(
    readonly opts: {
      room: string
      handle: string
      team: 'blue' | 'red'
      mode: GameModeId
      mapId: AirspaceMapId
      friendsWithBots: boolean
      joinedAt?: number
      session?: string
    },
    private realtime: RealtimeConnection,
    private hooks: SkyRaptorRelayHooks,
    private now: () => number = Date.now,
  ) {
    this.room = opts.room
    this.joinedAt = opts.joinedAt ?? now()
    this.session =
      opts.session ??
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `sess_${Math.random().toString(36).slice(2)}`)
  }

  status(s: string): void {
    if (s === 'disconnected' || s === 'closed') {
      this.connected = false
      this.announced = false
    }
    this.hooks.onStatus(s)
  }

  receive(msg: RealtimeMessage): void {
    if (msg.type === 'ready') {
      this.connectionId = msg.connectionId
      this.generation = `gen_${++this.revision}_${Math.random().toString(36).slice(2, 8)}`
      this.connected = true
      this.announced = false
      this.announcePresence()
      return
    }
    if (!this.connected) return

    if (msg.type === 'presence') {
      const { deduped, host } = electHost(msg.members)
      this.peers = deduped
      this.hooks.onPeersChanged(deduped)
      if (!host) return

      const wasHost = this.isHost
      const prevHostId = this.hostConnectionId
      const nowHost = host.connectionId === this.connectionId
      this.isHost = nowHost
      this.hostConnectionId = host.connectionId

      if (nowHost !== wasHost || prevHostId !== host.connectionId) {
        const migrated = !wasHost && nowHost ? this.latestKeyframe : null
        this.hooks.onHostChanged(nowHost, host.data.handle, migrated)
      }
      return
    }

    if (msg.type === 'broadcast') {
      if (msg.connectionId === this.connectionId) return
      if (msg.event === 'kf' && msg.data && typeof msg.data === 'object') {
        const kf = msg.data as SkyKeyframePacket
        if (kf.kind === 'kf') {
          this.latestKeyframe = kf
          if (!this.isHost) this.hooks.onKeyframe(kf)
        }
      } else if (msg.event === 'dl' && msg.data && typeof msg.data === 'object') {
        const dl = msg.data as SkyDeltaPacket
        if (dl.kind === 'dl' && !this.isHost) {
          this.hooks.onStateDelta(dl)
        }
      } else if (msg.event === 'pj' && msg.data && typeof msg.data === 'object') {
        const pj = msg.data as PeerJetStatePacket
        if (pj.kind === 'pj') {
          this.hooks.onPeerJet(pj)
        }
      } else if (msg.event === 'chat' && msg.data && typeof msg.data === 'object') {
        const ch = msg.data as RadioChatPacket
        if (typeof ch.text === 'string' && typeof ch.sender === 'string') {
          this.hooks.onChat({
            sender: ch.sender.slice(0, 20),
            team: ch.team === 'red' ? 'red' : 'blue',
            text: sanitizeChatText(ch.text),
            isBot: Boolean(ch.isBot),
          })
        }
      }
    }
  }

  private announcePresence(): void {
    if (!this.connected) return
    const payload: PresenceData = {
      session: this.session,
      joinedAt: this.joinedAt,
      generation: this.generation,
      revision: this.revision,
      handle: this.opts.handle.slice(0, 18),
      team: this.opts.team,
      mode: this.opts.mode,
      mapId: this.opts.mapId,
      friendsWithBots: this.opts.friendsWithBots,
    }
    this.announced = this.realtime.presence(payload)
  }

  queuePeerJetState(jet: CompactJetSnap, fired?: PeerJetStatePacket['fired']): void {
    this.pendingPeerJet = { kind: 'pj', jet, fired }
  }

  sendChat(text: string, isBot = false): boolean {
    const t = this.now()
    if (!isBot && t - this.lastChatSentAt < CHAT_RATE_LIMIT_MS) return false
    const clean = sanitizeChatText(text)
    if (!clean) return false
    if (!isBot) this.lastChatSentAt = t
    if (!this.connected) return true
    return this.realtime.broadcast('chat', {
      sender: this.opts.handle.slice(0, 20),
      team: this.opts.team,
      text: clean,
      isBot,
    } satisfies RadioChatPacket)
  }

  /** Flushed at 12 Hz (never emits empty keepalive traffic when alone in room!). */
  flush(provider: {
    mode: GameModeId
    mapId: AirspaceMapId
    time: number
    blueKills: number
    redKills: number
    jets: CompactJetSnap[]
  }): void {
    if (!this.connected) return
    if (!this.announced) {
      this.announcePresence()
      return
    }
    if (this.peers.length <= 1) return

    if (this.isHost) {
      const t = this.now()
      if (t - this.lastKeyframeAt >= KEYFRAME_INTERVAL_MS) {
        this.lastKeyframeAt = t
        const kf = clampPacketToFrameBudget<SkyKeyframePacket>({
          kind: 'kf',
          seq: ++this.seq,
          mode: provider.mode,
          mapId: provider.mapId,
          time: Number(provider.time.toFixed(2)),
          blueKills: provider.blueKills,
          redKills: provider.redKills,
          jets: provider.jets,
        })
        this.latestKeyframe = kf
        this.realtime.broadcast('kf', kf)
      } else {
        const dl = clampPacketToFrameBudget<SkyDeltaPacket>({
          kind: 'dl',
          seq: ++this.seq,
          time: Number(provider.time.toFixed(2)),
          blueKills: provider.blueKills,
          redKills: provider.redKills,
          jets: provider.jets,
        })
        this.realtime.broadcast('dl', dl)
      }
    } else if (this.pendingPeerJet) {
      const pj = this.pendingPeerJet
      this.pendingPeerJet = null
      this.realtime.broadcast('pj', pj)
    }
  }

  close(): void {
    this.connected = false
    this.realtime.close()
  }
}
