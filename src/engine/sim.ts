// The 60 Hz match simulation (`src/engine/sim.ts`): flight physics, Rapier3D collision, AI pilots,
// weapons and flares, the arena modes (Open Sky, Squadron) and relay snapshots. Campaign missions
// are scripted in `src/engine/campaign.ts`; difficulty is one table in `src/engine/difficulty.ts`.

import {
  ONLINE_PILOT_ROSTER,
  stepAiPilot,
  type AiTargetView,
  type BotKpiStats,
  type BotMemory,
  type PilotArchetype,
} from './ai'
import { createMissionScript, type MissionScript } from './campaign'
import { ARENA_AI, getDifficulty, type DifficultyId, type DifficultySpec } from './difficulty'
import {
  createInitialFlightState,
  MACH_1_SPEED,
  stepJetFlight,
  type FlightControlInput,
  type JetFlightState,
} from './flight'
import {
  AIRSPACE_MAPS,
  canyonCenterX,
  sampleFloorHeight,
  sampleTerrainHeight,
  type AirspaceMapId,
} from './maps'
import {
  clamp,
  computeLeadPoint,
  createRng,
  dequantizeQuat,
  qForward,
  qLookRotation,
  qSlerp,
  quantizeQuat,
  v3Add,
  v3Dist,
  v3DistSq,
  v3Dot,
  v3Lerp,
  v3Norm,
  v3Scale,
  v3Sub,
  type Quat,
  type Vec3,
} from './math'
import {
  CAMPAIGN_MISSION_COUNT,
  getMissionDef,
  rateMission,
  starCount,
  type CampaignMissionDef,
  type GameModeId,
  type StarResult,
  type TutorialStepId,
} from './missions'
import type { FlightPhysicsWorld } from './physics'
import {
  AIRFRAMES,
  computeJetStats,
  createDefaultProfile,
  DAILY_SORTIE_GOAL,
  DAILY_SORTIE_REWARD,
  isWeaponUnlockedForProfile,
  type AirframeId,
  type ComputedJetStats,
  type LiveryId,
  type PilotProfile,
  type WeaponId,
} from './progression'
import {
  evaluateLockRate,
  stepMissile,
  WEAPONS,
  type ActiveFlare,
  type ActiveMissile,
  type CannonRound,
  type ExplosionFx,
} from './weapons'

export interface JetEntity {
  id: string
  handle: string
  team: 'blue' | 'red'
  isPlayer: boolean
  isBot: boolean
  isBoss: boolean
  isDrone: boolean
  airframe: AirframeId
  livery: LiveryId
  flight: JetFlightState
  stats: ComputedJetStats
  hp: number
  maxHp: number
  alive: boolean
  respawnTimer: number
  score: number
  kills: number
  deaths: number
  killstreak: number
  missilesEvaded: number
  gunKills: number
  topMach: number
  selectedWeapon: WeaponId
  ammo: Record<Exclude<WeaponId, 'vulcan'>, number>
  cannonHeat: number // 0..1
  cannonOverheated: boolean
  cannonCooldown: number
  missileCooldown: number
  flareCooldown: number
  flareCharges: number
  lockTargetId: string | null
  lockTargetIsGround: boolean
  lockProgress: number // 0..1
  highGVapor: number
  /** Seconds left of spawn protection: nothing locks, targets or damages this jet. */
  spawnShield?: number
  /** Campaign roles: bombers fly straight at a target, aces are named duel pilots. */
  role?: 'fighter' | 'bomber' | 'ace'
  /** Campaign wave or squad this jet belongs to (mission scripts count these). */
  group?: string
  maxFlares: number
  /** Bombers: where they drop, and whether they already have. */
  bomberTarget?: Vec3
  bombed?: boolean
  tailGunCooldown?: number
  /** Enemy guns fire at the player in bursts: seconds left of this burst, then of the pause. */
  gunBurst?: number
  gunPause?: number
  ai?: BotMemory
  botKpi?: BotKpiStats
  // Remote peer interpolation state
  remotePos?: Vec3
  remoteVel?: Vec3
  remoteQuat?: Quat
}

export interface SkyRing {
  id: number
  pos: Vec3
  radius: number
  passed: boolean
  isAfterburnerGate?: boolean
  isCanyonGate?: boolean
}

export interface GroundTarget {
  id: string
  kind: 'sam' | 'bunker' | 'oilrig' | 'radar' | 'carrier' | 'turret' | 'engine' | 'core'
  team: 'blue' | 'red'
  label: string
  pos: Vec3
  radius: number
  hp: number
  maxHp: number
  alive: boolean
  samCooldown: number
  /** Parts of the Stormcrow fortress: they ride on it (offset `mount`) and lock like aircraft. */
  airborne?: boolean
  mount?: Vec3
  /** Armoured until its phase: takes no damage. */
  shielded?: boolean
  /** Hardened (radars, rigs): cannon rounds do a third of their damage; strike missiles do it. */
  armoured?: boolean
}

/** The Stormcrow flying fortress (mission 12): flies a slow orbit carrying its parts. */
export interface FortressEntity {
  pos: Vec3
  heading: number
  speed: number
  orbitCenter: Vec3
  orbitRadius: number
  angle: number
  phase: 1 | 2 | 3
  missileCooldown: number
}

/** A flak shell from a fortress turret: bursts where the player was going to be. */
export interface FlakShell {
  pos: Vec3
  timer: number
}

/** What the HUD arrow points at and the bot pilot flies to. */
export interface ObjectiveTarget {
  pos: Vec3
  vel?: Vec3
  kind: 'fly' | 'air' | 'ground' | 'protect'
  id?: string
  label: string
}

export interface Checkpoint {
  pos: Vec3
  heading: number
  label: string
}

export interface AwacsEntity {
  active: boolean
  /** What the HUD calls it: the escorted cargo plane. */
  label: string
  pos: Vec3
  vel: Vec3
  quat: Quat
  hp: number
  maxHp: number
  waypointIdx: number
  waypoints: Vec3[]
}

export interface RadioMessage {
  id: number
  speaker: string
  text: string
  team: 'blue' | 'red' | 'sys'
  at: number
  /** Typed by a person in the room, not called out by a bot or the mission. */
  human?: boolean
}

export type SimSoundEvent =
  | { kind: 'cannon'; own: boolean }
  | { kind: 'missile_launch'; own: boolean; weapon: WeaponId }
  | { kind: 'flare'; own: boolean }
  | { kind: 'sonic_boom' }
  | { kind: 'explosion'; dist: number; big: boolean }
  | { kind: 'hit_confirm'; kill: boolean }
  | { kind: 'ring_pass' }
  | { kind: 'evade_bonus' }
  | { kind: 'unlock_chime' }

export interface HumanFlightTelemetry {
  speedSum: number
  turnGSum: number
  samples: number
  gunShots: number
  missileShots: number
  flareTimingsMs: number[]
}

export interface CompactJetSnap {
  id: string
  h: string
  t: 'b' | 'r'
  bot: 0 | 1
  af: AirframeId
  p: [number, number, number]
  v: [number, number, number]
  q: [number, number, number, number]
  hp: number
  ab: 0 | 1
  al: 0 | 1
  k: number
  sc: number
}

/** Open Sky and Squadron: time to climb out after launch, and after each respawn, before anyone can engage. */
export const SPAWN_SHIELD_SEC = 8
export const RESPAWN_SHIELD_SEC = 5
/** Campaign: seconds from being shot down to flying again from the last checkpoint. */
export const CAMPAIGN_RESPAWN_SEC = 2.5

export interface MatchSummary {
  victory: boolean
  reason: string
  mode: GameModeId
  missionNum: number
  kills: number
  deaths: number
  missilesEvaded: number
  topMach: number
  score: number
  creditsEarned: number
  xpEarned: number
  durationSec: number
  newlyUnlocked: string[]
  dailyBonusEarned: boolean
  /** Campaign only. */
  difficulty?: DifficultyId
  stars?: StarResult
  starCount?: number
  parSec?: number
  accuracy?: number
  hullLost?: number
}

export class SkyRaptorSim {
  readonly physics: FlightPhysicsWorld
  readonly rng: () => number

  mode: GameModeId = 'campaign'
  missionNum = 1
  mapId: AirspaceMapId = 'pacific'
  missionDef: CampaignMissionDef = getMissionDef(1)
  isDemoBackdrop = true
  ended = false
  summary: MatchSummary | null = null
  time = 0
  matchDurationLimit = 240 // 4 min Open Sky / Squadron rounds

  // Progressive Tutorial (Mission 1) state
  tutorialStep: TutorialStepId = 'rings'
  tutorialStepTimer = 0
  tutorialTrainingMissileFired = false
  samWarningTimer = 0
  lightningTimer = 4
  lightningFlash = 0 // 0..1 visual flash in Storm Archipelago
  radarFlicker = false

  // Entities
  jets: JetEntity[] = []
  playerId = 'local-player'
  cannons: CannonRound[] = []
  missiles: ActiveMissile[] = []
  flares: ActiveFlare[] = []
  explosions: ExplosionFx[] = []
  rings: SkyRing[] = []
  groundTargets: GroundTarget[] = []
  awacs: AwacsEntity = {
    active: false,
    label: 'Cargo',
    pos: [0, 340, 1400],
    vel: [0, 0, -68],
    quat: [0, 0, 0, 1],
    hp: 400,
    maxHp: 400,
    waypointIdx: 0,
    waypoints: [],
  }

  // Campaign: difficulty, the running mission script, checkpoints and lives
  difficulty: DifficultySpec = ARENA_AI
  script: MissionScript | null = null
  readonly missionCount = CAMPAIGN_MISSION_COUNT
  objectiveTarget: ObjectiveTarget | null = null
  objectiveTitle = ''
  objectiveProgress = ''
  checkpoint: Checkpoint | null = null
  checkpointsReached = 0
  livesLeft: number | null = null
  /** Mission 10 flies at night. */
  night = false
  /** Per-mission SAM ceiling (overrides the map's). */
  samCeilingY: number | null = null
  /** Silences every SAM site (the canyon net goes down with its bunker). */
  samsSilenced = false
  fortress: FortressEntity | null = null
  flakShells: FlakShell[] = []
  /** For stars: rounds and missiles fired, hits landed, hull lost (in max-hull units). */
  playerShots = 0
  playerHits = 0
  playerHullLost = 0
  /** Highest lock any enemy holds on the player (0..1): the HUD's lock warning. */
  enemyLockOnPlayer = 0
  /** Enemy pilots attacking the player, with when their attack window ends. */
  private attackers = new Map<string, number>()
  private attackCooldownUntil = new Map<string, number>()
  private lastEnemyMissileAtPlayer = -99
  private outOfLivesTimer = 0
  /** Campaign grace period: until this time one attacker at most and softer hits (Easy and Normal). */
  graceUntil = 0
  /** Whether the player is flying assisted (it widens the gun's aim assist). */
  playerAssisted = true

  // Team scores (Squadron 6v6)
  blueKills = 0
  redKills = 0
  squadronKillTarget = 30

  // Transient UI/Audio feedback queues
  radioLog: RadioMessage[] = []
  soundQueue: SimSoundEvent[] = []
  bannerMessage = ''
  bannerTimer = 0
  hitMarkerTimer = 0
  damageFlash = 0
  cameraShake = 0

  // Telemetry
  humanStats: HumanFlightTelemetry = {
    speedSum: 0,
    turnGSum: 0,
    samples: 0,
    gunShots: 0,
    missileShots: 0,
    flareTimingsMs: [],
  }

  private nextId = 1
  private radioCounter = 1
  private profile: PilotProfile
  private playerHandle = 'pilot_1'
  private unlockAllWeaponsInMatch = false

  constructor(physics: FlightPhysicsWorld, seed = 20260822) {
    this.physics = physics
    this.rng = createRng(seed)
    this.profile = createDefaultProfile()
  }

  setProfile(profile: PilotProfile, handle: string): void {
    this.profile = profile
    this.playerHandle = handle
  }

  /** A fresh id for a missile, shell or effect a mission script creates. */
  newId(): number {
    return this.nextId++
  }

  getPlayer(): JetEntity | null {
    return this.jets.find((j) => j.id === this.playerId) ?? null
  }

  /** Returns strictly which weapons are currently visible & usable on HUD (incremental campaign!). */
  getAvailableWeaponsForPlayer(): WeaponId[] {
    if (this.mode === 'campaign' && !this.isDemoBackdrop) {
      if (this.missionNum === 2) {
        return this.tutorialStep === 'vulcan' || this.tutorialStep === 'complete' ? ['vulcan'] : []
      }
      return [...this.missionDef.weapons]
    }
    const list: WeaponId[] = ['vulcan']
    if (this.unlockAllWeaponsInMatch || isWeaponUnlockedForProfile(this.profile, 'sidewinder')) {
      list.push('sidewinder')
    }
    if (this.unlockAllWeaponsInMatch || isWeaponUnlockedForProfile(this.profile, 'amraam')) {
      list.push('amraam')
    }
    if (
      this.unlockAllWeaponsInMatch ||
      isWeaponUnlockedForProfile(this.profile, 'agm88') ||
      this.mode === 'squadron'
    ) {
      list.push('agm88')
    }
    return list
  }

  isFlaresVisibleForPlayer(): boolean {
    if (this.mode === 'campaign' && !this.isDemoBackdrop) {
      if (this.missionNum <= 2) return false
      if (this.missionNum === 3) return this.tutorialStep === 'flares' || this.tutorialStep === 'complete'
    }
    return true
  }

  isAfterburnerVisibleForPlayer(): boolean {
    if (this.mode === 'campaign' && this.missionNum === 1 && !this.isDemoBackdrop) {
      return false
    }
    return true
  }

  /** Starts the animated 3D dogfight title backdrop over Pacific Carrier Atoll. */
  startTitleBackdrop(): void {
    this.isDemoBackdrop = true
    this.ended = false
    this.summary = null
    this.mode = 'opensky'
    this.mapId = 'pacific'
    this.physics.loadMap('pacific')
    this.clearEntities()
    this.spawnArenaBots('pacific', 8, false)
  }

  /** Launches any campaign mission or multiplayer sortie cleanly. */
  startSortie(opts: {
    mode: GameModeId
    missionNum?: number
    mapId?: AirspaceMapId
    playerHandle?: string
    playerId?: string
    playerTeam?: 'blue' | 'red'
    botCount?: number
    unlockAllWeapons?: boolean
  }): void {
    this.isDemoBackdrop = false
    this.ended = false
    this.summary = null
    this.time = 0
    this.blueKills = 0
    this.redKills = 0
    this.samWarningTimer = 0
    this.bannerMessage = ''
    this.bannerTimer = 0
    this.hitMarkerTimer = 0
    this.damageFlash = 0
    this.cameraShake = 0
    this.humanStats = {
      speedSum: 0,
      turnGSum: 0,
      samples: 0,
      gunShots: 0,
      missileShots: 0,
      flareTimingsMs: [],
    }

    this.mode = opts.mode
    this.missionNum = clamp(opts.missionNum ?? 1, 1, CAMPAIGN_MISSION_COUNT)
    this.missionDef = getMissionDef(this.missionNum)
    this.difficulty = this.mode === 'campaign' ? getDifficulty(this.profile.difficulty) : ARENA_AI
    this.script = null
    this.objectiveTarget = null
    this.objectiveTitle = ''
    this.objectiveProgress = ''
    this.checkpoint = null
    this.checkpointsReached = 0
    this.livesLeft = this.mode === 'campaign' ? this.difficulty.lives : null
    this.night = this.mode === 'campaign' && Boolean(this.missionDef.night)
    this.samCeilingY = null
    this.samsSilenced = false
    this.fortress = null
    this.flakShells = []
    this.playerShots = 0
    this.playerHits = 0
    this.playerHullLost = 0
    this.enemyLockOnPlayer = 0
    this.attackers.clear()
    this.attackCooldownUntil.clear()
    this.lastEnemyMissileAtPlayer = -99
    this.outOfLivesTimer = 0
    this.graceUntil = this.mode === 'campaign' ? this.difficulty.graceSec : 0
    this.mapId =
      this.mode === 'campaign' || this.mode === 'coop'
        ? this.missionDef.mapId
        : (opts.mapId ?? 'pacific')
    this.unlockAllWeaponsInMatch = Boolean(opts.unlockAllWeapons || this.mode !== 'campaign')

    if (opts.playerHandle) this.playerHandle = opts.playerHandle
    if (opts.playerId) this.playerId = opts.playerId

    this.physics.loadMap(this.mapId)
    this.clearEntities()

    // Populate map landmarks (SAMs, Canyon Bunker, Oil Rigs, Rival Carrier)
    this.setupGroundTargets()

    // Spawn player jet (on carrier catapult deck if map has carrier launch!)
    const playerTeam = opts.playerTeam ?? 'blue'
    const player = this.createPlayerJet(playerTeam)
    this.jets.push(player)

    if (this.mode === 'campaign' || this.mode === 'coop') {
      this.script = createMissionScript(this, this.missionDef)
      const brief = this.missionDef.briefing[0]
      if (brief) this.pushRadio(brief.speaker, brief.text, brief.speaker === 'Eclipse' ? 'red' : 'blue')
      this.script.setup(player)
      if (!this.checkpoint) this.setCheckpoint(player.flight.pos, player.flight.heading, 'Start')
      this.checkpointsReached = 0
    } else if (this.mode === 'opensky') {
      player.spawnShield = SPAWN_SHIELD_SEC
      this.spawnArenaBots(this.mapId, opts.botCount ?? 11, true)
      this.pushRadio('AWACS', 'Open Sky Arena live. 12 fighters airborne — weapons free.', 'sys')
    } else if (this.mode === 'squadron') {
      player.spawnShield = SPAWN_SHIELD_SEC
      this.spawnSquadronBots(this.mapId, opts.botCount ?? 11, playerTeam)
      this.pushRadio('AWACS', 'Squadron 6v6 engaged. First to 30 kills or sink rival carrier.', 'sys')
    }
  }

  private clearEntities(): void {
    this.jets = []
    this.cannons = []
    this.missiles = []
    this.flares = []
    this.explosions = []
    this.rings = []
    this.groundTargets = []
    this.radioLog = []
    this.soundQueue = []
    this.awacs.active = false
    this.fortress = null
    this.flakShells = []
    this.tutorialStep = 'rings'
    this.tutorialStepTimer = 0
    this.tutorialTrainingMissileFired = false
  }

  private setupGroundTargets(): void {
    const map = AIRSPACE_MAPS[this.mapId]
    for (const lm of map.landmarks) {
      this.groundTargets.push({
        id: lm.id,
        kind: lm.kind,
        team: lm.team,
        label: lm.label,
        pos: [...lm.pos],
        radius: lm.radius,
        hp: lm.maxHp,
        maxHp: lm.maxHp,
        alive: true,
        samCooldown: 4.5,
      })
    }
    if (this.mode === 'squadron') {
      for (const c of map.carriers) {
        this.groundTargets.push({
          id: c.id,
          kind: 'carrier',
          team: c.team,
          label: c.team === 'blue' ? 'Blue Eagles carrier' : 'Red Vipers carrier',
          pos: [c.pos[0], c.deckY, c.pos[2]],
          radius: 78,
          hp: 650,
          maxHp: 650,
          alive: true,
          samCooldown: 6,
        })
      }
    }
  }

  private createPlayerJet(team: 'blue' | 'red'): JetEntity {
    const map = AIRSPACE_MAPS[this.mapId]
    const stats = computeJetStats(this.profile)
    const carrier = map.carriers.find((c) => c.team === team)

    let spawnPos: Vec3 = [0, 310, 1250]
    let spawnQuat: Quat = [0, 0, 0, 1] // facing -Z
    let speed = stats.cruiseSpeed
    let catapult = 0

    // Missions without a carrier launch are placed by their script (placePlayer).
    if (carrier && (this.mode === 'opensky' || this.mode === 'squadron' || this.missionDef.hasCarrierLaunch)) {
      // Smooth Steam-Catapult launch off the carrier flight deck!
      const sign = Math.cos(carrier.headingRad) >= 0 ? -1 : 1
      spawnPos = [carrier.pos[0] - 8 * sign, carrier.deckY + 4.5, carrier.pos[2] - 65 * sign]
      spawnQuat = qLookRotation([0, 0.04, sign])
      speed = 58
      catapult = 1.35
    }

    // Campaign difficulty: armour (hull), flares carried and their reload.
    let flares = 6
    if (this.mode === 'campaign') {
      stats.maxHp = Math.round(stats.maxHp * this.difficulty.playerHpMult)
      stats.flareCooldown = this.difficulty.flareReloadSec
      flares = this.difficulty.playerFlares
    }

    const flight = createInitialFlightState(spawnPos, spawnQuat, speed)
    flight.catapultTimer = catapult

    return {
      id: this.playerId,
      handle: this.playerHandle,
      team,
      isPlayer: true,
      isBot: false,
      isBoss: false,
      isDrone: false,
      airframe: this.profile.selectedAirframe,
      livery: this.profile.selectedLivery,
      flight,
      stats,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      alive: true,
      respawnTimer: 0,
      score: 0,
      kills: 0,
      deaths: 0,
      killstreak: 0,
      missilesEvaded: 0,
      gunKills: 0,
      topMach: speed / MACH_1_SPEED,
      selectedWeapon: 'vulcan',
      ammo: {
        sidewinder: stats.sidewinderMax,
        amraam: stats.amraamMax,
        agm88: stats.agm88Max,
      },
      cannonHeat: 0,
      cannonOverheated: false,
      cannonCooldown: 0,
      missileCooldown: 0,
      flareCooldown: 0,
      flareCharges: flares,
      maxFlares: flares,
      lockTargetId: null,
      lockTargetIsGround: false,
      lockProgress: 0,
      highGVapor: 0,
    }
  }

  /** Puts the player in the air at `pos`, flying level along `heading` at cruise speed. */
  placePlayer(pos: Vec3, heading: number): void {
    const p = this.getPlayer()
    if (!p) return
    const dir: Vec3 = [-Math.sin(heading), 0, -Math.cos(heading)]
    p.flight = createInitialFlightState(pos, qLookRotation(dir), p.stats.cruiseSpeed)
  }

  /** The next respawn point. Reaching a new one after the start counts toward the HUD's checkpoint tally. */
  setCheckpoint(pos: Vec3, heading: number, label: string): void {
    const first = this.checkpoint === null
    this.checkpoint = { pos: [...pos], heading, label }
    if (!first) {
      this.checkpointsReached++
      // A checkpoint is also a breather: some hull back and full flares.
      const p = this.getPlayer()
      if (p?.alive && this.mode === 'campaign') {
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * this.difficulty.checkpointRepair)
        p.flareCharges = p.maxFlares
      }
      if (!this.isDemoBackdrop) this.showBanner(`Checkpoint · ${label}`, 1.8)
    }
  }

  /** Heading (radians, the flight model's convention) that faces from `from` toward `to`. */
  headingToward(from: Vec3, to: Vec3): number {
    return Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]))
  }

  private spawnArenaBots(mapId: AirspaceMapId, count: number, isFfa: boolean): void {
    const archetypes: PilotArchetype[] = ['boom_zoom', 'turn_fighter', 'bvr_sniper', 'canyon_hugger', 'turn_fighter', 'boom_zoom']
    const frames: AirframeId[] = ['f22', 'fa18', 'su57', 'f14']
    const liveries: LiveryId[] = ['stealth_gray', 'navy_blue', 'desert_sand', 'arctic_camo', 'eclipse_ace']

    // In a real round the fight starts over the far side of the map, at least ~1 km from the
    // player's catapult launch, so nobody is on their tail before they have climbed out.
    const live = isFfa && !this.isDemoBackdrop
    const cz = live ? -650 : 0
    for (let i = 0; i < count; i++) {
      const roster = ONLINE_PILOT_ROSTER[i % ONLINE_PILOT_ROSTER.length]!
      const angle = (i / Math.max(1, count)) * Math.PI * 2
      const rad = live ? 520 + (i % 3) * 200 : 750 + (i % 3) * 320
      const x = Math.cos(angle) * rad
      const z = cz + Math.sin(angle) * rad
      const y = sampleFloorHeight(mapId, x, z) + 250 + (i % 4) * 55
      this.spawnBotJet({
        handle: roster.callsign,
        team: isFfa ? (i % 2 === 0 ? 'red' : 'blue') : i < count / 2 ? 'blue' : 'red',
        archetype: archetypes[i % archetypes.length]!,
        airframe: frames[i % frames.length]!,
        livery: liveries[i % liveries.length]!,
        pos: [x, y, z],
        skill: 0.68 + (i % 5) * 0.07,
      })
    }
  }

  private spawnSquadronBots(mapId: AirspaceMapId, count: number, playerTeam: 'blue' | 'red'): void {
    const archetypes: PilotArchetype[] = ['wingman', 'boom_zoom', 'turn_fighter', 'bvr_sniper', 'canyon_hugger', 'turn_fighter']
    const frames: AirframeId[] = ['f22', 'fa18', 'su57', 'f14']
    const blueCount = playerTeam === 'blue' ? Math.floor(count / 2) : Math.ceil(count / 2)
    for (let i = 0; i < count; i++) {
      const team: 'blue' | 'red' = i < blueCount ? 'blue' : 'red'
      const roster = ONLINE_PILOT_ROSTER[(i + 2) % ONLINE_PILOT_ROSTER.length]!
      const lane = (i % 6) - 2.5
      const x = lane * 260
      const z = team === 'blue' ? 980 + (i % 2) * 140 : -980 - (i % 2) * 140
      const y = sampleFloorHeight(mapId, x, z) + 270 + (i % 3) * 45
      this.spawnBotJet({
        handle: roster.callsign,
        team,
        archetype: team === playerTeam && i === 0 ? 'wingman' : archetypes[i % archetypes.length]!,
        airframe: frames[i % frames.length]!,
        livery: team === 'blue' ? 'navy_blue' : 'eclipse_ace',
        pos: [x, y, z],
        skill: 0.72 + (i % 4) * 0.06,
      })
    }
  }

  spawnBotJet(opts: {
    id?: string
    handle: string
    team: 'blue' | 'red'
    archetype: PilotArchetype
    airframe: AirframeId
    livery: LiveryId
    pos: Vec3
    skill: number
    isBoss?: boolean
    isDrone?: boolean
    isInstructor?: boolean
    hpOverride?: number
    role?: JetEntity['role']
    group?: string
    /** Point the new jet faces (default: the middle of the map). */
    facing?: Vec3
    /** Bombers: fixed cruise speed and their drop point. */
    cruiseOverride?: number
    bomberTarget?: Vec3
  }): JetEntity {
    const id = opts.id ?? `bot-${this.nextId++}`
    const frame = AIRFRAMES[opts.airframe]
    // Campaign enemies turn and cruise by the difficulty (Easy ones are out-turned by the player).
    const campaignFoe = this.mode === 'campaign' && !this.isDemoBackdrop && opts.team === 'red' && !opts.isDrone
    const agility = campaignFoe ? this.difficulty.enemyAgility : 1
    const speedMult = campaignFoe ? this.difficulty.enemySpeedMult : 1
    const cruise = opts.cruiseOverride ?? (opts.isDrone ? 132 : frame.baseCruiseSpeed * (0.9 + opts.skill * 0.12) * speedMult)
    const stats: ComputedJetStats = {
      cruiseSpeed: cruise,
      maxAfterburnerSpeed: opts.cruiseOverride
        ? opts.cruiseOverride * 1.2
        : opts.isDrone
          ? 148
          : frame.maxAfterburnerSpeed * (0.9 + opts.skill * 0.1) * speedMult,
      afterburnerDrainRate: 0.22,
      afterburnerRegenRate: 0.18,
      turnRate: frame.turnRate * (0.85 + opts.skill * 0.18) * agility,
      rollRate: frame.rollRate,
      maxHp: Math.round((opts.hpOverride ?? (opts.isDrone ? 42 : frame.maxHp * 0.85)) * (campaignFoe ? this.difficulty.enemyHpMult : 1)),
      lockTimeScale: 1.15 / Math.max(0.6, opts.skill),
      radarRange: 2500,
      cannonHeatRate: 0.22,
      sidewinderMax: 8,
      amraamMax: 4,
      agm88Max: 2,
      flareCooldown: opts.isBoss ? 4.2 : 6.5,
    }
    const facing = opts.facing ?? [0, opts.pos[1], 0]
    const lookDir = v3Norm([facing[0] - opts.pos[0], 0, facing[2] - opts.pos[2]])
    const flight = createInitialFlightState(opts.pos, qLookRotation(lookDir), stats.cruiseSpeed)
    const jet: JetEntity = {
      id,
      handle: opts.handle,
      team: opts.team,
      role: opts.role ?? 'fighter',
      group: opts.group,
      bomberTarget: opts.bomberTarget,
      isPlayer: false,
      isBot: true,
      isBoss: Boolean(opts.isBoss),
      isDrone: Boolean(opts.isDrone),
      airframe: opts.airframe,
      livery: opts.livery,
      flight,
      stats,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      alive: true,
      respawnTimer: 0,
      score: 0,
      kills: 0,
      deaths: 0,
      killstreak: 0,
      missilesEvaded: 0,
      gunKills: 0,
      topMach: stats.cruiseSpeed / MACH_1_SPEED,
      selectedWeapon: 'sidewinder',
      ammo: { sidewinder: 8, amraam: 4, agm88: 2 },
      cannonHeat: 0,
      cannonOverheated: false,
      cannonCooldown: 0,
      missileCooldown: 1.2 + this.rng() * 1.5,
      flareCooldown: 0,
      flareCharges: opts.isBoss ? 8 : 4,
      maxFlares: opts.isBoss ? 8 : 4,
      lockTargetId: null,
      lockTargetIsGround: false,
      lockProgress: 0,
      highGVapor: 0,
      ai: {
        archetype: opts.archetype,
        skill: opts.skill,
        targetId: null,
        rethinkTimer: this.rng() * 0.3,
        reactionDelay: 0.18 + this.rng() * 0.14,
        maneuverPhase: 'engage',
        phaseTimer: 0,
        aimNoiseX: 0,
        aimNoiseY: 0,
        breakSide: this.rng() < 0.5 ? 1 : -1,
        isDrone: opts.isDrone,
        isInstructor: opts.isInstructor,
        patrolCenter: [...opts.pos],
      },
      botKpi: {
        archetype: opts.archetype,
        handle: opts.handle,
        kills: 0,
        deaths: 0,
        missileShots: 0,
        missileHits: 0,
        gunKills: 0,
        flaresUsed: 0,
        flaresSuccess: 0,
        terrainCrashes: 0,
      },
    }
    this.jets.push(jet)
    return jet
  }

  /** Selects weapon slot for player (respecting progressive unlocks!). */
  selectPlayerWeapon(weapon: WeaponId): boolean {
    const p = this.getPlayer()
    if (!p || !p.alive) return false
    const allowed = this.getAvailableWeaponsForPlayer()
    if (!allowed.includes(weapon)) return false
    if (p.selectedWeapon !== weapon) {
      p.selectedWeapon = weapon
      p.lockProgress = 0
    }
    return true
  }

  /** Cycles target lock to nearest enemy fighter (or ground objective when AGM-88 is selected). */
  cyclePlayerTarget(): void {
    const p = this.getPlayer()
    if (!p || !p.alive) return
    const candidates = this.getLockableTargetsFor(p)
    if (candidates.length === 0) {
      p.lockTargetId = null
      p.lockProgress = 0
      return
    }
    candidates.sort((a, b) => a.dist - b.dist)
    const curIdx = candidates.findIndex((c) => c.id === p.lockTargetId)
    const next = candidates[(curIdx + 1) % candidates.length]!
    p.lockTargetId = next.id
    p.lockTargetIsGround = next.isGround
    p.lockProgress = 0
  }

  private getLockableTargetsFor(jet: JetEntity): Array<{
    id: string
    isGround: boolean
    pos: Vec3
    vel: Vec3
    fwd: Vec3
    dist: number
  }> {
    const out: Array<{ id: string; isGround: boolean; pos: Vec3; vel: Vec3; fwd: Vec3; dist: number }> = []
    const isFfa = this.mode === 'opensky'
    const wantsGround = jet.selectedWeapon === 'agm88'

    if (!wantsGround) {
      for (const other of this.jets) {
        if (!other.alive || other.id === jet.id) continue
        if (!isFfa && other.team === jet.team) continue
        if (other.spawnShield && other.spawnShield > 0) continue
        out.push({
          id: other.id,
          isGround: false,
          pos: other.flight.pos,
          vel: other.flight.vel,
          fwd: qForward(other.flight.quat),
          dist: v3Dist(jet.flight.pos, other.flight.pos),
        })
      }
    }
    for (const gt of this.groundTargets) {
      if (!gt.alive || gt.team === jet.team || gt.shielded) continue
      if (wantsGround || out.length === 0 || gt.airborne) {
        out.push({
          id: gt.id,
          isGround: true,
          pos: [gt.pos[0], gt.pos[1] + gt.radius * 0.4, gt.pos[2]],
          vel: [0, 0, 0],
          fwd: [0, 0, -1],
          dist: v3Dist(jet.flight.pos, gt.pos),
        })
      }
    }
    return out
  }

  /**
   * Advances entire 3D flight simulation by `dt` seconds (nominal 1/60s).
   */
  step(
    dt: number,
    playerActions?: {
      control: FlightControlInput
      fireCannon: boolean
      fireMissile: boolean
      deployFlares: boolean
    },
  ): void {
    if (this.ended) return
    const clampedDt = Math.min(0.05, Math.max(0.001, dt))
    this.time += clampedDt

    // Decay transient HUD timers
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - clampedDt)
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - clampedDt)
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - clampedDt * 2.2)
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - clampedDt * 3.4)

    // Storm Archipelago lightning & radar flicker
    const mapDef = AIRSPACE_MAPS[this.mapId]
    if (mapDef.hasLightning) {
      this.lightningTimer -= clampedDt
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 3.5 + this.rng() * 5.5
        this.lightningFlash = 1.0
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - clampedDt * 3.6)
      this.radarFlicker = this.lightningFlash > 0.25 || Math.sin(this.time * 2.4) > 0.72
    } else {
      this.lightningFlash = 0
      this.radarFlicker = false
    }

    // Build enemy view cache for fast AI queries
    const player = this.getPlayer()
    if (player && playerActions) this.playerAssisted = Boolean(playerActions.control.assisted)
    const jetViews: AiTargetView[] = this.jets.map((j) => ({
      id: j.id,
      team: j.team,
      pos: j.flight.pos,
      vel: j.flight.vel,
      fwd: qForward(j.flight.quat),
      hp: j.hp,
      isPlayer: j.isPlayer,
      alive: j.alive,
      chasingPlayer: Boolean(player && j.lockTargetId === player.id),
    }))
    // The escorted cargo plane is something enemy fighters can go after, too.
    if (this.awacs.active && this.awacs.hp > 0) {
      jetViews.push({
        id: 'awacs',
        team: 'blue',
        pos: this.awacs.pos,
        vel: this.awacs.vel,
        fwd: qForward(this.awacs.quat),
        hp: this.awacs.hp,
        isPlayer: false,
        alive: true,
        isProtectee: true,
      })
    }
    // So is a carrier the player defends (campaign missions 7 and 9).
    for (const gt of this.groundTargets) {
      if (gt.kind !== 'carrier' || gt.team !== 'blue' || !gt.alive || this.mode !== 'campaign') continue
      jetViews.push({
        id: gt.id,
        team: 'blue',
        pos: [gt.pos[0], gt.pos[1] + 12, gt.pos[2]],
        vel: [0, 0, 0],
        fwd: [0, 0, -1],
        hp: gt.hp,
        isPlayer: false,
        alive: true,
        isProtectee: true,
      })
    }
    this.pruneAttackers(player)
    this.enemyLockOnPlayer = 0

    // Spawn shields wear off; a shielded jet is invisible to every other pilot's targeting.
    const shielded = new Set<string>()
    for (const j of this.jets) {
      if (j.spawnShield && j.spawnShield > 0) {
        j.spawnShield = Math.max(0, j.spawnShield - clampedDt)
        if (j.spawnShield > 0 && j.alive) shielded.add(j.id)
      }
    }

    // Step all jets
    const isFfa = this.mode === 'opensky'
    for (const jet of this.jets) {
      if (!jet.alive) {
        if (this.shouldRespawn(jet)) {
          jet.respawnTimer -= clampedDt
          if (jet.respawnTimer <= 0) {
            this.respawnJet(jet)
          }
        }
        continue
      }

      // Cool down weapons & flares
      jet.cannonCooldown = Math.max(0, jet.cannonCooldown - clampedDt)
      jet.missileCooldown = Math.max(0, jet.missileCooldown - clampedDt)
      jet.flareCooldown = Math.max(0, jet.flareCooldown - clampedDt)
      if (jet.flareCooldown <= 0 && jet.flareCharges < jet.maxFlares) {
        jet.flareCharges++
        jet.flareCooldown = jet.stats.flareCooldown
      }
      // Cannon cooling
      jet.cannonHeat = Math.max(0, jet.cannonHeat - (jet.cannonOverheated ? 0.34 : 0.24) * clampedDt)
      if (jet.cannonOverheated && jet.cannonHeat <= 0.15) {
        jet.cannonOverheated = false
      }

      // Remote peer interpolation (when non-host or remote human pilot in multiplayer)
      if (!jet.isPlayer && !jet.isBot && jet.remotePos && jet.remoteQuat) {
        jet.flight.pos = v3Lerp(jet.flight.pos, jet.remotePos, Math.min(1, clampedDt * 14))
        jet.flight.quat = qSlerp(jet.flight.quat, jet.remoteQuat, Math.min(1, clampedDt * 14))
        if (jet.remoteVel) jet.flight.vel = [...jet.remoteVel]
        continue
      }

      let control: FlightControlInput
      let wantsCannon = false
      let wantsMissile: Exclude<WeaponId, 'vulcan'> | null = null
      let wantsFlares = false

      if (jet.isPlayer && playerActions) {
        control = playerActions.control
        const avail = this.getAvailableWeaponsForPlayer()
        // Enforce tutorial/unlock gates cleanly
        if (!this.isAfterburnerVisibleForPlayer()) {
          control = { ...control, afterburner: false }
        }
        wantsCannon = playerActions.fireCannon && avail.includes('vulcan')
        if (playerActions.fireMissile) {
          // Right-click / F fires the selected missile, or the first air-to-air missile with rounds left.
          const missileChoice = this.missileFor(jet, avail)
          wantsMissile = missileChoice
        }
        wantsFlares = playerActions.deployFlares && this.isFlaresVisibleForPlayer()
        // In the arena, shooting from behind the shield ends it; a campaign shield is a grace period.
        if (jet.spawnShield && this.mode !== 'campaign' && (wantsCannon || wantsMissile)) jet.spawnShield = 0
      } else if (jet.role === 'bomber') {
        const b = this.stepBomber(jet, player, clampedDt)
        control = b.control
      } else if (jet.ai) {
        // Only a few enemies may attack the player at once (the difficulty's maxAttackers);
        // the rest fight wingmen, go for the cargo or hold off at a distance.
        const playerShielded = Boolean(player && shielded.has(player.id))
        const mayAttackPlayer = Boolean(player?.alive) && !playerShielded && this.mayAttackPlayer(jet, player!)
        const enemies = jetViews.filter(
          (v) =>
            v.alive &&
            v.id !== jet.id &&
            (isFfa || v.team !== jet.team) &&
            !shielded.has(v.id) &&
            (!v.isPlayer || mayAttackPlayer),
        )
        const allies = jetViews.filter((v) => v.alive && v.id !== jet.id && !isFfa && v.team === jet.team)
        const playerView = player ? jetViews.find((v) => v.id === player.id) : undefined
        const holdOff =
          !mayAttackPlayer && playerView?.alive && (isFfa || playerView.team !== jet.team) ? playerView : null
        // In incremental training missions M1–M3, all AI jets hold live weapons fire so the player masters each skill cleanly!
        const aiCanFire = this.isDemoBackdrop || this.mode !== 'campaign' || this.missionNum >= 4

        const decision = stepAiPilot({
          selfId: jet.id,
          selfTeam: jet.team,
          flight: jet.flight,
          mem: jet.ai,
          mapId: this.mapId,
          enemies,
          allies,
          incomingMissiles: this.missiles,
          hasSidewinder: jet.ammo.sidewinder > 0,
          hasAmraam: jet.ammo.amraam > 0,
          canFlare: jet.flareCharges > 0 && jet.flareCooldown <= 0.1,
          canFireWeapons: aiCanFire,
          lockProgress: jet.lockProgress,
          isFfa,
          radarFlicker: this.radarFlicker,
          reactionSec: this.difficulty.enemyReactionSec,
          playerGunConeCos: Math.cos((this.difficulty.enemyGunConeDeg * Math.PI) / 180),
          holdOff,
          stalemateSec: this.isDemoBackdrop ? Infinity : this.difficulty.enemyStalemateSec,
          player: playerView && (isFfa || playerView.team !== jet.team) ? playerView : null,
          dt: clampedDt,
          rng: this.rng,
        })
        control = decision.control
        wantsCannon = decision.fireCannon
        wantsMissile = decision.fireMissile
        wantsFlares = decision.deployFlares
        const targetsPlayer = Boolean(player && decision.selectedTargetId === player.id)
        if (decision.selectedTargetId) {
          jet.lockTargetId = decision.selectedTargetId === 'awacs' ? null : decision.selectedTargetId
          jet.lockTargetIsGround = false
        }
        if (player && !this.isDemoBackdrop) {
          if (targetsPlayer) {
            if (!this.attackers.has(jet.id)) this.attackers.set(jet.id, this.time + this.difficulty.attackWindowSec)
          } else if (this.attackers.has(jet.id)) {
            this.attackers.delete(jet.id)
          }
        }
        // Guns at the player (or the cargo plane or carrier they protect) come in bursts with pauses.
        const targetsProtectee = decision.selectedTargetId === 'awacs' || decision.selectedTargetId === 'carrier-home'
        if ((targetsPlayer || targetsProtectee) && !this.isDemoBackdrop) {
          wantsCannon = this.gateEnemyBurst(jet, wantsCannon, clampedDt)
          if (targetsPlayer && wantsMissile && !this.enemyMissileAllowed(player!)) wantsMissile = null
        } else {
          jet.gunBurst = 0
        }
        if (decision.radioCallout && !this.isDemoBackdrop && this.rng() < 0.45) {
          this.pushRadio(jet.handle, decision.radioCallout, jet.team)
        }
      } else {
        continue
      }

      // Advance aerodynamic flight physics with built-in F-22 Auto-GCAS for the player!
      const res = stepJetFlight(jet.flight, control, jet.stats, this.mapId, clampedDt, {
        autoGcas: jet.isPlayer,
        tutorialSafe: jet.isPlayer && this.mode === 'campaign' && this.missionNum <= 3,
      })
      jet.highGVapor = res.highGVapor
      const mach = jet.flight.speed / MACH_1_SPEED
      if (mach > jet.topMach) jet.topMach = mach
      if (res.crossedMach1 && jet.isPlayer) {
        this.soundQueue.push({ kind: 'sonic_boom' })
        this.cameraShake = Math.max(this.cameraShake, 0.32)
        this.explosions.push({
          id: this.nextId++,
          pos: [...jet.flight.pos],
          radius: 26,
          age: 0,
          duration: 0.45,
          kind: 'sonic',
        })
      }

      // Record human flight style metrics
      if (jet.isPlayer && !this.isDemoBackdrop) {
        this.humanStats.speedSum += jet.flight.speed
        this.humanStats.turnGSum += jet.flight.gForce
        this.humanStats.samples++
      }

      // Update missile lock-on progress
      this.updateJetLock(jet, clampedDt)

      // Fire Vulcan cannon
      if (wantsCannon && !jet.cannonOverheated && jet.cannonCooldown <= 0) {
        this.fireCannon(jet)
      }

      // Fire guided missile
      if (wantsMissile && jet.missileCooldown <= 0 && jet.ammo[wantsMissile] > 0) {
        if (this.fireMissile(jet, wantsMissile) && player && !jet.isPlayer && jet.lockTargetId === player.id) {
          this.lastEnemyMissileAtPlayer = this.time
        }
      }
      if (player && !jet.isPlayer && jet.lockTargetId === player.id && jet.lockProgress > this.enemyLockOnPlayer) {
        this.enemyLockOnPlayer = jet.lockProgress
      }

      // Deploy countermeasure flares/chaff
      if (wantsFlares && jet.flareCharges > 0 && jet.flareCooldown <= 0.15) {
        this.deployFlares(jet)
      }

      // Terrain / Ocean / Carrier collision check via Rapier3D!
      this.checkJetWorldCollision(jet)
    }

    // Step cannon tracers, missiles, flares, explosions, ground targets, and AWACS
    this.stepCannons(clampedDt)
    this.stepMissiles(clampedDt)
    this.stepFlares(clampedDt)
    this.stepExplosions(clampedDt)
    this.stepGroundTargets(clampedDt)
    this.stepAwacs(clampedDt)
    this.stepFortress(clampedDt)
    this.stepFlak(clampedDt)

    // Evaluate Mission / Tutorial / Multiplayer match objectives
    if (!this.isDemoBackdrop) {
      this.evaluateObjectives(clampedDt)
    }
  }

  /** Drops attackers that died or whose attack window ran out; they wait a while before trying again. */
  private pruneAttackers(player: JetEntity | null): void {
    for (const [id, until] of this.attackers) {
      const j = this.jets.find((x) => x.id === id)
      if (j?.alive && player?.alive && this.time >= until) {
        // Window over: step back only if another enemy is waiting for a turn.
        const waiting = this.jets.some(
          (o) => o.alive && o.ai && o.id !== id && !this.attackers.has(o.id) && (this.mode === 'opensky' || o.team !== player.team),
        )
        if (!waiting) {
          this.attackers.set(id, this.time + this.difficulty.attackWindowSec)
          continue
        }
      }
      if (!j || !j.alive || !player?.alive || this.time >= until) {
        this.attackers.delete(id)
        if (j?.alive) this.attackCooldownUntil.set(id, this.time + 4 + this.rng() * 3)
        if (j && player && j.lockTargetId === player.id) {
          j.lockTargetId = null
          j.lockProgress = 0
          if (j.ai) j.ai.targetId = null
        }
      }
    }
  }

  private mayAttackPlayer(jet: JetEntity, player: JetEntity): boolean {
    if (this.isDemoBackdrop || jet.team === player.team && this.mode !== 'opensky') return true
    if (this.attackers.has(jet.id)) return true
    if ((this.attackCooldownUntil.get(jet.id) ?? 0) > this.time) return false
    const max = this.time < this.graceUntil ? 1 : this.difficulty.maxAttackers
    return this.attackers.size < max
  }

  /** Enemy guns at the player fire in bursts: on for enemyBurstSec, then off for enemyBurstPauseSec. */
  private gateEnemyBurst(jet: JetEntity, wants: boolean, dt: number): boolean {
    if ((jet.gunPause ?? 0) > 0) {
      jet.gunPause = Math.max(0, (jet.gunPause ?? 0) - dt)
      return false
    }
    if (!wants) {
      jet.gunBurst = 0
      return false
    }
    if (!jet.gunBurst) jet.gunBurst = this.difficulty.enemyBurstSec
    jet.gunBurst -= dt
    if (jet.gunBurst <= 0) {
      jet.gunBurst = 0
      jet.gunPause = this.difficulty.enemyBurstPauseSec * (0.8 + this.rng() * 0.4)
    }
    return true
  }

  /** At most a few enemy missiles at the player in flight, spaced out by the difficulty's gap. */
  private enemyMissileAllowed(player: JetEntity): boolean {
    const gap = this.difficulty.enemyMissileGapSec * (this.time < this.graceUntil ? 2 : 1)
    if (this.time - this.lastEnemyMissileAtPlayer < gap) return false
    const inFlight = this.missiles.filter((m) => m.targetId === player.id && m.team !== player.team && !m.divertedByFlare).length
    return inFlight < this.difficulty.enemyMissilesInFlight
  }

  /** Bombers fly straight for their drop point, drop once, then head home; a tail gunner covers their six. */
  private stepBomber(jet: JetEntity, player: JetEntity | null, dt: number): { control: FlightControlInput } {
    const target = jet.bomberTarget ?? [0, jet.flight.pos[1], 0]
    const goal: Vec3 = jet.bombed ? [jet.flight.pos[0] * 1.5, jet.flight.pos[1] + 80, -3000] : [target[0], jet.flight.pos[1], target[2]]
    const dir = v3Norm(v3Sub(goal, jet.flight.pos))
    if (!jet.bombed && Math.hypot(target[0] - jet.flight.pos[0], target[2] - jet.flight.pos[2]) < 650) {
      jet.bombed = true
      this.script?.onBomberRelease?.(jet)
    }
    if (jet.bombed && Math.abs(jet.flight.pos[2]) > 2900) {
      // Out of the fight: it no longer counts.
      jet.alive = false
      jet.respawnTimer = 0
    }
    // Tail gunner: short, loose bursts at a player sitting behind the bomber.
    jet.tailGunCooldown = Math.max(0, (jet.tailGunCooldown ?? 0) - dt)
    if (player?.alive && !(player.spawnShield && player.spawnShield > 0) && jet.tailGunCooldown <= 0) {
      const toP = v3Sub(player.flight.pos, jet.flight.pos)
      const d = Math.hypot(toP[0], toP[1], toP[2])
      const fwd = qForward(jet.flight.quat)
      if (d < 600 && v3Dot(fwd, v3Scale(toP, 1 / d)) < -0.35) {
        this.fireTailGun(jet, player)
        jet.tailGunCooldown = 0.16
        if (this.rng() < 0.12) jet.tailGunCooldown = this.difficulty.enemyBurstPauseSec * 1.5
      }
    }
    return {
      control: {
        aimX: 0,
        aimY: 0,
        pitch: 0,
        roll: 0,
        yaw: 0,
        afterburner: false,
        airbrake: jet.flight.speed > jet.stats.cruiseSpeed * 1.1,
        proMode: false,
        desiredWorldDir: dir,
      },
    }
  }

  private fireTailGun(jet: JetEntity, target: JetEntity): void {
    const spread = this.difficulty.enemyGunSpread * 1.6
    const aim = v3Norm(v3Sub(target.flight.pos, jet.flight.pos))
    const dir = v3Norm([
      aim[0] + (this.rng() - 0.5) * spread * 2,
      aim[1] + (this.rng() - 0.5) * spread * 2,
      aim[2] + (this.rng() - 0.5) * spread * 2,
    ])
    const start = v3Add(jet.flight.pos, v3Scale(dir, 14))
    this.cannons.push({
      id: this.nextId++,
      ownerId: jet.id,
      team: jet.team,
      pos: start,
      prevPos: [...start],
      vel: v3Add(jet.flight.vel, v3Scale(dir, 760)),
      life: 0,
      damage: 6,
    })
  }

  /** The Stormcrow flies a slow orbit; its parts ride along and its turrets and launchers fire. */
  private stepFortress(dt: number): void {
    const f = this.fortress
    if (!f) return
    f.angle += (f.speed / f.orbitRadius) * dt
    const prev: Vec3 = [...f.pos]
    f.pos = [
      f.orbitCenter[0] + Math.cos(f.angle) * f.orbitRadius,
      f.orbitCenter[1] + Math.sin(f.angle * 0.5) * 30,
      f.orbitCenter[2] + Math.sin(f.angle) * f.orbitRadius,
    ]
    const vel = v3Scale(v3Sub(f.pos, prev), 1 / Math.max(1e-3, dt))
    if (Math.hypot(vel[0], vel[2]) > 1) f.heading = Math.atan2(-vel[0], -vel[2])
    const c = Math.cos(f.heading)
    const sn = Math.sin(f.heading)
    for (const gt of this.groundTargets) {
      if (!gt.airborne || !gt.mount) continue
      const [mx, my, mz] = gt.mount
      // Rotate the mount (x right, z back) by the heading around +Y.
      gt.pos = [f.pos[0] + mx * c + mz * sn, f.pos[1] + my, f.pos[2] - mx * sn + mz * c]
    }

    const player = this.getPlayer()
    if (!player?.alive || (player.spawnShield ?? 0) > 0) return
    const dist = v3Dist(player.flight.pos, f.pos)
    // Flak: each live turret lobs a shell at where the player is heading.
    for (const gt of this.groundTargets) {
      if (gt.kind !== 'turret' || !gt.alive) continue
      gt.samCooldown -= dt
      if (gt.samCooldown > 0 || v3Dist(gt.pos, player.flight.pos) > 950) continue
      gt.samCooldown = 2.4 + this.rng() * 1.6
      const lead = v3Add(player.flight.pos, v3Scale(player.flight.vel, 0.9))
      const miss = this.difficulty.flakSpread
      this.flakShells.push({
        pos: [lead[0] + (this.rng() - 0.5) * miss * 2, lead[1] + (this.rng() - 0.5) * miss, lead[2] + (this.rng() - 0.5) * miss * 2],
        timer: 0.9,
      })
    }
    // Phase 2 on: the fortress launches missiles at the player, within the difficulty's limits.
    f.missileCooldown -= dt
    if (f.phase >= 2 && f.missileCooldown <= 0 && dist < 2600 && this.enemyMissileAllowed(player)) {
      f.missileCooldown = this.difficulty.enemyMissileGapSec + 3
      this.lastEnemyMissileAtPlayer = this.time
      this.missiles.push({
        id: this.nextId++,
        ownerId: 'stormcrow',
        team: 'red',
        weapon: 'sidewinder',
        targetId: player.id,
        targetIsGround: false,
        pos: [f.pos[0], f.pos[1] - 20, f.pos[2]],
        vel: [0, -60, 0],
        dir: v3Norm(v3Sub(player.flight.pos, f.pos)),
        speed: 260,
        life: 0,
        maxLife: 7,
        divertedByFlare: false,
        flareTargetPos: null,
        nearEvadeChecked: false,
      })
      this.soundQueue.push({ kind: 'missile_launch', own: false, weapon: 'sidewinder' })
      this.pushRadio('Ridge', 'Missile off the fortress. Flares!', 'blue')
    }
  }

  private stepFlak(dt: number): void {
    if (this.flakShells.length === 0) return
    const player = this.getPlayer()
    for (let i = this.flakShells.length - 1; i >= 0; i--) {
      const sh = this.flakShells[i]!
      sh.timer -= dt
      if (sh.timer > 0) continue
      this.flakShells.splice(i, 1)
      this.explosions.push({ id: this.nextId++, pos: [...sh.pos], radius: 16, age: 0, duration: 0.7, kind: 'hit' })
      if (!player?.alive || (player.spawnShield ?? 0) > 0) continue
      const d = v3Dist(sh.pos, player.flight.pos)
      if (d < 40) this.damageJet(player, 11 * (1 - d / 55), 'stormcrow', 'gun')
    }
  }

  /** The missile a jet's trigger means: the selected one if it has rounds, else Sidewinder, then AMRAAM. */
  private missileFor(jet: JetEntity, avail: WeaponId[]): Exclude<WeaponId, 'vulcan'> | null {
    if (jet.selectedWeapon !== 'vulcan' && avail.includes(jet.selectedWeapon) && jet.ammo[jet.selectedWeapon] > 0) {
      return jet.selectedWeapon
    }
    for (const w of ['sidewinder', 'amraam'] as const) if (avail.includes(w) && jet.ammo[w] > 0) return w
    if (jet.selectedWeapon === 'agm88' && avail.includes('agm88')) return 'agm88'
    return avail.includes('sidewinder') ? 'sidewinder' : avail.includes('amraam') ? 'amraam' : null
  }

  private updateJetLock(jet: JetEntity, dt: number): void {
    const avail = jet.isPlayer ? this.getAvailableWeaponsForPlayer() : (['vulcan', 'sidewinder', 'amraam'] as WeaponId[])
    const activeLockWeapon = this.missileFor(jet, avail)

    if (!activeLockWeapon) {
      jet.lockProgress = 0
      return
    }

    const fwd = qForward(jet.flight.quat)
    // An enemy's seeker only looks at the player while that pilot holds a turn to attack them;
    // otherwise a missile fired at a wingman could still home on the player.
    const targets = this.getLockableTargetsFor(jet).filter(
      (t) => jet.isPlayer || this.isDemoBackdrop || t.id !== this.playerId || this.attackers.has(jet.id),
    )
    // Auto-select best in-cone target for seamless Ace Combat feel!
    let bestTarget = targets.find((t) => t.id === jet.lockTargetId) ?? null
    if (!bestTarget || evaluateLockRate(jet.flight.pos, fwd, bestTarget.pos, bestTarget.fwd, activeLockWeapon, jet.stats.lockTimeScale, this.radarFlicker).inCone === false) {
      let bestCos = -1
      let picked: (typeof targets)[number] | null = null
      // The player's seeker prefers the mission's current objective when it is in the cone.
      const objectiveId = jet.isPlayer && this.mode === 'campaign' ? this.objectiveTarget?.id : undefined
      for (const t of targets) {
        const d = t.dist
        if (d > WEAPONS[activeLockWeapon].range || d < 35) continue
        let cos = v3Dot(fwd, v3Norm(v3Sub(t.pos, jet.flight.pos)))
        if (t.id === objectiveId && cos > 0.88) cos += 1
        if (cos > bestCos) {
          bestCos = cos
          picked = t
        }
      }
      if (picked && bestCos > 0.88) {
        if (picked.id !== jet.lockTargetId) {
          jet.lockTargetId = picked.id
          jet.lockTargetIsGround = picked.isGround
          jet.lockProgress = 0
        }
        bestTarget = picked
      }
    }

    if (!bestTarget) {
      jet.lockProgress = Math.max(0, jet.lockProgress - dt * 1.4)
      return
    }

    // An enemy locking the player takes longer by the difficulty's multiplier: the warning before a launch.
    const vsPlayer = !jet.isPlayer && !this.isDemoBackdrop && bestTarget.id === this.playerId
    const evalLock = evaluateLockRate(
      jet.flight.pos,
      fwd,
      bestTarget.pos,
      bestTarget.fwd,
      activeLockWeapon,
      jet.stats.lockTimeScale * (vsPlayer ? this.difficulty.enemyLockTimeMult : 1),
      this.radarFlicker,
    )

    // Canyon occlusion blocks AMRAAM radar lock!
    const occluded =
      activeLockWeapon === 'amraam' && this.physics.isTerrainOccluded(jet.flight.pos, bestTarget.pos)

    if (evalLock.inCone && !occluded) {
      jet.lockProgress = Math.min(1, jet.lockProgress + evalLock.ratePerSec * dt)
    } else {
      jet.lockProgress = Math.max(0, jet.lockProgress - dt * 1.6)
    }
  }

  private fireCannon(jet: JetEntity): void {
    const spec = WEAPONS.vulcan
    jet.cannonCooldown = spec.cooldown
    jet.cannonHeat = Math.min(1, jet.cannonHeat + jet.stats.cannonHeatRate * spec.cooldown * 1.9)
    if (jet.cannonHeat >= 0.99) jet.cannonOverheated = true

    const fwd = qForward(jet.flight.quat)
    // Player aim assist: rounds bend onto the lead point of a target near the nose. Standard and Pro
    // keep the original narrow cone on the locked target; Assisted widens it to any enemy (~11 deg).
    let shotDir = fwd
    if (jet.isPlayer) {
      const coneCos = this.playerAssisted ? 0.98 : 0.985
      let bestCos = coneCos
      for (const t of this.jets) {
        if (!t.alive || t.id === jet.id || (t.team === jet.team && this.mode !== 'opensky')) continue
        if (!this.playerAssisted && t.id !== jet.lockTargetId) continue
        if (v3DistSq(t.flight.pos, jet.flight.pos) > 1100 * 1100) continue
        const lead = computeLeadPoint(jet.flight.pos, jet.flight.vel, t.flight.pos, t.flight.vel, spec.speed)
        const toLead = v3Norm(v3Sub(lead.point, jet.flight.pos))
        const c = v3Dot(fwd, toLead)
        if (c > bestCos) {
          bestCos = c
          shotDir = toLead
        }
      }
      if (this.playerAssisted && shotDir === fwd) {
        for (const gt of this.groundTargets) {
          if (!gt.alive || gt.team === jet.team || gt.shielded) continue
          if (v3DistSq(gt.pos, jet.flight.pos) > 1100 * 1100) continue
          const to = v3Norm(v3Sub(gt.pos, jet.flight.pos))
          const c = v3Dot(fwd, to)
          if (c > bestCos) {
            bestCos = c
            shotDir = to
          }
        }
      }
    }

    // Enemy rounds at the player scatter by the difficulty's gun spread.
    const atPlayer = !jet.isPlayer && !this.isDemoBackdrop && jet.lockTargetId === this.playerId
    const spread = atPlayer ? this.difficulty.enemyGunSpread * 2 : 0.008
    const dir = v3Norm([
      shotDir[0] + (this.rng() - 0.5) * spread,
      shotDir[1] + (this.rng() - 0.5) * spread,
      shotDir[2] + (this.rng() - 0.5) * spread,
    ])
    const startPos = v3Add(jet.flight.pos, v3Scale(fwd, 12))
    const vel = v3Add(jet.flight.vel, v3Scale(dir, spec.speed))

    this.cannons.push({
      id: this.nextId++,
      ownerId: jet.id,
      team: jet.team,
      pos: startPos,
      prevPos: [...startPos],
      vel,
      life: 0,
      damage: jet.isPlayer ? spec.damage * 1.15 : spec.damage * 0.72, // Fair vs human player
    })

    if (jet.isPlayer) {
      this.humanStats.gunShots++
      if (!this.isDemoBackdrop) this.playerShots++
      this.soundQueue.push({ kind: 'cannon', own: true })
    } else if (this.getPlayer() && v3Dist(jet.flight.pos, this.getPlayer()!.flight.pos) < 550) {
      this.soundQueue.push({ kind: 'cannon', own: false })
    }
  }

  fireMissile(jet: JetEntity, weapon: Exclude<WeaponId, 'vulcan'>, forceTargetId?: string, isTraining = false): boolean {
    const spec = WEAPONS[weapon]
    if (!isTraining) {
      if (jet.ammo[weapon] <= 0 || jet.missileCooldown > 0) return false
      jet.ammo[weapon]--
      jet.missileCooldown = spec.cooldown
    }

    const fwd = qForward(jet.flight.quat)
    const targetId = forceTargetId ?? (jet.lockProgress >= 0.65 ? jet.lockTargetId : null)
    const targetIsGround = forceTargetId ? false : jet.lockTargetIsGround
    const startPos = v3Add(jet.flight.pos, v3Scale(fwd, 14))

    this.missiles.push({
      id: this.nextId++,
      ownerId: jet.id,
      team: jet.team,
      weapon,
      targetId,
      targetIsGround,
      pos: startPos,
      vel: v3Scale(fwd, Math.max(jet.flight.speed + 95, 290)),
      dir: [...fwd],
      speed: isTraining ? 275 : Math.max(jet.flight.speed + 95, 290),
      life: 0,
      maxLife: weapon === 'amraam' ? 7.5 : 5.6,
      divertedByFlare: false,
      flareTargetPos: null,
      nearEvadeChecked: false,
      isTrainingMissile: isTraining,
    })

    if (jet.botKpi) jet.botKpi.missileShots++
    if (jet.isPlayer) {
      this.humanStats.missileShots++
      if (!isTraining && !this.isDemoBackdrop) this.playerShots++
      this.cameraShake = Math.max(this.cameraShake, 0.22)
      this.soundQueue.push({ kind: 'missile_launch', own: true, weapon })
    } else {
      this.soundQueue.push({ kind: 'missile_launch', own: false, weapon })
    }
    return true
  }

  deployFlares(jet: JetEntity): boolean {
    if (jet.flareCharges <= 0 || jet.flareCooldown > 0.15) return false
    jet.flareCharges--
    jet.flareCooldown = Math.max(1.2, jet.stats.flareCooldown * 0.45)
    if (jet.botKpi) jet.botKpi.flaresUsed++

    const fwd = qForward(jet.flight.quat)
    // Eject 4 bright countermeasure flares spiraling behind the jet!
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1
      const spreadVel: Vec3 = [
        jet.flight.vel[0] * 0.35 + side * (28 + i * 8) + (this.rng() - 0.5) * 14,
        jet.flight.vel[1] * 0.3 - 18 - i * 4,
        jet.flight.vel[2] * 0.35 - fwd[2] * 25 + (this.rng() - 0.5) * 14,
      ]
      this.flares.push({
        id: this.nextId++,
        ownerId: jet.id,
        team: jet.team,
        pos: v3Add(jet.flight.pos, v3Scale(fwd, -10)),
        vel: spreadVel,
        life: 0,
        maxLife: 2.8,
      })
    }

    // Immediate flare diversion check for dramatic well-timed evades (< 380m)!
    // A campaign player's flares reach further and work more often, by difficulty.
    const playerCampaign = jet.isPlayer && this.mode === 'campaign'
    const reach = playerCampaign ? 700 : 420
    let evadedAny = false
    for (const m of this.missiles) {
      if (m.targetId !== jet.id || m.divertedByFlare) continue
      const d = v3Dist(m.pos, jet.flight.pos)
      if (d < reach) {
        const spec = WEAPONS[m.weapon]
        const base = clamp(spec.flareSusceptibility + 0.15, 0.4, 0.98)
        const chance = m.isTrainingMissile ? 1.0 : playerCampaign ? Math.max(base, this.difficulty.playerFlareChance) : base
        if (this.rng() < chance) {
          m.divertedByFlare = true
          m.targetId = null
          m.flareTargetPos = [...this.flares[this.flares.length - 1]!.pos]
          evadedAny = true
          if (jet.botKpi) jet.botKpi.flaresSuccess++
          if (jet.isPlayer && d < reach) {
            jet.missilesEvaded++
            jet.score += 150
            this.humanStats.flareTimingsMs.push(Math.round((d / Math.max(180, m.speed)) * 1000))
            this.showBanner('Missile evaded +150', 2.2)
            this.soundQueue.push({ kind: 'evade_bonus' })
          }
        }
      }
    }

    if (jet.isPlayer) {
      this.soundQueue.push({ kind: 'flare', own: true })
      if (evadedAny && this.mode === 'campaign' && this.missionNum === 3 && this.tutorialStep === 'flares') {
        this.showBanner('Missile evaded! Now finish Instructor Ridge!', 2.6)
      }
    } else if (this.getPlayer() && v3Dist(jet.flight.pos, this.getPlayer()!.flight.pos) < 550) {
      this.soundQueue.push({ kind: 'flare', own: false })
    }
    return true
  }

  private checkJetWorldCollision(jet: JetEntity): void {
    if (jet.flight.catapultTimer > 0) return

    const floorY = sampleFloorHeight(this.mapId, jet.flight.pos[0], jet.flight.pos[2])
    const nearGround = jet.flight.pos[1] < floorY + 34
    if (!nearGround && jet.flight.pos[1] > 68) return

    const hit = this.physics.testSphereCollision(jet.flight.pos, 6.0)
    if (!hit && jet.flight.pos[1] > floorY + 4) return

    // Forgiving F-22 Auto-GCAS deflection for the player (never instakills on wave/hill skim!)
    if (jet.isPlayer) {
      jet.flight.pos[1] = Math.max(jet.flight.pos[1], floorY + 42)
      jet.flight.pitch = Math.max(jet.flight.pitch, 0.28)
      jet.flight.pitchVel = 0
      const isTraining = this.mode === 'campaign' && this.missionNum <= 3
      if (!isTraining && jet.hp > 18) {
        const loss = Math.min(jet.hp - 12, 14 * (this.mode === 'campaign' ? this.difficulty.damageTakenMult : 1))
        jet.hp -= loss
        if (this.mode === 'campaign') this.playerHullLost += loss / jet.maxHp
        this.damageFlash = 0.45
        this.cameraShake = 0.25
        this.showBanner('Terrain scrape — Auto-GCAS pull up!', 1.6)
      } else {
        this.showBanner('Auto-GCAS pull up', 1.2)
      }
      return
    }

    if (jet.botKpi) jet.botKpi.terrainCrashes++
    this.killJet(jet, null, 'terrain')
  }

  private stepCannons(dt: number): void {
    const isFfa = this.mode === 'opensky'
    for (let i = this.cannons.length - 1; i >= 0; i--) {
      const c = this.cannons[i]!
      c.prevPos = [...c.pos]
      c.pos = v3Add(c.pos, v3Scale(c.vel, dt))
      c.life += dt
      if (c.life > 1.45) {
        this.cannons.splice(i, 1)
        continue
      }

      // Check hit against jets (generous 20m fighter hit sphere for satisfying high-speed dogfighting!)
      // A campaign player is a smaller target, by difficulty.
      let hit = false
      for (const jet of this.jets) {
        if (!jet.alive || jet.id === c.ownerId) continue
        if (!isFfa && jet.team === c.team) continue
        const r = jet.isPlayer && this.mode === 'campaign' ? this.difficulty.playerHitRadius : 20
        if (v3DistSq(c.pos, jet.flight.pos) < r * r) {
          // Aces and bosses are armoured against guns: a duel takes more than one pass.
          const armour = jet.isBoss || jet.role === 'ace' ? 0.6 : 1
          this.damageJet(jet, c.damage * armour, c.ownerId, 'gun')
          hit = true
          break
        }
      }
      if (!hit && this.awacs.active && this.awacs.hp > 0 && c.team === 'red' && v3DistSq(c.pos, this.awacs.pos) < 32 * 32) {
        // The cargo plane is armoured: half damage, then the difficulty's multiplier.
        const mult = this.mode === 'campaign' ? this.difficulty.damageTakenMult * 0.5 : 1
        this.awacs.hp = Math.max(0, this.awacs.hp - c.damage * mult)
        hit = true
      }
      if (!hit) {
        for (const gt of this.groundTargets) {
          if (!gt.alive || gt.team === c.team) continue
          if (v3DistSq(c.pos, gt.pos) < (gt.radius + 10) * (gt.radius + 10)) {
            this.damageGroundTarget(gt, gt.armoured ? c.damage * 0.3 : c.damage, c.ownerId)
            hit = true
            break
          }
        }
      }
      if (hit || c.pos[1] <= sampleFloorHeight(this.mapId, c.pos[0], c.pos[2])) {
        this.cannons.splice(i, 1)
      }
    }
  }

  private stepMissiles(dt: number): void {
    const isFfa = this.mode === 'opensky'
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]!
      let targetPos: Vec3 | null = null
      let targetVel: Vec3 | null = null
      let targetJet: JetEntity | null = null
      let targetGround: GroundTarget | null = null

      if (m.targetId && !m.divertedByFlare) {
        if (m.targetIsGround) {
          targetGround = this.groundTargets.find((g) => g.id === m.targetId && g.alive) ?? null
          if (targetGround) {
            targetPos = [targetGround.pos[0], targetGround.pos[1] + targetGround.radius * 0.35, targetGround.pos[2]]
          }
        } else {
          targetJet = this.jets.find((j) => j.id === m.targetId && j.alive) ?? null
          if (targetJet) {
            targetPos = targetJet.flight.pos
            targetVel = targetJet.flight.vel
          }
        }
      }

      const occluded =
        m.weapon === 'amraam' && targetPos !== null && this.physics.isTerrainOccluded(m.pos, targetPos)
      stepMissile(m, dt, targetPos, targetVel, this.flares, occluded, this.rng)

      // Check detonation on target jet
      const spec = WEAPONS[m.weapon]
      let exploded = false
      for (const jet of this.jets) {
        if (!jet.alive || jet.id === m.ownerId) continue
        if (!isFfa && jet.team === m.team) continue
        if (v3Dist(m.pos, jet.flight.pos) <= spec.splashRadius) {
          if (m.isTrainingMissile) {
            // Training missile in M1 does light bump + restarts prompt cleanly!
            this.damageFlash = 0.6
            this.cameraShake = 0.35
            this.showBanner('Hit by training missile — Press X earlier when it beeps!', 2.6)
            this.tutorialTrainingMissileFired = false
          } else {
            const owner = this.jets.find((j) => j.id === m.ownerId)
            if (owner?.botKpi) owner.botKpi.missileHits++
            const dmg = jet.isPlayer ? spec.damage * 0.65 : spec.damage
            this.damageJet(jet, dmg, m.ownerId, 'missile')
          }
          exploded = true
          break
        }
      }

      // Check detonation on ground/naval targets
      if (!exploded) {
        for (const gt of this.groundTargets) {
          if (!gt.alive || gt.team === m.team) continue
          if (v3Dist(m.pos, gt.pos) <= gt.radius + spec.splashRadius * 0.6) {
            this.damageGroundTarget(gt, spec.damage, m.ownerId)
            exploded = true
            break
          }
        }
      }

      // Check detonation on allied AWACS in M5
      if (!exploded && this.awacs.active && m.team === 'red') {
        if (v3Dist(m.pos, this.awacs.pos) <= 36) {
          this.awacs.hp = Math.max(0, this.awacs.hp - spec.damage * 0.55)
          exploded = true
        }
      }

      const floorY = sampleFloorHeight(this.mapId, m.pos[0], m.pos[2])
      if (exploded || m.pos[1] <= floorY + 2 || m.life >= m.maxLife) {
        this.spawnExplosion(m.pos, exploded ? 24 : 12, exploded ? 'hit' : 'hit')
        this.missiles.splice(i, 1)
      }
    }
  }

  private stepFlares(dt: number): void {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]!
      f.life += dt
      f.vel[1] -= 14 * dt
      f.vel[0] *= Math.max(0.85, 1 - 1.1 * dt)
      f.vel[2] *= Math.max(0.85, 1 - 1.1 * dt)
      f.pos = v3Add(f.pos, v3Scale(f.vel, dt))
      if (f.life >= f.maxLife || f.pos[1] < 0) {
        this.flares.splice(i, 1)
      }
    }
  }

  private stepExplosions(dt: number): void {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i]!
      e.age += dt
      if (e.age >= e.duration) this.explosions.splice(i, 1)
    }
  }

  private stepGroundTargets(dt: number): void {
    const player = this.getPlayer()
    const map = AIRSPACE_MAPS[this.mapId]
    const ceiling = this.samCeilingY ?? map.samCeilingY
    const exposed =
      ceiling !== null && !this.samsSilenced && player?.alive && !(player.spawnShield && player.spawnShield > 0)
        ? player.flight.pos[1] > ceiling
        : false
    // SAM lock time grows with the difficulty's lock multiplier: that is the warning to dive.
    const samLockSec = 2 * this.difficulty.enemyLockTimeMult
    for (const gt of this.groundTargets) {
      if (!gt.alive || gt.kind !== 'sam' || !player) continue
      if (exposed && v3Dist(gt.pos, player.flight.pos) < 2200) {
        this.samWarningTimer = 1.4
        gt.samCooldown -= dt
        if (gt.samCooldown <= 0 && this.enemyMissileAllowed(player)) {
          gt.samCooldown = samLockSec + 3
          this.lastEnemyMissileAtPlayer = this.time
          this.missiles.push({
            id: this.nextId++,
            ownerId: gt.id,
            team: 'red',
            weapon: 'amraam',
            targetId: player.id,
            targetIsGround: false,
            pos: [gt.pos[0], gt.pos[1] + 22, gt.pos[2]],
            vel: [0, 260, 0],
            dir: [0, 1, 0],
            speed: 440,
            life: 0,
            maxLife: 6.0,
            divertedByFlare: false,
            flareTargetPos: null,
            nearEvadeChecked: false,
          })
          this.pushRadio('Ridge', 'SAM launch! Dive and flare!', 'blue')
        }
      } else {
        // Back under the radar: the lock decays.
        gt.samCooldown = Math.min(samLockSec, gt.samCooldown + dt * 1.5)
      }
    }
    if (this.samWarningTimer > 0) this.samWarningTimer = Math.max(0, this.samWarningTimer - dt)
  }

  private stepAwacs(dt: number): void {
    if (!this.awacs.active) return
    const last = this.awacs.waypoints[this.awacs.waypoints.length - 1]
    // Past the last waypoint the cargo plane circles there until the escort is done.
    const wp =
      this.awacs.waypoints[this.awacs.waypointIdx] ??
      (last ? ([last[0] + Math.cos(this.time * 0.12) * 420, last[1], last[2] + Math.sin(this.time * 0.12) * 420] as Vec3) : undefined)
    if (!wp) return
    const toWp = v3Sub(wp, this.awacs.pos)
    const dist = Math.hypot(toWp[0], toWp[1], toWp[2])
    if (dist < 160) {
      this.awacs.waypointIdx++
    } else {
      const dir = v3Scale(toWp, 1 / dist)
      this.awacs.vel = v3Scale(dir, 58)
      this.awacs.pos = v3Add(this.awacs.pos, v3Scale(this.awacs.vel, dt))
      this.awacs.quat = qLookRotation(dir)
    }
  }

  private damageJet(victim: JetEntity, amount: number, attackerId: string | null, cause: 'gun' | 'missile'): void {
    if (!victim.alive || (victim.spawnShield ?? 0) > 0) return
    if (victim.isPlayer && this.mode === 'campaign') {
      amount *= this.difficulty.damageTakenMult * (this.time < this.graceUntil ? this.difficulty.graceDamageMult : 1)
      this.playerHullLost += Math.min(victim.hp, amount) / victim.maxHp
    }
    victim.hp = Math.max(0, victim.hp - amount)

    const attacker = attackerId ? this.jets.find((j) => j.id === attackerId) : null
    if (attacker?.isPlayer) {
      if (!this.isDemoBackdrop) this.playerHits++
      this.hitMarkerTimer = 0.25
      this.soundQueue.push({ kind: 'hit_confirm', kill: victim.hp <= 0 })
    }
    if (victim.isPlayer) {
      this.damageFlash = Math.min(1, this.damageFlash + 0.55)
      this.cameraShake = Math.max(this.cameraShake, 0.36)
    }

    if (victim.hp <= 0) {
      this.killJet(victim, attacker ?? null, cause)
    }
  }

  private killJet(victim: JetEntity, killer: JetEntity | null, cause: 'gun' | 'missile' | 'terrain'): void {
    if (!victim.alive) return
    victim.alive = false
    victim.deaths++
    victim.killstreak = 0
    victim.respawnTimer = victim.isPlayer ? (this.mode === 'campaign' ? CAMPAIGN_RESPAWN_SEC : 2.5) : 3.8
    if (victim.botKpi) victim.botKpi.deaths++
    if (victim.isPlayer && this.mode === 'campaign') {
      if (this.livesLeft !== null) this.livesLeft = Math.max(0, this.livesLeft - 1)
      this.attackers.clear()
      if (this.livesLeft === null || this.livesLeft > 0) {
        this.showBanner(this.livesLeft === null ? 'Shot down · back to the checkpoint' : `Shot down · ${this.livesLeft} ${this.livesLeft === 1 ? 'life' : 'lives'} left`, CAMPAIGN_RESPAWN_SEC)
      }
    }

    this.spawnExplosion(victim.flight.pos, victim.isBoss ? 52 : 34, 'jet')

    if (killer && killer.id !== victim.id) {
      killer.kills++
      killer.killstreak++
      if (cause === 'gun') killer.gunKills++
      if (killer.botKpi) {
        killer.botKpi.kills++
        if (cause === 'gun') killer.botKpi.gunKills++
      }

      // Open Sky Ace Bounty multiplier!
      const bountyMult = this.mode === 'opensky' && killer.killstreak >= 5 ? 5 : killer.killstreak >= 3 ? 2 : 1
      const pts = (victim.isBoss ? 600 : victim.isDrone ? 100 : 200) * bountyMult
      killer.score += pts

      if (this.mode === 'squadron') {
        if (killer.team === 'blue') this.blueKills++
        else this.redKills++
      }

      if (killer.isPlayer) {
        this.cameraShake = Math.max(this.cameraShake, 0.45)
        const tag =
          victim.isBoss
            ? 'ECLIPSE splashed! +600'
            : bountyMult >= 5
              ? `Ace bounty 5x! Splash ${victim.handle}`
              : `Splash ${victim.handle} +${pts}`
        this.showBanner(tag, 2.4)
        this.pushRadio('Kestrel', cause === 'gun' ? 'Nice gun kill!' : 'Fox Two! Splash one!', 'blue')
      }
    }
  }

  damageGroundTarget(gt: GroundTarget, amount: number, attackerId: string | null): void {
    if (!gt.alive) return
    const attacker = attackerId ? this.jets.find((j) => j.id === attackerId) : null
    if (gt.shielded) {
      if (attacker?.isPlayer && this.bannerTimer <= 0) this.showBanner(`${gt.label} is armoured for now`, 1.2)
      return
    }
    if (gt.team === 'blue' && this.mode === 'campaign') amount *= this.difficulty.damageTakenMult
    gt.hp = Math.max(0, gt.hp - amount)
    if (attacker?.isPlayer) {
      if (!this.isDemoBackdrop) this.playerHits++
      this.hitMarkerTimer = 0.28
      this.soundQueue.push({ kind: 'hit_confirm', kill: gt.hp <= 0 })
    }
    if (gt.hp <= 0) {
      gt.alive = false
      this.spawnExplosion(gt.pos, 60, 'bunker')
      if (attacker) {
        attacker.score += gt.kind === 'carrier' ? 1000 : 450
      }
      if (attacker?.isPlayer) {
        this.showBanner(`${gt.label} destroyed!`, 2.8)
        this.pushRadio('Ridge', `Direct hit on ${gt.label}!`, 'blue')
      }
    }
  }

  spawnExplosion(pos: Vec3, radius: number, kind: ExplosionFx['kind']): void {
    this.explosions.push({
      id: this.nextId++,
      pos: [...pos],
      radius,
      age: 0,
      duration: kind === 'bunker' ? 1.5 : 1.05,
      kind,
    })
    const player = this.getPlayer()
    const dist = player ? v3Dist(pos, player.flight.pos) : 400
    this.soundQueue.push({ kind: 'explosion', dist, big: radius >= 32 })
  }

  private shouldRespawn(jet: JetEntity): boolean {
    if (this.isDemoBackdrop) return true
    if (this.mode === 'opensky' || this.mode === 'squadron') return true
    // Campaign: the player flies again from the last checkpoint while lives last.
    if (jet.isPlayer && this.mode === 'campaign') return this.livesLeft === null || this.livesLeft > 0
    return false
  }

  private respawnJet(jet: JetEntity): void {
    if (jet.isPlayer && this.mode === 'campaign' && this.checkpoint) {
      this.respawnAtCheckpoint(jet, this.checkpoint)
      return
    }
    const angle = this.rng() * Math.PI * 2
    const rad = this.mode === 'squadron' ? 950 : 1100
    const x = this.mode === 'squadron' ? (this.rng() - 0.5) * 900 : Math.cos(angle) * rad
    const z = this.mode === 'squadron' ? (jet.team === 'blue' ? 1150 : -1150) : Math.sin(angle) * rad
    const y = sampleFloorHeight(this.mapId, x, z) + 310 + this.rng() * 140
    const dir = v3Norm([-x, 0, -z])
    jet.flight = createInitialFlightState([x, y, z], qLookRotation(dir), jet.stats.cruiseSpeed)
    jet.hp = jet.maxHp
    jet.alive = true
    jet.ammo = {
      sidewinder: jet.stats.sidewinderMax,
      amraam: jet.stats.amraamMax,
      agm88: jet.stats.agm88Max,
    }
    jet.cannonHeat = 0
    jet.cannonOverheated = false
    jet.flareCharges = 6
    jet.lockProgress = 0
    if (jet.isPlayer) {
      jet.spawnShield = RESPAWN_SHIELD_SEC
      for (const m of this.missiles) {
        if (m.targetId === jet.id) m.targetId = null
      }
    }
  }

  /** Campaign respawn: full hull, missiles and flares, a shield, and nothing still chasing the jet. */
  private respawnAtCheckpoint(jet: JetEntity, cp: Checkpoint): void {
    const dir: Vec3 = [-Math.sin(cp.heading), 0, -Math.cos(cp.heading)]
    const floor = sampleFloorHeight(this.mapId, cp.pos[0], cp.pos[2])
    const pos: Vec3 = [cp.pos[0], Math.max(cp.pos[1], floor + 70), cp.pos[2]]
    jet.flight = createInitialFlightState(pos, qLookRotation(dir), jet.stats.cruiseSpeed)
    jet.hp = jet.maxHp
    jet.alive = true
    jet.ammo = { sidewinder: jet.stats.sidewinderMax, amraam: jet.stats.amraamMax, agm88: jet.stats.agm88Max }
    jet.cannonHeat = 0
    jet.cannonOverheated = false
    jet.flareCharges = jet.maxFlares
    jet.lockProgress = 0
    jet.spawnShield = this.difficulty.respawnShieldSec
    this.graceUntil = Math.max(this.graceUntil, this.time + this.difficulty.graceSec / 3)
    for (const m of this.missiles) if (m.targetId === jet.id) m.targetId = null
    for (const j of this.jets) {
      if (j.lockTargetId === jet.id) {
        j.lockTargetId = null
        j.lockProgress = 0
        if (j.ai) j.ai.targetId = null
      }
    }
    this.flakShells = []
    this.pushRadio('Ridge', `Back in it from ${cp.label.toLowerCase()}.`, 'blue')
  }

  private evaluateObjectives(dt: number): void {
    const player = this.getPlayer()
    if (!player) return

    // Campaign: out of lives ends the mission; otherwise the mission script decides.
    if (this.mode === 'campaign' || this.mode === 'coop') {
      if (!player.alive && this.livesLeft !== null && this.livesLeft <= 0) {
        this.outOfLivesTimer += dt
        if (this.outOfLivesTimer > 1.4) this.finishSortie(false, 'Out of lives')
        return
      }
      if (!player.alive && this.mode === 'coop') {
        this.finishSortie(false, 'Aircraft lost')
        return
      }
      this.script?.update(player, dt)
      return
    }

    // Mode: Open Sky 12-Jet FFA
    if (this.mode === 'opensky') {
      if (this.time >= this.matchDurationLimit || player.kills >= 15) {
        const sorted = [...this.jets].sort((a, b) => b.score - a.score)
        const won = sorted[0]?.id === player.id || player.kills >= 10
        this.finishSortie(won, player.kills >= 15 ? '15 kills — Open Sky Ace!' : 'Open Sky sortie complete')
      }
      return
    }

    // Mode: Squadron 6v6 Team Dogfight
    const redCarrier = this.groundTargets.find((g) => g.kind === 'carrier' && g.team === 'red')
    const blueCarrier = this.groundTargets.find((g) => g.kind === 'carrier' && g.team === 'blue')
    if (this.blueKills >= this.squadronKillTarget || (redCarrier && !redCarrier.alive)) {
      this.finishSortie(player.team === 'blue', redCarrier && !redCarrier.alive ? 'Rival Carrier sunk!' : 'Blue Eagles reach 30 aerial kills!')
    } else if (this.redKills >= this.squadronKillTarget || (blueCarrier && !blueCarrier.alive)) {
      this.finishSortie(player.team === 'red', blueCarrier && !blueCarrier.alive ? 'Allied Carrier lost' : 'Red Vipers reached 30 kills')
    } else if (this.time >= this.matchDurationLimit) {
      const won = player.team === 'blue' ? this.blueKills >= this.redKills : this.redKills >= this.blueKills
      this.finishSortie(won, 'Time expired — squadron tally finalized')
    }
  }

  /** Completes the sortie, updates pilot profile, unlocks new features, and builds debrief summary. */
  finishSortie(victory: boolean, reason: string): void {
    if (this.ended) return
    this.ended = true
    const player = this.getPlayer()
    const kills = player?.kills ?? 0
    const deaths = player?.deaths ?? 0
    const missilesEvaded = player?.missilesEvaded ?? 0
    const topMach = Number((player?.topMach ?? 0.6).toFixed(2))
    const score = (player?.score ?? 0) + (victory ? 300 : 0)

    const newlyUnlocked: string[] = []
    let stars: StarResult | undefined
    let creditsEarned = Math.round(kills * 45 + missilesEvaded * 30 + (victory ? 160 : 60))
    let xpEarned = Math.round(kills * 35 + missilesEvaded * 25 + (victory ? 150 : 50))

    if (this.mode === 'campaign' && victory) {
      const def = this.missionDef
      creditsEarned += def.rewardCredits
      xpEarned += def.rewardXp
      if (!this.profile.completedMissions.includes(def.num)) {
        this.profile.completedMissions.push(def.num)
        this.profile.completedMissions.sort((a, b) => a - b)
        newlyUnlocked.push(def.unlockSummary)
      }
      const clearSec = Number(this.time.toFixed(1))
      const key = String(def.num)
      const prevBest = this.profile.bestMissionTimeSec[key]
      if (prevBest === undefined || clearSec < prevBest) this.profile.bestMissionTimeSec[key] = clearSec
      if (def.num === 4) {
        if (this.profile.bestCanyonTimeSec === null || clearSec < this.profile.bestCanyonTimeSec) {
          this.profile.bestCanyonTimeSec = clearSec
        }
      }
      stars = rateMission({
        parSec: def.parSec,
        durationSec: clearSec,
        deaths,
        hullLost: this.playerHullLost,
        shots: this.playerShots,
        hits: this.playerHits,
      })
      // Each star beyond the mission's best so far pays 100 credits.
      const n = starCount(stars)
      const prevStars = this.profile.missionStars[key] ?? 0
      if (n > prevStars) {
        creditsEarned += (n - prevStars) * 100
        this.profile.missionStars[key] = n
      }
    }

    if (this.mode === 'opensky') {
      this.profile.bestOpenSkyKills = Math.max(this.profile.bestOpenSkyKills, kills)
      this.profile.bestOpenSkyScore = Math.max(this.profile.bestOpenSkyScore, score)
    }
    if (this.mode === 'squadron') {
      this.profile.bestSquadronScore = Math.max(this.profile.bestSquadronScore, score)
    }

    // Daily sortie contract check
    this.profile.dailyKills += kills
    let dailyBonusEarned = false
    if (!this.profile.dailyClaimed && this.profile.dailyKills >= DAILY_SORTIE_GOAL) {
      this.profile.dailyClaimed = true
      creditsEarned += DAILY_SORTIE_REWARD
      dailyBonusEarned = true
    }

    this.profile.credits += creditsEarned
    this.profile.creditsEarned += creditsEarned
    this.profile.xp += xpEarned
    this.profile.totalSorties++

    this.summary = {
      victory,
      reason,
      mode: this.mode,
      missionNum: this.missionNum,
      kills,
      deaths,
      missilesEvaded,
      topMach,
      score,
      creditsEarned,
      xpEarned,
      durationSec: Number(this.time.toFixed(1)),
      newlyUnlocked,
      dailyBonusEarned,
      ...(this.mode === 'campaign'
        ? {
            difficulty: this.difficulty.id,
            stars,
            starCount: stars ? starCount(stars) : 0,
            parSec: this.missionDef.parSec,
            accuracy: this.playerShots > 0 ? this.playerHits / this.playerShots : 1,
            hullLost: this.playerHullLost,
          }
        : {}),
    }
  }

  /** The objective pill: a title and a short progress counter. */
  getCurrentObjectiveText(): { title: string; detail: string; progress?: string } {
    if (this.mode === 'campaign' || this.mode === 'coop') {
      return { title: this.objectiveTitle, detail: '', progress: this.objectiveProgress || undefined }
    }
    if (this.mode === 'opensky') {
      const p = this.getPlayer()
      const rem = Math.max(0, Math.ceil(this.matchDurationLimit - this.time))
      return { title: 'Open Sky 12-jet dogfight', detail: `First to 15 kills (${rem}s left)`, progress: `${p?.kills ?? 0}/15` }
    }
    return {
      title: 'Squadron 6v6 dogfight',
      detail: 'Reach 30 kills or sink rival carrier',
      progress: `Blue ${this.blueKills} - Red ${this.redKills}`,
    }
  }

  /** Where the HUD arrow points and the bot pilot flies: the mission's current objective. */
  getObjectiveTarget(): ObjectiveTarget | null {
    return this.mode === 'campaign' || this.mode === 'coop' ? this.objectiveTarget : null
  }

  /** Returns the nearest enemy missile currently tracking the player (for HUD MISSILE ALERT!). */
  getIncomingMissileForPlayer(): { missile: ActiveMissile; distance: number } | null {
    const p = this.getPlayer()
    if (!p || !p.alive) return null
    let best: ActiveMissile | null = null
    let bestDist = Infinity
    for (const m of this.missiles) {
      if (m.targetId !== p.id || m.divertedByFlare) continue
      const d = v3Dist(m.pos, p.flight.pos)
      if (d < bestDist) {
        bestDist = d
        best = m
      }
    }
    return best ? { missile: best, distance: bestDist } : null
  }

  /** Exports quantized compact jet snapshots for 12 Hz Freebuff Realtime relay (<= 12 KiB). */
  exportCompactJets(): CompactJetSnap[] {
    return this.jets.map((j) => ({
      id: j.id,
      h: j.handle.slice(0, 16),
      t: j.team === 'blue' ? 'b' : 'r',
      bot: j.isBot ? 1 : 0,
      af: j.airframe,
      p: [Math.round(j.flight.pos[0]), Math.round(j.flight.pos[1]), Math.round(j.flight.pos[2])],
      v: [Math.round(j.flight.vel[0]), Math.round(j.flight.vel[1]), Math.round(j.flight.vel[2])],
      q: quantizeQuat(j.flight.quat),
      hp: Math.round(j.hp),
      ab: j.flight.afterburnerActive ? 1 : 0,
      al: j.alive ? 1 : 0,
      k: j.kills,
      sc: j.score,
    }))
  }

  /** Applies received remote relay snapshots cleanly with dead-reckoning & slerp interpolation. */
  applyRemoteJetSnapshots(snaps: CompactJetSnap[]): void {
    for (const s of snaps) {
      if (s.id === this.playerId) continue
      let jet = this.jets.find((j) => j.id === s.id)
      if (!jet) {
        const stats = computeJetStats(createDefaultProfile())
        jet = {
          id: s.id,
          handle: s.h,
          team: s.t === 'b' ? 'blue' : 'red',
          isPlayer: false,
          isBot: s.bot === 1,
          isBoss: false,
          isDrone: false,
          airframe: s.af in AIRFRAMES ? s.af : 'f22',
          livery: s.t === 'b' ? 'navy_blue' : 'eclipse_ace',
          flight: createInitialFlightState(s.p, dequantizeQuat(s.q), 190),
          stats,
          hp: s.hp,
          maxHp: stats.maxHp,
          alive: s.al === 1,
          respawnTimer: 0,
          score: s.sc,
          kills: s.k,
          deaths: 0,
          killstreak: 0,
          missilesEvaded: 0,
          gunKills: 0,
          topMach: 0.8,
          selectedWeapon: 'vulcan',
          ammo: { sidewinder: 6, amraam: 4, agm88: 2 },
          cannonHeat: 0,
          cannonOverheated: false,
          cannonCooldown: 0,
          missileCooldown: 0,
          flareCooldown: 0,
          flareCharges: 4,
          maxFlares: 4,
          lockTargetId: null,
          lockTargetIsGround: false,
          lockProgress: 0,
          highGVapor: 0,
        }
        this.jets.push(jet)
      }
      jet.remotePos = [s.p[0], s.p[1], s.p[2]]
      jet.remoteVel = [s.v[0], s.v[1], s.v[2]]
      jet.remoteQuat = dequantizeQuat(s.q)
      jet.hp = s.hp
      jet.alive = s.al === 1
      jet.flight.afterburnerActive = s.ab === 1
      jet.kills = s.k
      jet.score = s.sc
    }
  }

  getBotKpiList(): BotKpiStats[] {
    return this.jets.filter((j) => j.botKpi).map((j) => ({ ...j.botKpi! }))
  }

  pushRadio(speaker: string, text: string, team: 'blue' | 'red' | 'sys', human = false): void {
    // A bot repeating the same callout within a few seconds is spam, not news.
    if (
      !human &&
      this.radioLog.some((r) => !r.human && r.speaker === speaker && r.text === text && this.time - r.at < 4)
    )
      return
    this.radioLog.push({
      id: this.radioCounter++,
      speaker,
      text,
      team,
      at: this.time,
      ...(human ? { human: true } : {}),
    })
    if (this.radioLog.length > 24) this.radioLog.shift()
  }

  showBanner(msg: string, duration = 2.0): void {
    this.bannerMessage = msg
    this.bannerTimer = duration
  }
}
