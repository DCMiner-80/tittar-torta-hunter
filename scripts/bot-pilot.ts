// Headless bot pilot: flies the player's jet through a campaign mission with the same inputs a
// person has (mouse/stick deflection, trigger, missile, flares, burner), never the AI's direct
// steering. Two styles: a sloppy novice and a competent pilot. Used by scripts/campaign-bench.ts
// and the campaign tests to measure how hard each mission is.

import type { FlightControlInput } from '../src/engine/flight'
import { clamp, computeLeadPoint, qForward, v3Dist, v3Dot, v3Norm, v3Sub, type Vec3 } from '../src/engine/math'
import { sampleFloorHeight } from '../src/engine/maps'
import type { SkyRaptorSim } from '../src/engine/sim'
import { WEAPONS } from '../src/engine/weapons'

export type BotStyle = 'novice' | 'competent'

interface StyleParams {
  /** Seconds between fresh looks at the situation (sample and hold in between). */
  thinkEvery: number
  /** Stick gain per radian of error. */
  gain: number
  /** Random stick wobble added on every look. */
  noise: number
  /** Gun: fire when the lead point is within this many degrees and this close. */
  gunConeDeg: number
  gunRange: number
  /** Chance to notice a missile warning on a given look, and how close it must be. */
  flareChance: number
  flareDist: number
  /** Keeps at least this height above ground unless attacking something on the ground. */
  minAgl: number
  /** Seconds of random flailing every so often (0 = never). */
  panicEvery: number
  /** Seconds between hearing the lock tone and pulling the trigger. */
  missileDelay: number
}

const STYLES: Record<BotStyle, StyleParams> = {
  novice: {
    missileDelay: 0.6,
    thinkEvery: 0.38,
    gain: 2.6,
    noise: 0.28,
    gunConeDeg: 9,
    gunRange: 950,
    flareChance: 0.55,
    flareDist: 520,
    minAgl: 0,
    panicEvery: 18,
  },
  competent: {
    thinkEvery: 0.16,
    gain: 2.2,
    noise: 0.1,
    gunConeDeg: 8,
    gunRange: 850,
    flareChance: 0.85,
    flareDist: 650,
    minAgl: 110,
    panicEvery: 0,
    missileDelay: 0.35,
  },
}

export interface BotGoal {
  pos: Vec3
  vel?: Vec3
  kind: 'fly' | 'air' | 'ground'
  id?: string
}

/** Where the mission wants the player next: what the HUD's objective arrow points at. */
export function pickGoal(sim: SkyRaptorSim): BotGoal | null {
  const t = sim.getObjectiveTarget()
  if (!t) return null
  return { pos: t.pos, vel: t.vel, kind: t.kind === 'protect' ? 'fly' : t.kind, id: t.id }
}

export class BotPilot {
  private st: StyleParams
  private rng: () => number
  private thinkTimer = 0
  private aimX = 0
  private aimY = 0
  private wobbleX = 0
  private wobbleY = 0
  private burner = false
  private airbrake = false
  private panicTimer = 0
  private panicClock = 0
  private flareCooldown = 0
  private pendingFlare = -1
  /** Too close and off-angle on a ground target: fly out, then come back for another pass. */
  private extending = false
  private lockHeld = 0
  private lastHp = Infinity
  private hurtTimer = 0
  private defendRoll = false

  constructor(
    readonly style: BotStyle,
    seed: number,
    /** Fly with assisted flight on (the game's default) or the Standard model. */
    readonly assisted = true,
  ) {
    this.st = STYLES[style]
    let s = seed >>> 0 || 1
    this.rng = () => {
      s = (s + 0x6d2b79f5) >>> 0
      let t = Math.imul(s ^ (s >>> 15), 1 | s)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    this.panicClock = this.st.panicEvery * (0.5 + this.rng())
  }

  /** One frame of inputs for the player's jet. */
  act(
    sim: SkyRaptorSim,
    dt: number,
  ): { control: FlightControlInput; fireCannon: boolean; fireMissile: boolean; deployFlares: boolean } {
    const p = sim.getPlayer()
    const idle: FlightControlInput = {
      aimX: 0,
      aimY: 0,
      pitch: 0,
      roll: 0,
      yaw: 0,
      afterburner: false,
      airbrake: false,
      proMode: false,
    }
    if (!p || !p.alive) return { control: idle, fireCannon: false, fireMissile: false, deployFlares: false }

    const st = this.st
    const pos = p.flight.pos
    const fwd = qForward(p.flight.quat)
    let goal = pickGoal(sim)
    // Someone on your tail comes first: a competent pilot turns to fight an attacker sitting behind
    // them; a novice only does once the hits start landing, and not always.
    this.hurtTimer = p.hp < this.lastHp - 0.5 ? 2 : Math.max(0, this.hurtTimer - dt)
    this.lastHp = p.hp
    const defend = this.style === 'competent' || (this.hurtTimer > 0 && this.defendRoll)
    if (this.thinkTimer <= 0) this.defendRoll = this.rng() < 0.5
    if (defend) {
      let threat: (typeof sim.jets)[number] | null = null
      let threatD = 600
      for (const j of sim.jets) {
        if (!j.alive || j.team === p.team || j.lockTargetId !== p.id || j.role === 'bomber') continue
        const d = v3Dist(j.flight.pos, pos)
        // Only one sitting behind (in the rear half), where it can actually shoot.
        if (this.style === 'competent' && v3Dot(fwd, v3Norm(v3Sub(j.flight.pos, pos))) > 0) continue
        if (d < threatD) {
          threatD = d
          threat = j
        }
      }
      if (threat) goal = { pos: threat.flight.pos, vel: threat.flight.vel, kind: 'air', id: threat.id }
    }
    const avail = sim.getAvailableWeaponsForPlayer()

    // Weapon choice: strike missiles for ground targets, Sidewinders for jets.
    if (goal?.kind === 'ground' && avail.includes('agm88') && p.selectedWeapon !== 'agm88') sim.selectPlayerWeapon('agm88')
    if (goal?.kind === 'air' && p.selectedWeapon === 'agm88' && avail.includes('sidewinder')) sim.selectPlayerWeapon('sidewinder')

    // Missile warning: flares (if noticed) plus a hard turn and burner.
    let threatDist = Infinity
    let threatPos: Vec3 | null = null
    for (const m of sim.missiles) {
      if (m.targetId !== p.id || m.divertedByFlare) continue
      const d = v3Dist(m.pos, pos)
      if (d < threatDist) {
        threatDist = d
        threatPos = m.pos
      }
    }
    let deployFlares = false
    this.flareCooldown = Math.max(0, this.flareCooldown - dt)
    if (this.pendingFlare >= 0) {
      this.pendingFlare -= dt
      if (this.pendingFlare < 0) deployFlares = true
    }

    this.thinkTimer -= dt
    this.panicClock -= dt
    if (st.panicEvery > 0 && this.panicClock <= 0) {
      this.panicClock = st.panicEvery * (0.6 + this.rng() * 0.8)
      this.panicTimer = 0.8 + this.rng() * 0.8
    }
    this.panicTimer = Math.max(0, this.panicTimer - dt)

    if (this.thinkTimer <= 0) {
      this.thinkTimer = st.thinkEvery * (0.75 + this.rng() * 0.5)
      this.wobbleX = (this.rng() - 0.5) * 2 * st.noise
      this.wobbleY = (this.rng() - 0.5) * 2 * st.noise

      if (threatPos && threatDist < st.flareDist && this.flareCooldown <= 0 && this.rng() < st.flareChance) {
        this.pendingFlare = this.style === 'novice' ? 0.2 + this.rng() * 0.5 : 0.05
        this.flareCooldown = 1.6
      }

      let dir: Vec3 = fwd
      if (threatPos && threatDist < 900 && this.style === 'competent') {
        // Beam the missile: turn across its path.
        const toM = v3Norm(v3Sub(threatPos, pos))
        dir = v3Norm([-toM[2], 0.15, toM[0]])
      } else if (goal && this.extending) {
        const away = v3Norm([pos[0] - goal.pos[0], 0, pos[2] - goal.pos[2]])
        dir = v3Norm([away[0], 0.12, away[2]])
      } else if (goal) {
        let aimPoint = goal.pos
        if (goal.kind === 'air' && goal.vel) {
          const lead = computeLeadPoint(pos, p.flight.vel, goal.pos, goal.vel, WEAPONS.vulcan.speed)
          if (v3Dist(goal.pos, pos) < 1400) aimPoint = lead.point
        }
        dir = v3Norm(v3Sub(aimPoint, pos))
      }

      // A careful pilot keeps some height unless diving on a ground target.
      const floor = sampleFloorHeight(sim.mapId, pos[0], pos[2])
      if (st.minAgl > 0 && goal?.kind !== 'ground' && pos[1] - floor < st.minAgl) {
        dir = v3Norm([dir[0], Math.max(dir[1], 0.35), dir[2]])
      }
      if (goal?.kind === 'ground' && st.minAgl > 0) {
        const d = v3Dist(goal.pos, pos)
        if (d > 700 && pos[1] - floor < 90) dir = v3Norm([dir[0], Math.max(dir[1], 0.2), dir[2]])
      }

      const desiredHeading = Math.atan2(-dir[0], -dir[2])
      const desiredPitch = Math.asin(clamp(dir[1], -0.95, 0.95))
      let hErr = desiredHeading - p.flight.heading
      while (hErr > Math.PI) hErr -= Math.PI * 2
      while (hErr < -Math.PI) hErr += Math.PI * 2
      const pErr = desiredPitch - p.flight.pitch
      // A person pushes past the stick's dead zone, then eases off as the nose arrives.
      const shape = (e: number) => (Math.abs(e) < 0.004 ? 0 : Math.sign(e) * Math.min(1, 0.12 + Math.abs(e) * st.gain))
      this.aimX = clamp(shape(-hErr) + this.wobbleX, -1, 1)
      this.aimY = clamp(shape(pErr) + this.wobbleY, -1, 1)

      const goalDist = goal ? v3Dist(goal.pos, pos) : 0
      if (goal?.kind === 'ground') {
        const cosTo = v3Dot(fwd, v3Norm(v3Sub(goal.pos, pos)))
        if (!this.extending && goalDist < 700 && cosTo < 0.8) this.extending = true
        else if (this.extending && goalDist > 1400) this.extending = false
      } else {
        this.extending = false
      }
      const ahead = goal ? v3Dot(fwd, v3Norm(v3Sub(goal.pos, pos))) : 0
      this.burner =
        this.style === 'novice'
          ? this.rng() < 0.25
          : (threatPos !== null && threatDist < 900) ||
            goalDist > 1500 ||
            (goal?.kind === 'air' && goalDist > 450 && ahead > 0.7)
      // Overshooting a jet close in: airbrake to tighten the turn.
      this.airbrake = false
    }

    let aimX = this.aimX
    let aimY = this.aimY
    if (this.panicTimer > 0) {
      aimX = Math.sin(sim.time * 3.1) * 0.9
      aimY = -0.6
    }

    // Trigger discipline.
    let fireCannon = false
    let fireMissile = false
    if (goal && goal.kind !== 'fly' && avail.includes('vulcan')) {
      const d = v3Dist(goal.pos, pos)
      const aim = goal.vel ? computeLeadPoint(pos, p.flight.vel, goal.pos, goal.vel, WEAPONS.vulcan.speed).point : goal.pos
      const cos = v3Dot(fwd, v3Norm(v3Sub(aim, pos)))
      // A ground target is big: anything inside its outline is a hit.
      const coneDeg = goal.kind === 'ground' ? Math.max(st.gunConeDeg, (Math.atan(30 / Math.max(1, d)) * 180) / Math.PI) : st.gunConeDeg
      if (d < st.gunRange && cos > Math.cos((coneDeg * Math.PI) / 180) && !p.cannonOverheated) {
        fireCannon = this.style === 'novice' || p.cannonHeat < 0.8
      }
    }
    this.lockHeld = p.lockProgress >= 0.95 ? this.lockHeld + dt : 0
    if (this.lockHeld >= this.st.missileDelay && p.missileCooldown <= 0) fireMissile = true

    return {
      control: {
        aimX,
        aimY,
        pitch: 0,
        roll: 0,
        yaw: 0,
        afterburner: this.burner && !this.airbrake,
        airbrake: this.airbrake,
        proMode: false,
        assisted: this.assisted,
      },
      fireCannon,
      fireMissile,
      deployFlares,
    }
  }
}
