export interface RealtimeMember {
  connectionId: string
  userId: string
  data: unknown
}

export type RealtimeMessage =
  | { type: 'ready'; connectionId: string; userId: string; expiresInMs?: number }
  | { type: 'presence'; members: RealtimeMember[] }
  | {
      type: 'broadcast'
      connectionId: string | null
      userId: string | null
      event: string
      data: unknown
    }

export interface RealtimeConnection {
  broadcast(event: string, data: unknown): boolean
  presence(data: unknown): boolean
  close(): void
}

export function connectRealtime(options: {
  ticketUrl?: string
  room: string
  getAuthHeader?: () => string | null | Promise<string | null>
  onMessage(message: RealtimeMessage): void
  onStatus(status: string): void
  websocketUrl?: (url: string) => string
}): RealtimeConnection
