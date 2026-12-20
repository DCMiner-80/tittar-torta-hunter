// Aviation Arsenal: M61A2 Vulcan 20mm Cannon, AIM-9X Sidewinder, AIM-120 AMRAAM,
// AGM-88 Precision Strike, and Countermeasure Flares/Chaff!

import { clamp, DEG2RAD, v3Add, v3Dist, v3Dot, v3Len, v3Norm, v3Scale, v3Sub, type Vec3 } from './math'
import type { WeaponId } from './progression'

export interface WeaponSpec {
  id: WeaponId
  name: string
  shortName: string
  keyHint: string
  category: 'gun' | 'ir_missile' | 'radar_missile' | 'ground_missile'
  damage: number
  speed: number // m/s
  range: number // m
  lockConeDeg: number
  baseLockTime: number // seconds
  turnRate: number // rad/s for guided munitions
  cooldown: number // seconds between shots
  splashRadius: number
  flareSusceptibility: number // 0..1 chance to divert to nearby flare/chaff
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  vulcan: {
    id: 'vulcan',
    name: 'M61A2 Vulcan 20mm',
    shortName: 'Vulcan',
    keyHint: '1',
    category: 'gun',
    damage: 16,
    speed: 920,
    range: 1200,
    lockConeDeg: 22,
    baseLockTime: 0,
    turnRate: 0,
    cooldown: 0.085,
    splashRadius: 7,
    flareSusceptibility: 0,
  },
  sidewinder: {
    id: 'sidewinder',
    name: 'AIM-9X Sidewinder',
    shortName: 'Sidewinder',
    keyHint: '2',
    category: 'ir_missile',
    damage: 72,
    speed: 460,
    range: 1950,
    lockConeDeg: 28,
    baseLockTime: 0.85,
    turnRate: 3.4,
    cooldown: 1.25,
    splashRadius: 24,
    flareSusceptibility: 0.88,
  },
  amraam: {
    id: 'amraam',
    name: 'AIM-120 AMRAAM',
    shortName: 'AMRAAM',
    keyHint: '3',
    category: 'radar_missile',
    damage: 78,
    speed: 650,
    range: 3100,
    lockConeDeg: 17,
    baseLockTime: 1.35,
    turnRate: 2.35,
    cooldown: 2.0,
    splashRadius: 22,
    flareSusceptibility: 0.42, // Better defeated by canyon terrain masking + chaff/notching!
  },
  agm88: {
    id: 'agm88',
    name: 'AGM-88 Precision Strike',
    shortName: 'AGM-88',
    keyHint: '4',
    category: 'ground_missile',
    damage: 115,
    speed: 440,
    range: 2600,
    lockConeDeg: 26,
    baseLockTime: 0.9,
    turnRate: 2.2,
    cooldown: 1.8,
    splashRadius: 34,
    flareSusceptibility: 0,
  },
}

export interface CannonRound {
  id: number
  ownerId: string
  team: 'blue' | 'red'
  pos: Vec3
  prevPos: Vec3
  vel: Vec3
  life: number
  damage: number
}

export interface ActiveMissile {
  id: number
  ownerId: string
  team: 'blue' | 'red'
  weapon: Exclude<WeaponId, 'vulcan'>
  targetId: string | null
  targetIsGround: boolean
  pos: Vec3
  vel: Vec3
  dir: Vec3
  speed: number
  life: number
  maxLife: number
  divertedByFlare: boolean
  flareTargetPos: Vec3 | null
  nearEvadeChecked: boolean
  isTrainingMissile?: boolean
}

export interface ActiveFlare {
  id: number
  ownerId: string
  team: 'blue' | 'red'
  pos: Vec3
  vel: Vec3
  life: number
  maxLife: number
}

export interface ExplosionFx {
  id: number
  pos: Vec3
  radius: number
  age: number
  duration: number
  kind: 'jet' | 'hit' | 'bunker' | 'sonic'
}

/**
 * Evaluates missile lock rate multiplier:
 * - AIM-9X Sidewinder locks 45% faster from rear-aspect (hot exhaust!)
 * - Returns 0 if outside lock cone or beyond weapon range.
 */
export function evaluateLockRate(
  shooterPos: Vec3,
  shooterFwd: Vec3,
  targetPos: Vec3,
  targetFwd: Vec3,
  weapon: WeaponId,
  lockTimeScale: number,
  radarFlicker = false,
): { inCone: boolean; ratePerSec: number; aspectDot: number; distance: number } {
  const spec = WEAPONS[weapon]
  if (spec.category === 'gun') return { inCone: false, ratePerSec: 0, aspectDot: 0, distance: 0 }

  const toTarget = v3Sub(targetPos, shooterPos)
  const distance = v3Len(toTarget)
  if (distance < 35 || distance > spec.range) {
    return { inCone: false, ratePerSec: 0, aspectDot: 0, distance }
  }

  const dir = v3Scale(toTarget, 1 / distance)
  const cosAngle = v3Dot(shooterFwd, dir)
  const minCos = Math.cos(spec.lockConeDeg * DEG2RAD)
  if (cosAngle < minCos) {
    return { inCone: false, ratePerSec: 0, aspectDot: 0, distance }
  }

  // Rear aspect: shooter's line-of-sight aligns with target's forward vector (chasing tailpipe!)
  const aspectDot = v3Dot(dir, targetFwd)
  let mult = 1.0
  if (spec.category === 'ir_missile') {
    mult = aspectDot > 0.35 ? 1.45 : aspectDot < -0.35 ? 0.78 : 1.05
  } else if (spec.category === 'radar_missile' && radarFlicker) {
    mult = 0.55 // Thunderheads degrade radar lock!
  }

  // Center-of-cone bonus makes keeping target centered feel super rewarding
  const centerBonus = clamp((cosAngle - minCos) / (1 - minCos), 0, 1) * 0.35 + 0.85
  const effectiveTime = Math.max(0.35, spec.baseLockTime * lockTimeScale)
  return {
    inCone: true,
    ratePerSec: (mult * centerBonus) / effectiveTime,
    aspectDot,
    distance,
  }
}

/**
 * Updates a homing missile one physics step (dt) with proportional-style turn limiting,
 * flare diversion check, and canyon terrain occlusion check for radar missiles.
 */
export function stepMissile(
  m: ActiveMissile,
  dt: number,
  targetPos: Vec3 | null,
  targetVel: Vec3 | null,
  flares: ActiveFlare[],
  terrainOccluded: boolean,
  rng: () => number,
): void {
  const spec = WEAPONS[m.weapon]
  m.life += dt

  // Radar missiles lose lock if target ducks behind canyon walls!
  if (!m.divertedByFlare && spec.category === 'radar_missile' && terrainOccluded) {
    m.targetId = null
  }

  // Check countermeasure flare/chaff diversion within 260m of missile
  if (!m.divertedByFlare && m.targetId && spec.flareSusceptibility > 0) {
    for (const f of flares) {
      if (f.ownerId === m.ownerId) continue
      const d = v3Dist(m.pos, f.pos)
      if (d < 260) {
        // Per-second capture hazard converted to step probability, boosted when close
        const proximityBoost = d < 120 ? 2.4 : 1.0
        const pStep = 1 - Math.exp(-spec.flareSusceptibility * 5.2 * proximityBoost * dt)
        if (rng() < pStep) {
          m.divertedByFlare = true
          m.targetId = null
          m.flareTargetPos = [...f.pos]
          break
        }
      }
    }
  }

  let aimPoint: Vec3 | null = null
  if (m.divertedByFlare && m.flareTargetPos) {
    aimPoint = m.flareTargetPos
  } else if (targetPos) {
    const d = v3Dist(m.pos, targetPos)
    const leadT = clamp(d / Math.max(180, m.speed), 0.02, 1.4)
    aimPoint = targetVel ? v3Add(targetPos, v3Scale(targetVel, leadT * 0.72)) : targetPos
  }

  if (aimPoint) {
    const desired = v3Norm(v3Sub(aimPoint, m.pos))
    const dot = clamp(v3Dot(m.dir, desired), -1, 1)
    const angle = Math.acos(dot)
    const maxTurn = spec.turnRate * dt
    if (angle > 1e-4) {
      const frac = Math.min(1, maxTurn / angle)
      m.dir = v3Norm([
        m.dir[0] + (desired[0] - m.dir[0]) * frac,
        m.dir[1] + (desired[1] - m.dir[1]) * frac,
        m.dir[2] + (desired[2] - m.dir[2]) * frac,
      ])
    }
    // Seeker gimbal break: if target slips past 85 degrees off nose, lose lock!
    if (!m.divertedByFlare && dot < 0.08 && m.life > 0.6) {
      m.targetId = null
    }
  }

  // Smooth acceleration up to cruise speed
  m.speed = Math.min(spec.speed, m.speed + 260 * dt)
  m.vel = v3Scale(m.dir, m.speed)
  m.pos = v3Add(m.pos, v3Scale(m.vel, dt))
}
