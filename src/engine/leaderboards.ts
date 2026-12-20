// Leaderboards: one board per thing the game measures, shared by the worker (which checks
// every run against these bounds) and the home screen (which lists and formats them).

export type BoardGroup = 'missions' | 'opensky' | 'squadron'
export type BoardMetric = 'time' | 'score' | 'kills'

export interface BoardDef {
  /** Stored key in D1; never rename one, or its scores disappear. */
  id: string
  group: BoardGroup
  /** Short chip label on the home screen. */
  label: string
  /** What the board ranks, in a few words. */
  title: string
  metric: BoardMetric
  /** 'asc' ranks the lowest value first (times). */
  order: 'asc' | 'desc'
}

/** Campaign missions 1..12; each has a fastest-clear board `mission-<n>`. */
export const MISSION_COUNT = 12
/** No mission can be flown in less than this, even at full burner. */
export const MISSION_MIN_SEC = 10
export const MISSION_MAX_SEC = 3600
/** Open Sky and Squadron rounds end at 240 s; a little slack for the last frame. */
export const ARENA_MAX_SEC = 250
export const OPEN_SKY_MAX_KILLS = 20
export const SQUADRON_MAX_KILLS = 40
export const SCORE_MAX = 40_000
/** A kill is worth at most 200 x the 5x ace bounty in Open Sky, 200 x 2 in Squadron. */
const OPEN_SKY_MAX_KILL_POINTS = 1000
const SQUADRON_MAX_KILL_POINTS = 400
/** Ground targets (3 per map at most, 450 each), a carrier (1000) and the 300 win bonus. */
const NON_KILL_POINTS_MAX = 3 * 450 + 1000 + 300

export const LEADERBOARDS: readonly BoardDef[] = [
  ...Array.from({ length: MISSION_COUNT }, (_, i): BoardDef => ({
    id: `mission-${i + 1}`,
    group: 'missions',
    label: `M${i + 1}`,
    title: `Mission ${i + 1} · fastest clear`,
    metric: 'time',
    order: 'asc',
  })),
  { id: 'opensky', group: 'opensky', label: 'Score', title: 'Open Sky · best score', metric: 'score', order: 'desc' },
  { id: 'opensky-kills', group: 'opensky', label: 'Kills', title: 'Open Sky · most kills', metric: 'kills', order: 'desc' },
  { id: 'squadron', group: 'squadron', label: 'Score', title: 'Squadron 6v6 · best score', metric: 'score', order: 'desc' },
]

export const BOARD_GROUPS: ReadonlyArray<{ id: BoardGroup; label: string }> = [
  { id: 'missions', label: 'Missions' },
  { id: 'opensky', label: 'Open Sky' },
  { id: 'squadron', label: 'Squadron' },
]

export function getBoard(id: string): BoardDef | null {
  return LEADERBOARDS.find((b) => b.id === id) ?? null
}

export function boardsInGroup(group: BoardGroup): BoardDef[] {
  return LEADERBOARDS.filter((b) => b.group === group)
}

/** Ranks a before b. */
export function isBetter(board: BoardDef, a: number, b: number): boolean {
  return board.order === 'asc' ? a < b : a > b
}

export function formatBoardValue(board: BoardDef, value: number): string {
  if (board.metric === 'time') {
    const tenths = Math.round(value * 10)
    const m = Math.floor(tenths / 600)
    const s = (tenths % 600) / 10
    return `${m}:${s.toFixed(1).padStart(4, '0')}`
  }
  if (board.metric === 'kills') return `${Math.round(value)} ${Math.round(value) === 1 ? 'kill' : 'kills'}`
  return Math.round(value).toLocaleString('en-US')
}

/** What a finished sortie reports; the worker turns it into board entries. */
export interface RunReport {
  mode: string
  missionNum: number
  score: number
  kills: number
  timeSec: number
  victory: boolean
}

export type RunCheck =
  | { ok: true; entries: Array<{ board: BoardDef; value: number }> }
  | { ok: false; error: string }

function isWhole(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n)
}

/**
 * Checks a run against what the game can actually produce and says which boards it counts for.
 * A lost mission or a co-op sortie is valid but counts for no board.
 */
export function checkRun(raw: unknown): RunCheck {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid run.' }
  const r = raw as Partial<RunReport>
  const { mode, missionNum, score, kills, timeSec, victory } = r
  if (mode !== 'campaign' && mode !== 'opensky' && mode !== 'squadron' && mode !== 'coop') {
    return { ok: false, error: 'Unknown mode.' }
  }
  if (!isWhole(score) || score < 0 || score > SCORE_MAX) return { ok: false, error: 'Score out of range.' }
  if (!isWhole(kills) || kills < 0) return { ok: false, error: 'Kills out of range.' }
  if (typeof timeSec !== 'number' || !Number.isFinite(timeSec) || timeSec < 0) {
    return { ok: false, error: 'Time out of range.' }
  }
  if (typeof victory !== 'boolean') return { ok: false, error: 'Invalid run.' }

  if (mode === 'coop') return { ok: true, entries: [] }

  if (mode === 'campaign') {
    if (!isWhole(missionNum) || missionNum < 1 || missionNum > MISSION_COUNT) {
      return { ok: false, error: 'Unknown mission.' }
    }
    if (timeSec > MISSION_MAX_SEC) return { ok: false, error: 'Time out of range.' }
    if (!victory) return { ok: true, entries: [] }
    if (timeSec < MISSION_MIN_SEC) return { ok: false, error: 'Time out of range.' }
    const board = getBoard(`mission-${missionNum}`)!
    return { ok: true, entries: [{ board, value: Math.round(timeSec * 10) / 10 }] }
  }

  if (timeSec > ARENA_MAX_SEC) return { ok: false, error: 'Time out of range.' }
  const maxKills = mode === 'opensky' ? OPEN_SKY_MAX_KILLS : SQUADRON_MAX_KILLS
  // A kill takes a second or two at the very least.
  if (kills > maxKills || kills > 1 + timeSec / 2) return { ok: false, error: 'Kills out of range.' }
  const perKill = mode === 'opensky' ? OPEN_SKY_MAX_KILL_POINTS : SQUADRON_MAX_KILL_POINTS
  if (score > kills * perKill + NON_KILL_POINTS_MAX) return { ok: false, error: 'Score out of range.' }

  // A sortie with nothing to show ranks nowhere.
  const entries =
    mode === 'opensky'
      ? [
          { board: getBoard('opensky')!, value: score },
          { board: getBoard('opensky-kills')!, value: kills },
        ]
      : [{ board: getBoard('squadron')!, value: score }]
  return { ok: true, entries: entries.filter((e) => e.value > 0) }
}
