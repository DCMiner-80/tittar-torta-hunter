// Hangar progression, airframes, 5 upgrade tracks, liveries, daily sortie,
// AND strict progressive unlock gating so new players start clean and focused!

import { isDifficultyId, type DifficultyId } from './difficulty'
import { MISSION_COUNT } from './leaderboards'
import type { AirspaceMapId } from './maps'

export type AirframeId = 'f22' | 'fa18' | 'su57' | 'f14' | 'darkstar'
export type LiveryId = 'stealth_gray' | 'navy_blue' | 'arctic_camo' | 'desert_sand' | 'eclipse_ace'
export type UpgradeTrackId = 'engines' | 'vectoring' | 'avionics' | 'armaments' | 'stealth'
export type WeaponId = 'vulcan' | 'sidewinder' | 'amraam' | 'agm88'
export const WEAPON_IDS: readonly WeaponId[] = ['vulcan', 'sidewinder', 'amraam', 'agm88']

export interface AirframeSpec {
  id: AirframeId
  name: string
  role: string
  unlockMission: number // 0 = starter, 3 = after M3, 4 = after M4, 5 = after M5, 6 = after M6
  cost: number
  baseCruiseSpeed: number // m/s
  maxAfterburnerSpeed: number // m/s (Mach 1.0 = 340 m/s in our crisp arcade-sim scale -> ~260..440 m/s)
  turnRate: number // rad/s base pitch/yaw agility
  rollRate: number // rad/s
  maxHp: number
  primaryColor: number
  accentColor: number
  swingWing?: boolean
}

export const AIRFRAMES: Record<AirframeId, AirframeSpec> = {
  f22: {
    id: 'f22',
    name: 'F-22 Raptor',
    role: '5th-gen air superiority',
    unlockMission: 0,
    cost: 0,
    baseCruiseSpeed: 145,
    maxAfterburnerSpeed: 285,
    turnRate: 1.48,
    rollRate: 2.6,
    maxHp: 130,
    primaryColor: 0x7a8796,
    accentColor: 0x5c6875,
  },
  fa18: {
    id: 'fa18',
    name: 'F/A-18 Hornet',
    role: 'Carrier strike fighter',
    unlockMission: 3,
    cost: 600,
    baseCruiseSpeed: 138,
    maxAfterburnerSpeed: 272,
    turnRate: 1.56,
    rollRate: 2.75,
    maxHp: 140,
    primaryColor: 0x6b7785,
    accentColor: 0x2f435a,
  },
  su57: {
    id: 'su57',
    name: 'Su-57 Felon',
    role: 'Super-maneuverable flanker',
    unlockMission: 4,
    cost: 1100,
    baseCruiseSpeed: 152,
    maxAfterburnerSpeed: 298,
    turnRate: 1.66,
    rollRate: 2.9,
    maxHp: 135,
    primaryColor: 0x4b5c69,
    accentColor: 0x8ea4b5,
  },
  f14: {
    id: 'f14',
    name: 'F-14 Swing-Wing',
    role: 'Classic fleet interceptor',
    unlockMission: 5,
    cost: 1600,
    baseCruiseSpeed: 156,
    maxAfterburnerSpeed: 310,
    turnRate: 1.52,
    rollRate: 2.55,
    maxHp: 150,
    primaryColor: 0x7b838a,
    accentColor: 0xd1a33a,
    swingWing: true,
  },
  darkstar: {
    id: 'darkstar',
    name: 'Nightshade X-1',
    role: 'Hypersonic stealth prototype',
    unlockMission: 6,
    cost: 2400,
    baseCruiseSpeed: 172,
    maxAfterburnerSpeed: 350,
    turnRate: 1.72,
    rollRate: 3.0,
    maxHp: 155,
    primaryColor: 0x22272e,
    accentColor: 0x6da34d,
  },
}

export interface LiverySpec {
  id: LiveryId
  name: string
  unlockMission: number
  fuselageHex: number
  wingHex: number
  stripeHex: number
}

export const LIVERIES: Record<LiveryId, LiverySpec> = {
  stealth_gray: {
    id: 'stealth_gray',
    name: 'Stealth slate',
    unlockMission: 0,
    fuselageHex: 0x7a8796,
    wingHex: 0x5c6875,
    stripeHex: 0x6da34d,
  },
  navy_blue: {
    id: 'navy_blue',
    name: 'Pacific navy',
    unlockMission: 2,
    fuselageHex: 0x3b5978,
    wingHex: 0x2b435c,
    stripeHex: 0xe6b84c,
  },
  desert_sand: {
    id: 'desert_sand',
    name: 'Canyon aggressor',
    unlockMission: 3,
    fuselageHex: 0xa38564,
    wingHex: 0x7d6348,
    stripeHex: 0xd95f43,
  },
  arctic_camo: {
    id: 'arctic_camo',
    name: 'Glacier splinter',
    unlockMission: 5,
    fuselageHex: 0xbecad6,
    wingHex: 0x8496a8,
    stripeHex: 0x4986c4,
  },
  eclipse_ace: {
    id: 'eclipse_ace',
    name: 'Eclipse black',
    unlockMission: 6,
    fuselageHex: 0x1d2024,
    wingHex: 0x14171a,
    stripeHex: 0xcf2f2f,
  },
}

export interface UpgradeTrackSpec {
  id: UpgradeTrackId
  name: string
  detail: string
  maxLevel: number
  costs: number[]
}

export const UPGRADE_TRACKS: UpgradeTrackSpec[] = [
  {
    id: 'engines',
    name: 'Engines',
    detail: 'Top Mach speed and afterburner recharge',
    maxLevel: 4,
    costs: [180, 340, 560, 850],
  },
  {
    id: 'vectoring',
    name: 'Thrust vectoring',
    detail: 'Turn rate and high-G agility',
    maxLevel: 4,
    costs: [180, 340, 560, 850],
  },
  {
    id: 'avionics',
    name: 'Avionics',
    detail: 'Faster missile lock and radar range',
    maxLevel: 4,
    costs: [200, 380, 620, 900],
  },
  {
    id: 'armaments',
    name: 'Armaments',
    detail: 'Cannon cooling and extra missile rack',
    maxLevel: 4,
    costs: [220, 420, 680, 960],
  },
  {
    id: 'stealth',
    name: 'Stealth airframe',
    detail: 'Hull armor and faster flare reload',
    maxLevel: 4,
    costs: [200, 380, 620, 900],
  },
]

export interface PilotProfile {
  credits: number
  xp: number
  completedMissions: number[] // e.g. [1, 2, 3]
  unlockedAirframes: AirframeId[]
  selectedAirframe: AirframeId
  selectedLivery: LiveryId
  upgrades: Record<UpgradeTrackId, number>
  /** Pro flying: classic 6-DOF keyboard controls. */
  proFlightControls: boolean
  /** Assisted flight (the default); off is the Standard arcade model. Ignored while Pro is on. */
  flightAssist: boolean
  /** Campaign difficulty; a first-time pilot starts on Easy. */
  difficulty: DifficultyId
  cockpitDefault: boolean
  soundMuted: boolean
  musicOn: boolean
  /** null follows the device's light/dark setting. */
  theme: 'dark' | 'light' | null
  bestOpenSkyKills: number
  bestOpenSkyScore: number
  bestSquadronScore: number
  /** Fastest clear per mission number ('1'..'12'), seconds. */
  bestMissionTimeSec: Record<string, number>
  /** Most stars (0..3) earned per mission number. */
  missionStars: Record<string, number>
  bestCanyonTimeSec: number | null
  /** Every credit ever earned; spent credits follow from what is owned, so balance = earned - spent. */
  creditsEarned: number
  /** When this copy was last saved (ms); breaks ties on settings when two copies are merged. */
  savedAt: number
  dailyDate: string
  dailyKills: number
  dailyClaimed: boolean
  streakDays: number
  totalSorties: number
}

export const DAILY_SORTIE_GOAL = 5
export const DAILY_SORTIE_REWARD = 350

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

export function createDefaultProfile(): PilotProfile {
  return {
    credits: 0,
    xp: 0,
    completedMissions: [],
    unlockedAirframes: ['f22'],
    selectedAirframe: 'f22',
    selectedLivery: 'stealth_gray',
    upgrades: {
      engines: 0,
      vectoring: 0,
      avionics: 0,
      armaments: 0,
      stealth: 0,
    },
    proFlightControls: false,
    flightAssist: true,
    difficulty: 'easy',
    cockpitDefault: false,
    soundMuted: false,
    musicOn: true,
    theme: null,
    bestOpenSkyKills: 0,
    bestOpenSkyScore: 0,
    bestSquadronScore: 0,
    bestMissionTimeSec: {},
    missionStars: {},
    bestCanyonTimeSec: null,
    creditsEarned: 0,
    savedAt: 0,
    dailyDate: todayIsoDate(),
    dailyKills: 0,
    dailyClaimed: false,
    streakDays: 1,
    totalSorties: 0,
  }
}

/** The three ways to fly (flight.ts): Assisted is the default, Standard the plain arcade model, Pro 6-DOF. */
export type FlightModelId = 'assisted' | 'standard' | 'pro'

export const FLIGHT_MODEL_LABELS: Record<FlightModelId, string> = {
  assisted: 'Assisted',
  standard: 'Standard',
  pro: 'Pro',
}

export function flightModelOf(profile: Pick<PilotProfile, 'proFlightControls' | 'flightAssist'>): FlightModelId {
  return profile.proFlightControls ? 'pro' : profile.flightAssist ? 'assisted' : 'standard'
}

export function setFlightModel(profile: PilotProfile, model: FlightModelId): void {
  profile.proFlightControls = model === 'pro'
  profile.flightAssist = model === 'assisted'
}

/** V and the flight menu step Assisted -> Standard -> Pro -> Assisted. */
export function nextFlightModel(model: FlightModelId): FlightModelId {
  return model === 'assisted' ? 'standard' : model === 'standard' ? 'pro' : 'assisted'
}

export function highestCompletedMission(profile: PilotProfile): number {
  return profile.completedMissions.reduce((acc, n) => (n > acc ? n : acc), 0)
}

/** Strict incremental disclosure helpers: introduce ONE new mechanic per early mission! */
export function isTutorialComplete(profile: PilotProfile): boolean {
  return profile.completedMissions.includes(1)
}

export function isAfterburnerUnlockedForProfile(profile: PilotProfile): boolean {
  return profile.completedMissions.includes(1)
}

export function isHangarUnlocked(profile: PilotProfile): boolean {
  return profile.completedMissions.includes(2)
}

export function isOpenSkyUnlocked(profile: PilotProfile): boolean {
  return profile.completedMissions.includes(3)
}

export function isSquadronUnlocked(profile: PilotProfile): boolean {
  return profile.completedMissions.includes(4)
}

export function isWeaponUnlockedForProfile(profile: PilotProfile, weapon: WeaponId): boolean {
  if (weapon === 'vulcan') return profile.completedMissions.includes(1)
  if (weapon === 'sidewinder') return profile.completedMissions.includes(2)
  if (weapon === 'agm88') return profile.completedMissions.includes(3)
  if (weapon === 'amraam') return profile.completedMissions.includes(4)
  return false
}

export function isMapUnlocked(profile: PilotProfile, mapId: AirspaceMapId): boolean {
  if (mapId === 'pacific') return true
  if (mapId === 'canyon') return profile.completedMissions.includes(4)
  if (mapId === 'glacier') return profile.completedMissions.includes(5)
  if (mapId === 'storm') return profile.completedMissions.includes(5)
  return false
}

export function isMissionUnlocked(profile: PilotProfile, missionNum: number): boolean {
  if (missionNum <= 1) return true
  return profile.completedMissions.includes(missionNum - 1)
}

export function getPilotRankLabel(xp: number): string {
  if (xp >= 4500) return 'Ace of the Skies'
  if (xp >= 2600) return 'Squadron Commander'
  if (xp >= 1400) return 'Flight Lead'
  if (xp >= 550) return 'Wingman'
  return 'Cadet'
}

/** Computes effective jet performance multipliers from selected airframe + Hangar upgrades. */
export interface ComputedJetStats {
  cruiseSpeed: number
  maxAfterburnerSpeed: number
  afterburnerDrainRate: number
  afterburnerRegenRate: number
  turnRate: number
  rollRate: number
  maxHp: number
  lockTimeScale: number // lower = faster lock
  radarRange: number
  cannonHeatRate: number
  sidewinderMax: number
  amraamMax: number
  agm88Max: number
  flareCooldown: number
}

export function computeJetStats(profile: PilotProfile): ComputedJetStats {
  const frame = AIRFRAMES[profile.selectedAirframe] ?? AIRFRAMES.f22
  const u = profile.upgrades
  return {
    cruiseSpeed: frame.baseCruiseSpeed * (1 + u.engines * 0.05),
    maxAfterburnerSpeed: frame.maxAfterburnerSpeed * (1 + u.engines * 0.06),
    afterburnerDrainRate: Math.max(0.09, 0.155 - u.engines * 0.015),
    afterburnerRegenRate: 0.16 + u.engines * 0.025,
    turnRate: frame.turnRate * (1 + u.vectoring * 0.08),
    rollRate: frame.rollRate * (1 + u.vectoring * 0.07),
    maxHp: Math.round(frame.maxHp * (1 + u.stealth * 0.1)),
    lockTimeScale: Math.max(0.55, 1 - u.avionics * 0.11),
    radarRange: 2400 + u.avionics * 320,
    cannonHeatRate: Math.max(0.16, 0.28 - u.armaments * 0.028),
    sidewinderMax: 6 + u.armaments * 2,
    amraamMax: 4 + u.armaments,
    agm88Max: 4 + u.armaments,
    flareCooldown: Math.max(3.0, 5.2 - u.stealth * 0.5),
  }
}

export function buyUpgrade(profile: PilotProfile, trackId: UpgradeTrackId): boolean {
  const track = UPGRADE_TRACKS.find((t) => t.id === trackId)
  if (!track) return false
  const cur = profile.upgrades[trackId] ?? 0
  if (cur >= track.maxLevel) return false
  const cost = track.costs[cur]!
  if (profile.credits < cost) return false
  profile.credits -= cost
  profile.upgrades[trackId] = cur + 1
  return true
}

export function unlockOrSelectAirframe(profile: PilotProfile, id: AirframeId): boolean {
  const spec = AIRFRAMES[id]
  if (!spec) return false
  if (profile.unlockedAirframes.includes(id)) {
    profile.selectedAirframe = id
    return true
  }
  if (spec.unlockMission > 0 && !profile.completedMissions.includes(spec.unlockMission)) {
    return false
  }
  if (profile.credits < spec.cost) return false
  profile.credits -= spec.cost
  profile.unlockedAirframes.push(id)
  profile.selectedAirframe = id
  return true
}

const PROFILE_STORAGE_KEY = 'skyraptor_f22_profile_v1'

/**
 * This browser's copy of a pilot. Guests keep the original key (existing saves); each signed-in
 * Freebuff account gets its own, so two accounts on one browser never share progress.
 */
export function profileStorageKey(playerId: string | null): string {
  return playerId?.startsWith('fb:') ? `${PROFILE_STORAGE_KEY}:${playerId}` : PROFILE_STORAGE_KEY
}

export function loadLocalProfile(key = PROFILE_STORAGE_KEY): PilotProfile {
  const base = createDefaultProfile()
  if (typeof localStorage === 'undefined') return base
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return base
    return mergeProfile(base, JSON.parse(raw))
  } catch {
    return base
  }
}

export function saveLocalProfile(profile: PilotProfile, key = PROFILE_STORAGE_KEY): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(profile))
  } catch {
    // ignore storage errors in strict sandboxed iframes
  }
}

function finiteNonNeg(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
}

/** Credits spent on what this profile owns (upgrade levels and bought jets). */
export function spentCredits(profile: Pick<PilotProfile, 'upgrades' | 'unlockedAirframes'>): number {
  let spent = 0
  for (const t of UPGRADE_TRACKS) {
    const lv = Math.min(t.maxLevel, profile.upgrades[t.id] ?? 0)
    for (let i = 0; i < lv; i++) spent += t.costs[i]!
  }
  for (const id of profile.unlockedAirframes) spent += AIRFRAMES[id]?.cost ?? 0
  return spent
}

function sanitizeMissionTimes(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!raw || typeof raw !== 'object') return out
  for (let n = 1; n <= MISSION_COUNT; n++) {
    const v = finiteNonNeg((raw as Record<string, unknown>)[String(n)])
    if (v !== null && v > 0) out[String(n)] = Math.round(v * 10) / 10
  }
  return out
}

function sanitizeMissionStars(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!raw || typeof raw !== 'object') return out
  for (let n = 1; n <= MISSION_COUNT; n++) {
    const v = finiteNonNeg((raw as Record<string, unknown>)[String(n)])
    if (v !== null && v >= 1) out[String(n)] = Math.min(3, Math.round(v))
  }
  return out
}

/**
 * Cleans a stored or received profile. Fields missing from `raw` fall back to `base` for
 * credits and XP and to defaults otherwise; anything malformed is dropped.
 */
export function mergeProfile(base: PilotProfile, raw: unknown): PilotProfile {
  if (!raw || typeof raw !== 'object') return base
  const p = raw as Partial<PilotProfile>
  const today = todayIsoDate()
  const sameDay = p.dailyDate === today
  const unlockedAirframes: AirframeId[] = Array.isArray(p.unlockedAirframes)
    ? ([...new Set(p.unlockedAirframes.filter((a) => typeof a === 'string' && a in AIRFRAMES))] as AirframeId[])
    : ['f22']
  if (!unlockedAirframes.includes('f22')) unlockedAirframes.unshift('f22')

  // Mission numbers 1..6 kept their slots when the campaign grew to 12, so old clears carry over as is.
  const completedMissions = Array.isArray(p.completedMissions)
    ? [
        ...new Set(
          p.completedMissions.filter((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MISSION_COUNT),
        ),
      ].sort((a, b) => a - b)
    : []

  const upgrades: Record<UpgradeTrackId, number> = {
    engines: Math.min(4, Math.max(0, Math.round(p.upgrades?.engines ?? 0))),
    vectoring: Math.min(4, Math.max(0, Math.round(p.upgrades?.vectoring ?? 0))),
    avionics: Math.min(4, Math.max(0, Math.round(p.upgrades?.avionics ?? 0))),
    armaments: Math.min(4, Math.max(0, Math.round(p.upgrades?.armaments ?? 0))),
    stealth: Math.min(4, Math.max(0, Math.round(p.upgrades?.stealth ?? 0))),
  }
  for (const k of Object.keys(upgrades) as UpgradeTrackId[]) {
    if (!Number.isFinite(upgrades[k])) upgrades[k] = 0
  }

  // Balance = earned - spent. Profiles saved before `creditsEarned` existed only had a balance.
  const spent = spentCredits({ upgrades, unlockedAirframes })
  const balance = finiteNonNeg(p.credits) ?? base.credits
  const creditsEarned = Math.round(Math.max(finiteNonNeg(p.creditsEarned) ?? 0, balance + spent))

  return {
    credits: Math.max(0, creditsEarned - spent),
    xp: Math.round(finiteNonNeg(p.xp) ?? base.xp),
    completedMissions,
    unlockedAirframes,
    selectedAirframe:
      typeof p.selectedAirframe === 'string' && unlockedAirframes.includes(p.selectedAirframe as AirframeId)
        ? (p.selectedAirframe as AirframeId)
        : 'f22',
    selectedLivery:
      typeof p.selectedLivery === 'string' && p.selectedLivery in LIVERIES
        ? (p.selectedLivery as LiveryId)
        : 'stealth_gray',
    upgrades,
    proFlightControls: Boolean(p.proFlightControls),
    flightAssist: p.flightAssist !== false,
    // Saves from before difficulty existed: a pilot with clears starts on Normal, a new one on Easy.
    difficulty: isDifficultyId(p.difficulty) ? p.difficulty : completedMissions.length > 0 ? 'normal' : 'easy',
    cockpitDefault: Boolean(p.cockpitDefault),
    soundMuted: Boolean(p.soundMuted),
    musicOn: p.musicOn !== false,
    theme: p.theme === 'dark' || p.theme === 'light' ? p.theme : null,
    bestOpenSkyKills: Math.round(finiteNonNeg(p.bestOpenSkyKills) ?? 0),
    bestOpenSkyScore: Math.round(finiteNonNeg(p.bestOpenSkyScore) ?? 0),
    bestSquadronScore: Math.round(finiteNonNeg(p.bestSquadronScore) ?? 0),
    bestMissionTimeSec: sanitizeMissionTimes(p.bestMissionTimeSec),
    missionStars: sanitizeMissionStars(p.missionStars),
    bestCanyonTimeSec: finiteNonNeg(p.bestCanyonTimeSec),
    creditsEarned,
    savedAt: Math.round(finiteNonNeg(p.savedAt) ?? 0),
    dailyDate: today,
    dailyKills: sameDay ? Math.round(finiteNonNeg(p.dailyKills) ?? 0) : 0,
    dailyClaimed: sameDay ? Boolean(p.dailyClaimed) : false,
    streakDays: Math.max(1, Math.round(finiteNonNeg(p.streakDays) ?? 1)),
    totalSorties: Math.round(finiteNonNeg(p.totalSorties) ?? 0),
  }
}

/** A clean profile from anything stored or received. */
export function sanitizeProfile(raw: unknown): PilotProfile {
  return mergeProfile(createDefaultProfile(), raw)
}

function minDefined(a: number | null, b: number | null): number | null {
  if (a === null) return b
  if (b === null) return a
  return Math.min(a, b)
}

/**
 * Joins two copies of the same pilot (this browser and the server, or two tabs) so neither
 * loses progress: unlocks, missions and upgrades are unioned, counters and bests keep the
 * better value, and settings come from the copy saved last.
 */
export function mergeProgress(aRaw: unknown, bRaw: unknown): PilotProfile {
  const a = sanitizeProfile(aRaw)
  const b = sanitizeProfile(bRaw)
  const newer = b.savedAt >= a.savedAt ? b : a

  const unlockedAirframes = [...new Set([...a.unlockedAirframes, ...b.unlockedAirframes])]
  const upgrades = { ...a.upgrades }
  for (const k of Object.keys(upgrades) as UpgradeTrackId[]) upgrades[k] = Math.max(a.upgrades[k], b.upgrades[k])

  const bestMissionTimeSec: Record<string, number> = { ...a.bestMissionTimeSec }
  for (const [k, v] of Object.entries(b.bestMissionTimeSec)) {
    const cur = bestMissionTimeSec[k]
    bestMissionTimeSec[k] = cur === undefined ? v : Math.min(cur, v)
  }

  const missionStars: Record<string, number> = { ...a.missionStars }
  for (const [k, v] of Object.entries(b.missionStars)) missionStars[k] = Math.max(missionStars[k] ?? 0, v)

  const creditsEarned = Math.max(a.creditsEarned, b.creditsEarned)
  const spent = spentCredits({ upgrades, unlockedAirframes })

  return {
    ...newer,
    credits: Math.max(0, creditsEarned - spent),
    creditsEarned,
    xp: Math.max(a.xp, b.xp),
    completedMissions: [...new Set([...a.completedMissions, ...b.completedMissions])].sort((x, y) => x - y),
    unlockedAirframes,
    selectedAirframe: unlockedAirframes.includes(newer.selectedAirframe) ? newer.selectedAirframe : 'f22',
    upgrades,
    bestOpenSkyKills: Math.max(a.bestOpenSkyKills, b.bestOpenSkyKills),
    bestOpenSkyScore: Math.max(a.bestOpenSkyScore, b.bestOpenSkyScore),
    bestSquadronScore: Math.max(a.bestSquadronScore, b.bestSquadronScore),
    bestMissionTimeSec,
    missionStars,
    bestCanyonTimeSec: minDefined(a.bestCanyonTimeSec, b.bestCanyonTimeSec),
    savedAt: Math.max(a.savedAt, b.savedAt),
    dailyKills: Math.max(a.dailyKills, b.dailyKills),
    dailyClaimed: a.dailyClaimed || b.dailyClaimed,
    streakDays: Math.max(a.streakDays, b.streakDays),
    totalSorties: Math.max(a.totalSorties, b.totalSorties),
  }
}

/**
 * Folds a guest's progress into the Freebuff account it signed in as. Unlike mergeProgress
 * (two copies of one pilot), these are two pilots' worth of play: XP, sorties and credits
 * earned add up, unlocks union and bests keep the better value. Run it once per guest.
 */
export function absorbGuestProgress(accountRaw: unknown, guestRaw: unknown): PilotProfile {
  const account = sanitizeProfile(accountRaw)
  const guest = sanitizeProfile(guestRaw)
  const merged = mergeProgress(account, guest)
  const creditsEarned = account.creditsEarned + guest.creditsEarned
  return {
    ...merged,
    creditsEarned,
    credits: Math.max(0, creditsEarned - spentCredits(merged)),
    xp: account.xp + guest.xp,
    totalSorties: account.totalSorties + guest.totalSorties,
  }
}
