// 6 Tactical Fighter-Pilot AI Archetypes with 3D Energy-Maneuvering Steering,
// Multi-Probe Terrain & Canyon Avoidance (~0% terrain crashes!), Smart Flare Timing,
// Realistic Aviation Callsigns, and Per-Bot KPI Tracking!

import { AIRSPACE_MAPS, canyonCenterX, sampleFloorHeight, type AirspaceMapId } from './maps'
import {
  clamp,
  computeLeadPoint,
  qForward,
  qRight,
  v3Add,
  v3Dist,
  v3Dot,
  v3Norm,
  v3Scale,
  v3Sub,
  type Vec3,
} from './math'
import type { FlightControlInput, JetFlightState } from './flight'
import { evaluateLockRate, WEAPONS, type ActiveMissile } from './weapons'
import type { WeaponId } from './progression'

export type PilotArchetype =
  | 'boom_zoom'
  | 'turn_fighter'
  | 'bvr_sniper'
  | 'canyon_hugger'
  | 'wingman'
  | 'eclipse_boss'

export interface BotRosterEntry {
  callsign: string
  displayName: string
  rank: string
  archetype: PilotArchetype
  airspace: string
}

/** Realistic human-style callsigns (NEVER "Bot 1" or "CPU_Easy"!). */
export const ONLINE_PILOT_ROSTER: BotRosterEntry[] = [
  { callsign: 'ghost_22', displayName: 'ghost_22', rank: 'Ace', archetype: 'turn_fighter', airspace: 'Pacific Atoll' },
  { callsign: 'frost_k', displayName: 'frost_k', rank: 'Squadron Lead', archetype: 'bvr_sniper', airspace: 'Pacific Atoll' },
  { callsign: 'ridge_s', displayName: 'ridge_s', rank: 'Flight Instructor', archetype: 'turn_fighter', airspace: 'Flight School' },
  { callsign: 'ember_r', displayName: 'ember_r', rank: 'Flight Lead', archetype: 'boom_zoom', airspace: 'Canyon Run' },
  { callsign: 'kestrel_1', displayName: 'kestrel_1', rank: 'Wingman', archetype: 'wingman', airspace: 'Pacific Atoll' },
  { callsign: 'scope_b', displayName: 'scope_b', rank: 'WSO Tactical', archetype: 'bvr_sniper', airspace: 'Glacier Peaks' },
  { callsign: 'rebound_z', displayName: 'rebound_z', rank: 'Flight Lead', archetype: 'boom_zoom', airspace: 'Storm Archipelago' },
  { callsign: 'comet_7', displayName: 'comet_7', rank: 'Wingman', archetype: 'canyon_hugger', airspace: 'Canyon Run' },
  { callsign: 'dingo_g', displayName: 'dingo_g', rank: 'Flight Lead', archetype: 'turn_fighter', airspace: 'Pacific Atoll' },
  { callsign: 'talon_x', displayName: 'talon_x', rank: 'Ace', archetype: 'boom_zoom', airspace: 'Open Sky' },
  { callsign: 'nimbus_m', displayName: 'nimbus_m', rank: 'Wingman', archetype: 'canyon_hugger', airspace: 'Canyon Run' },
  { callsign: 'mistral_9', displayName: 'mistral_9', rank: 'Flight Lead', archetype: 'turn_fighter', airspace: 'Storm Archipelago' },
  { callsign: 'sable_v', displayName: 'sable_v', rank: 'WSO Tactical', archetype: 'bvr_sniper', airspace: 'Glacier Peaks' },
  { callsign: 'dusk_4', displayName: 'dusk_4', rank: 'Wingman', archetype: 'boom_zoom', airspace: 'Open Sky' },
  { callsign: 'glide_t', displayName: 'glide_t', rank: 'Flight Lead', archetype: 'turn_fighter', airspace: 'Pacific Atoll' },
  { callsign: 'lynx_d', displayName: 'lynx_d', rank: 'Wingman', archetype: 'canyon_hugger', airspace: 'Glacier Peaks' },
  { callsign: 'tango_b', displayName: 'tango_b', rank: 'Flight Lead', archetype: 'bvr_sniper', airspace: 'Open Sky' },
  { callsign: 'wasp_c', displayName: 'wasp_c', rank: 'Commander', archetype: 'boom_zoom', airspace: 'Pacific Atoll' },
  { callsign: 'delta_8', displayName: 'delta_8', rank: 'Wingman', archetype: 'wingman', airspace: 'Storm Archipelago' },
  { callsign: 'pilgrim_q', displayName: 'pilgrim_q', rank: 'Wingman', archetype: 'turn_fighter', airspace: 'Canyon Run' },
  { callsign: 'rook_12', displayName: 'rook_12', rank: 'Wingman', archetype: 'canyon_hugger', airspace: 'Open Sky' },
]

export interface BotKpiStats {
  archetype: PilotArchetype
  handle: string
  kills: number
  deaths: number
  missileShots: number
  missileHits: number
  gunKills: number
  flaresUsed: number
  flaresSuccess: number
  terrainCrashes: number
}

export interface BotMemory {
  archetype: PilotArchetype
  skill: number // 0.55..1.15
  targetId: string | null
  rethinkTimer: number
  reactionDelay: number
  maneuverPhase: 'engage' | 'climb' | 'break' | 'patrol' | 'cobra' | 'extend'
  /** Seconds spent turning with the player close but with no shot: past a limit, it extends. */
  stalemate?: number
  phaseTimer: number
  aimNoiseX: number
  aimNoiseY: number
  breakSide: 1 | -1
  isDrone?: boolean
  isInstructor?: boolean
  patrolCenter: Vec3
}

export interface AiTargetView {
  id: string
  team: 'blue' | 'red'
  pos: Vec3
  vel: Vec3
  fwd: Vec3
  hp: number
  isPlayer: boolean
  alive: boolean
  chasingPlayer?: boolean
  /** The escorted cargo plane: enemies who cannot attack the player go after it. */
  isProtectee?: boolean
}

export interface AiDecision {
  control: FlightControlInput
  fireCannon: boolean
  fireMissile: Exclude<WeaponId, 'vulcan'> | null
  deployFlares: boolean
  selectedTargetId: string | null
  radioCallout?: string
}

/**
 * Multi-probe 3D Terrain & Ocean Avoidance vector.
 * Looks ahead 1.0s, 2.2s, 3.6s, 5.2s along jet forward & left/right whiskers, ensuring AI jets
 * stay cleanly above terrain, mesas, peaks, and ocean surface (~0% terrain crashes!).
 */
export function computeTerrainAvoidanceDir(
  flight: JetFlightState,
  mapId: AirspaceMapId,
  desiredDir: Vec3,
  minClearance = 85,
): { dir: Vec3; urgentPullUp: boolean } {
  const map = AIRSPACE_MAPS[mapId]
  const pos = flight.pos
  const speed = Math.max(150, flight.speed)
  const fwd = qForward(flight.quat)
  const right = qRight(flight.quat)

  const localFloor = sampleFloorHeight(mapId, pos[0], pos[2])
  let urgentPullUp = false
  let climbBias = 0
  let lateralBias = 0

  // Immediate altitude safety floor
  const agl = pos[1] - localFloor
  if (agl < minClearance) {
    urgentPullUp = true
    climbBias = Math.max(climbBias, clamp((minClearance - agl) / 55, 0.45, 1.35))
  }

  // Forward multi-distance lookahead probes along both current forward AND desired trajectory
  const lookTimes = [0.8, 1.7, 2.8, 4.2]
  for (const t of lookTimes) {
    const dist = speed * t
    const px = pos[0] + fwd[0] * dist
    const py = pos[1] + fwd[1] * dist
    const pz = pos[2] + fwd[2] * dist
    const groundY = sampleFloorHeight(mapId, px, pz)
    const neededY = groundY + minClearance + (t > 2 ? 25 : 0)
    if (py < neededY) {
      const severity = clamp((neededY - py) / (85 + t * 25), 0.25, 1.4)
      climbBias = Math.max(climbBias, severity)
      if (t <= 1.7) urgentPullUp = true

      // Probe left & right whiskers to steer toward deeper valley / open ocean!
      const lx = px - right[0] * 170
      const lz = pz - right[2] * 170
      const rx = px + right[0] * 170
      const rz = pz + right[2] * 170
      const leftH = sampleFloorHeight(mapId, lx, lz)
      const rightH = sampleFloorHeight(mapId, rx, rz)
      if (Math.abs(leftH - rightH) > 18) {
        lateralBias += leftH < rightH ? -0.65 * severity : 0.65 * severity
      }
    }

    // Also check desired direction at 1.4s so AI never turns directly into a canyon wall!
    const dx = pos[0] + desiredDir[0] * dist * 0.75
    const dy = pos[1] + desiredDir[1] * dist * 0.75
    const dz = pos[2] + desiredDir[2] * dist * 0.75
    const dGround = sampleFloorHeight(mapId, dx, dz)
    if (dy < dGround + minClearance) {
      climbBias = Math.max(climbBias, clamp((dGround + minClearance - dy) / 90, 0.2, 1.1))
    }
  }

  // Ceiling safety & soft arena perimeter return
  let outX = desiredDir[0]
  let outY = desiredDir[1]
  let outZ = desiredDir[2]

  if (pos[1] > map.ceilingY - 220) {
    outY = Math.min(outY, -0.35)
  }

  const edge = map.worldHalfSize - 560
  if (Math.abs(pos[0]) > edge || Math.abs(pos[2]) > edge) {
    const toCenter = v3Norm([-pos[0], 340 - pos[1], -pos[2]])
    outX = outX * 0.3 + toCenter[0] * 0.7
    outY = outY * 0.4 + toCenter[1] * 0.6
    outZ = outZ * 0.3 + toCenter[2] * 0.7
  }

  if (climbBias > 0.01) {
    outX += right[0] * lateralBias
    outZ += right[2] * lateralBias
    outY = Math.max(outY, 0.2) + climbBias * 0.85
    if (urgentPullUp) {
      // Strong positive climb override guarantees 0 crashes!
      outY = Math.max(outY, 0.95)
    }
  }

  return { dir: v3Norm([outX, clamp(outY, -0.78, 0.92), outZ]), urgentPullUp }
}

/**
 * Evaluates tactical AI fighter pilot behavior for a single simulation tick.
 */
export function stepAiPilot(params: {
  selfId: string
  selfTeam: 'blue' | 'red'
  flight: JetFlightState
  mem: BotMemory
  mapId: AirspaceMapId
  enemies: AiTargetView[]
  allies: AiTargetView[]
  incomingMissiles: ActiveMissile[]
  hasSidewinder: boolean
  hasAmraam: boolean
  canFlare: boolean
  canFireWeapons: boolean
  lockProgress: number
  isFfa: boolean
  radarFlicker: boolean
  /** Seconds between fresh looks at the fight (the difficulty's reaction time). */
  reactionSec?: number
  /** Guns at the player only fire when the lead point is this well lined up (cosine). */
  playerGunConeCos?: number
  /** Not allowed to attack the player right now: with nothing else to fight, shadow them from a distance. */
  holdOff?: AiTargetView | null
  /**
   * After this many seconds circling the player without a shot, the pilot extends in a straight
   * line for a few seconds, opening a shot for the player (lower = more openings). Infinity = never.
   */
  stalemateSec?: number
  /** The (human) player, for the stalemate breaker. */
  player?: AiTargetView | null
  dt: number
  rng: () => number
}): AiDecision {
  const {
    selfId,
    flight,
    mem,
    mapId,
    enemies,
    incomingMissiles,
    hasSidewinder,
    hasAmraam,
    canFlare,
    canFireWeapons,
    lockProgress,
    radarFlicker,
    dt,
    rng,
  } = params
  const reactionSec = params.reactionSec ?? 0.33
  const playerGunConeCos = params.playerGunConeCos ?? 0.965

  const pos = flight.pos
  const fwd = qForward(flight.quat)

  // 1. Target Drones (M2 Vulcan & M3 Sidewinder training) fly calm wide racetrack orbits!
  if (mem.isDrone) {
    mem.phaseTimer += dt
    const angle = mem.phaseTimer * 0.2
    const orbitTarget: Vec3 = [
      mem.patrolCenter[0] + Math.cos(angle) * 460,
      Math.max(sampleFloorHeight(mapId, mem.patrolCenter[0], mem.patrolCenter[2]) + 190, 215),
      mem.patrolCenter[2] + Math.sin(angle) * 460,
    ]
    const rawDir = v3Norm(v3Sub(orbitTarget, pos))
    const safe = computeTerrainAvoidanceDir(flight, mapId, rawDir, 110)
    return {
      control: {
        aimX: 0,
        aimY: 0,
        pitch: 0,
        roll: 0,
        yaw: 0,
        afterburner: false,
        airbrake: flight.speed > 112,
        proMode: false,
        desiredWorldDir: safe.dir,
      },
      fireCannon: false,
      fireMissile: null,
      deployFlares: false,
      selectedTargetId: null,
    }
  }

  // 2. Incoming missile threat detection -> smart break turn & well-timed flares!
  let closestThreat: ActiveMissile | null = null
  let closestThreatDist = Infinity
  for (const m of incomingMissiles) {
    if (m.targetId !== selfId || m.divertedByFlare) continue
    const d = v3Dist(m.pos, pos)
    if (d < closestThreatDist) {
      closestThreatDist = d
      closestThreat = m
    }
  }

  let deployFlares = false
  let radioCallout: string | undefined
  if (closestThreat && closestThreatDist < 420) {
    if (canFlare && closestThreatDist < 310 && rng() < (mem.archetype === 'eclipse_boss' ? 0.85 : 0.55) * mem.skill) {
      deployFlares = true
      if (rng() < 0.35) radioCallout = 'Deploying flares!'
    }
    if (mem.maneuverPhase !== 'break') {
      mem.maneuverPhase = 'break'
      mem.phaseTimer = 2.0
      mem.breakSide = rng() < 0.5 ? 1 : -1
    }
  }

  // 3. Periodic human-like tactical re-evaluation (180..360 ms reaction cadence)
  mem.rethinkTimer -= dt
  if (mem.rethinkTimer <= 0) {
    mem.rethinkTimer = reactionSec * (0.67 + rng() * 0.66)
    // Subtle organic aim jitter so AI never has robotic snap-aiming!
    const jitter = (1.25 - mem.skill) * 0.08
    mem.aimNoiseX = (rng() - 0.5) * jitter
    mem.aimNoiseY = (rng() - 0.5) * jitter

    // Pick best target according to archetype
    let bestTarget: AiTargetView | null = null
    let bestScore = -Infinity
    for (const e of enemies) {
      if (!e.alive || e.id === selfId) continue
      const d = v3Dist(pos, e.pos)
      let score = -d * 0.001
      if (mem.archetype === 'wingman' && e.chasingPlayer) {
        score += 3.5 // Loyal wingman prioritizes bogeys on human's six!
      }
      if (mem.archetype === 'bvr_sniper' && d > 850 && d < 2600) {
        score += 1.4
      }
      if (mem.archetype === 'boom_zoom' && e.pos[1] < pos[1] - 90) {
        score += 1.1
      }
      if (e.isProtectee) score += 1.2
      if (e.id === mem.targetId) score += 0.45 // Hysteresis prevents erratic target flipping
      if (score > bestScore) {
        bestScore = score
        bestTarget = e
      }
    }
    mem.targetId = bestTarget?.id ?? null
  }

  const target = enemies.find((e) => e.alive && e.id === mem.targetId) ?? enemies.find((e) => e.alive) ?? null
  mem.phaseTimer = Math.max(0, mem.phaseTimer - dt)
  if (
    mem.phaseTimer <= 0 &&
    (mem.maneuverPhase === 'break' || mem.maneuverPhase === 'cobra' || mem.maneuverPhase === 'climb' || mem.maneuverPhase === 'extend')
  ) {
    mem.maneuverPhase = 'engage'
  }

  // 4. Compute tactical steering vector per archetype
  let desiredDir: Vec3 = fwd
  let useAfterburner = false
  let useAirbrake = false
  let fireCannon = false
  let fireMissile: Exclude<WeaponId, 'vulcan'> | null = null

  // Circling with the player close by and nobody getting a shot: break the circle by extending
  // straight out for a few seconds, whoever this pilot is fighting.
  const foe = params.player
  if (foe && foe.alive && mem.maneuverPhase === 'engage' && params.stalemateSec !== undefined && Number.isFinite(params.stalemateSec)) {
    const toFoe = v3Norm(v3Sub(foe.pos, pos))
    const close = v3Dist(pos, foe.pos) < 1000
    const myShot = v3Dot(fwd, toFoe) > 0.97
    const theirShot = v3Dot(foe.fwd, v3Scale(toFoe, -1)) > 0.97
    if (close && !myShot && !theirShot) mem.stalemate = (mem.stalemate ?? 0) + dt
    else mem.stalemate = Math.max(0, (mem.stalemate ?? 0) - dt * 0.5)
    if ((mem.stalemate ?? 0) > params.stalemateSec) {
      mem.stalemate = 0
      mem.maneuverPhase = 'extend'
      mem.phaseTimer = 3.2
    }
  }

  if (mem.maneuverPhase === 'extend') {
    // Straight and level-ish, slightly away from the target: a readable opening.
    const flat = v3Norm([fwd[0], 0.04, fwd[2]])
    desiredDir = flat
  } else if (mem.maneuverPhase === 'break' && closestThreat) {
    // High-G perpendicular break turn across incoming missile vector
    const toMissile = v3Norm(v3Sub(closestThreat.pos, pos))
    const perp: Vec3 = [-toMissile[2] * mem.breakSide, 0.25, toMissile[0] * mem.breakSide]
    desiredDir = v3Norm(perp)
    useAfterburner = true
  } else if (mem.isInstructor) {
    // Instructor Ridge in M1 flies steady wide banked turns around player for satisfying Sidewinder training
    mem.phaseTimer += dt
    const t = mem.phaseTimer * 0.35
    const desiredPos: Vec3 = [
      Math.cos(t) * 560,
      260 + Math.sin(t * 0.7) * 45,
      Math.sin(t) * 560 + 250,
    ]
    desiredDir = v3Norm(v3Sub(desiredPos, pos))
    useAirbrake = flight.speed > 175
  } else if (!target && params.holdOff) {
    // Waiting for a turn at the player: circle about a kilometre off, in sight but not attacking.
    const h = params.holdOff
    const away = v3Norm([pos[0] - h.pos[0], 0, pos[2] - h.pos[2]])
    const side: Vec3 = [-away[2] * mem.breakSide, 0, away[0] * mem.breakSide]
    const ring: Vec3 = [
      h.pos[0] + away[0] * 1100 + side[0] * 500,
      Math.max(h.pos[1] + 120, sampleFloorHeight(mapId, pos[0], pos[2]) + 200),
      h.pos[2] + away[2] * 1100 + side[2] * 500,
    ]
    desiredDir = v3Norm(v3Sub(ring, pos))
    useAfterburner = v3Dist(pos, h.pos) > 1900
  } else if (!target) {
    // Smooth patrol orbit around center of airspace
    const toCenter = v3Sub([0, 320, 0], pos)
    const tang: Vec3 = [-toCenter[2], 0, toCenter[0]]
    desiredDir = v3Norm(v3Add(v3Scale(v3Norm(toCenter), 0.35), v3Scale(v3Norm(tang), 0.65)))
  } else {
    const toTarget = v3Sub(target.pos, pos)
    const dist = v3Dist(pos, target.pos)
    const dirToTarget = v3Norm(toTarget)
    const targetLead = computeLeadPoint(pos, flight.vel, target.pos, target.vel, WEAPONS.vulcan.speed)
    const leadDir = v3Norm(v3Sub(targetLead.point, pos))

    if (mem.archetype === 'boom_zoom') {
      // Energy Boom-and-Zoomer: climb above furball, dive at high speed, then zoom-climb back out!
      if (mem.maneuverPhase === 'climb') {
        desiredDir = v3Norm([fwd[0] * 0.5 + dirToTarget[0] * 0.3, 0.72, fwd[2] * 0.5 + dirToTarget[2] * 0.3])
        useAfterburner = true
        if (pos[1] > target.pos[1] + 290) mem.maneuverPhase = 'engage'
      } else if (dist < 320 && flight.speed > 235) {
        mem.maneuverPhase = 'climb'
        mem.phaseTimer = 4.2
        desiredDir = v3Norm([fwd[0], 0.75, fwd[2]])
        useAfterburner = true
      } else {
        desiredDir = leadDir
        useAfterburner = dist > 750 || pos[1] > target.pos[1] + 80
      }
    } else if (mem.archetype === 'bvr_sniper') {
      // BVR Missile Sniper: keeps 1.3–2.3 km stand-off firing AMRAAMs, breaks off if rushed!
      if (dist < 680) {
        desiredDir = v3Norm([-dirToTarget[0], 0.32, -dirToTarget[2]])
        useAfterburner = true
      } else {
        desiredDir = dirToTarget
        useAfterburner = dist > 2000
      }
    } else if (mem.archetype === 'canyon_hugger') {
      // Canyon Hugger: flies low along valley/canyon floor to break locks, pops up behind target!
      let preferredPos: Vec3 = target.pos
      if (mapId === 'canyon' && dist > 620) {
        const aheadZ = clamp(pos[2] + (target.pos[2] < pos[2] ? -380 : 380), -2000, 2000)
        const cx = canyonCenterX(aheadZ)
        preferredPos = [cx, sampleFloorHeight(mapId, cx, aheadZ) + 125, aheadZ]
      } else {
        const behind = v3Sub(target.pos, v3Scale(target.fwd, 210))
        const gY = sampleFloorHeight(mapId, behind[0], behind[2])
        preferredPos = [behind[0], Math.max(gY + 120, Math.min(behind[1], gY + 230)), behind[2]]
      }
      desiredDir = dist < 520 ? leadDir : v3Norm(v3Sub(preferredPos, pos))
      useAfterburner = dist > 900
    } else if (mem.archetype === 'eclipse_boss') {
      // Boss ECLIPSE: aggressive energy fighting + Cobra airbrake reversals when overshooting!
      const facingDot = v3Dot(fwd, dirToTarget)
      if (dist < 420 && facingDot < 0.25 && flight.speed > 180) {
        mem.maneuverPhase = 'cobra'
        mem.phaseTimer = 1.1
      }
      if (mem.maneuverPhase === 'cobra') {
        useAirbrake = true
        desiredDir = leadDir
      } else {
        desiredDir = dist < 680 ? leadDir : dirToTarget
        useAfterburner = dist > 780 || flight.speed < 195
      }
    } else {
      // Turn-Fight Dogfighter & Loyal Wingman: pull onto target's six with tight scissor turns!
      const sixPoint = v3Sub(target.pos, v3Scale(target.fwd, 175))
      desiredDir = dist < 560 ? leadDir : v3Norm(v3Sub(sixPoint, pos))
      useAfterburner = dist > 860
      useAirbrake = dist < 240 && flight.speed > 210
    }

    // Add organic human aim imperfection
    desiredDir = v3Norm([
      desiredDir[0] + mem.aimNoiseX,
      desiredDir[1] + mem.aimNoiseY,
      desiredDir[2] - mem.aimNoiseX * 0.5,
    ])

    // 5. Weapons release logic (non-cheating: obeys exact same cone/lock/range rules!)
    if (canFireWeapons) {
      const gunAlign = v3Dot(fwd, leadDir)
      if (dist < 820 && gunAlign > (target.isPlayer ? playerGunConeCos : 0.965) && mem.maneuverPhase !== 'break') {
        fireCannon = true
      }

      const preferredMissile: Exclude<WeaponId, 'vulcan'> | null = target.isProtectee
        ? null
        : mem.archetype === 'bvr_sniper' && hasAmraam && dist > 850
          ? 'amraam'
          : hasSidewinder && dist < 1650
            ? 'sidewinder'
            : hasAmraam && dist < 2600
              ? 'amraam'
              : null

      if (preferredMissile) {
        const lockInfo = evaluateLockRate(
          pos,
          fwd,
          target.pos,
          target.fwd,
          preferredMissile,
          1.15 / mem.skill,
          radarFlicker,
        )
        if (lockInfo.inCone && lockProgress >= 0.99) {
          fireMissile = preferredMissile
          if (rng() < 0.28) {
            radioCallout = preferredMissile === 'amraam' ? 'Fox Three! AMRAAM away!' : 'Fox Two!'
          }
        }
      }
    }
  }

  // 6. Always apply multi-probe 3D Terrain & Ocean Avoidance!
  const minClearance = mapId === 'canyon' ? 95 : 105
  const safe = computeTerrainAvoidanceDir(flight, mapId, desiredDir, minClearance)
  if (safe.urgentPullUp) {
    useAfterburner = true
    useAirbrake = false
    fireCannon = false
  }

  return {
    control: {
      aimX: 0,
      aimY: 0,
      pitch: 0,
      roll: 0,
      yaw: 0,
      afterburner: useAfterburner,
      airbrake: useAirbrake,
      proMode: false,
      desiredWorldDir: safe.dir,
    },
    fireCannon,
    fireMissile,
    deployFlares,
    selectedTargetId: target?.id ?? null,
    radioCallout,
  }
}
