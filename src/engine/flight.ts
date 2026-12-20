// Fighter jet flight model (`src/engine/flight.ts`). Three ways to fly, picked in the flight menu (V):
// - Assisted (the default): the arcade fly-by-wire below with gentler, smoother response, the nose
//   easing back to the horizon when the stick is released, speed held without throttle work, no
//   pulling up into a stall, and an earlier, firmer ground-collision pull-up.
// - Standard: the arcade fly-by-wire on its own (mouse offset or WASD sets turn and pitch rate,
//   wings level themselves), with the basic ground-collision pull-up.
// - Pro: classic 6-DOF keyboard flying (W/S pitch, A/D roll, Q/E yaw).

import { AIRSPACE_MAPS, canyonCenterX, sampleFloorHeight, type AirspaceMapId } from './maps'
import {
  clamp,
  extractFlightAngles,
  qForward,
  qFromAxisAngle,
  qMul,
  qNorm,
  qRight,
  qUp,
  v3Add,
  v3Dot,
  v3Len,
  v3Norm,
  v3Scale,
  type Quat,
  type Vec3,
} from './math'
import type { ComputedJetStats } from './progression'

export const MACH_1_SPEED = 240 // m/s arcade-sim scale (crisp readable dogfight speeds + Mach 1.0 vapor cone!)
export const SPEED_TO_KNOTS = 2.65 // displays authentic fighter-jet knots (~360 kt cruise, ~660+ kt Mach 1!)
export const METERS_TO_FEET = 3.28084

export interface FlightControlInput {
  /** Mouse-follow mode: normalized cursor offset [-1..1] in X (right+) and Y (up+). */
  aimX: number
  aimY: number
  /** Keyboard / explicit pitch, roll, yaw inputs [-1..1]. */
  pitch: number
  roll: number
  yaw: number
  afterburner: boolean
  airbrake: boolean
  /** True = classic 6-DOF roll/pitch controls; False = smooth Arcade Fly-By-Wire (default!). */
  proMode: boolean
  /** Assisted flight (arcade only): gentler response, auto-level, speed hold, stall and ground protection. */
  assisted?: boolean
  /** Optional world direction override (used by AI pilots). */
  desiredWorldDir?: Vec3 | null
}

export interface JetFlightState {
  pos: Vec3
  vel: Vec3
  quat: Quat
  /** Smooth Arcade FBW orientation state (prevents quaternion roll/yaw oscillation!) */
  heading: number // rad (0 = -Z North, positive = left/CCW around +Y)
  pitch: number // rad (-1.05..+1.05)
  bank: number // rad (visual roll into turns, positive = left wing down / right bank)
  yawVel: number // smoothed rad/s
  pitchVel: number // smoothed rad/s
  speed: number // m/s
  throttle: number // 0..1.35
  afterburnerFuel: number // 0..1
  afterburnerActive: boolean
  airbrakeActive: boolean
  gForce: number
  aoaDeg: number
  aileronDeflect: number
  elevatorDeflect: number
  catapultTimer: number
  cobraTimer: number
  autoGcasActive: boolean
  /** Ground ahead within a few seconds at this heading and sink rate: the HUD calls "Pull up". */
  pullUpWarning: boolean
  wasSupersonic: boolean
}

/** Assisted flight never lets the jet slow below this (stall protection). */
export const ASSISTED_MIN_SPEED = 112
const RAW_MIN_SPEED = 72

/** Builds clean aviation quaternion from heading (+Y CCW from -Z), pitch (+X nose up), bank (+Z roll). */
export function quatFromHeadingPitchBank(heading: number, pitch: number, bank: number): Quat {
  const qY = qFromAxisAngle([0, 1, 0], heading)
  const qX = qFromAxisAngle([1, 0, 0], pitch)
  const qZ = qFromAxisAngle([0, 0, 1], bank)
  return qNorm(qMul(qY, qMul(qX, qZ)))
}

/** Smooth deadzone + non-linear sensitivity curve: calm & precise near center, authoritative at edges! */
export function shapeStickInput(raw: number, deadzone = 0.08, exponent = 1.65): number {
  const mag = Math.abs(raw)
  if (mag <= deadzone) return 0
  const norm = clamp((mag - deadzone) / (1 - deadzone), 0, 1)
  return Math.sign(raw) * Math.pow(norm, exponent)
}

export function createInitialFlightState(pos: Vec3, quat: Quat, initialSpeed = 145): JetFlightState {
  const nq = qNorm(quat)
  const fwd = qForward(nq)
  const heading = Math.atan2(-fwd[0], -fwd[2])
  const pitch = Math.asin(clamp(fwd[1], -0.95, 0.95))
  const cleanQuat = quatFromHeadingPitchBank(heading, pitch, 0)
  const cleanFwd = qForward(cleanQuat)
  return {
    pos: [...pos],
    vel: v3Scale(cleanFwd, initialSpeed),
    quat: cleanQuat,
    heading,
    pitch,
    bank: 0,
    yawVel: 0,
    pitchVel: 0,
    speed: initialSpeed,
    throttle: 0.72,
    afterburnerFuel: 1,
    afterburnerActive: false,
    airbrakeActive: false,
    gForce: 1.0,
    aoaDeg: 0,
    aileronDeflect: 0,
    elevatorDeflect: 0,
    catapultTimer: 0,
    cobraTimer: 0,
    autoGcasActive: false,
    pullUpWarning: false,
    wasSupersonic: initialSpeed >= MACH_1_SPEED,
  }
}

/** Seconds until the jet meets the ground on its current path (Infinity when clear for 4 s). */
export function secondsToImpact(st: JetFlightState, mapId: AirspaceMapId, clearance = 14): number {
  for (let t = 0.5; t <= 4; t += 0.5) {
    const x = st.pos[0] + st.vel[0] * t
    const y = st.pos[1] + st.vel[1] * t
    const z = st.pos[2] + st.vel[2] * t
    if (y < sampleFloorHeight(mapId, x, z) + clearance) return t
  }
  return Infinity
}

export interface FlightStepResult {
  crossedMach1: boolean
  highGVapor: number
}

/**
 * Advances aerodynamic flight state by `dt` seconds.
 * Smooth, jitter-free, forgiving Arcade Fly-By-Wire by default, plus full 6-DOF Pro mode.
 */
export function stepJetFlight(
  st: JetFlightState,
  input: FlightControlInput,
  stats: ComputedJetStats,
  mapId: AirspaceMapId,
  dt: number,
  options?: { autoGcas?: boolean; tutorialSafe?: boolean },
): FlightStepResult {
  const map = AIRSPACE_MAPS[mapId]
  st.autoGcasActive = false
  const assisted = Boolean(input.assisted) && !input.proMode && !input.desiredWorldDir

  // 1. Steam Catapult Launch off carrier flight deck (smooth & steady climb-out!)
  if (st.catapultTimer > 0) {
    st.catapultTimer = Math.max(0, st.catapultTimer - dt)
    st.afterburnerActive = true
    st.throttle = 1.35
    st.speed = Math.min(stats.cruiseSpeed * 1.05, st.speed + 95 * dt)
    if (st.catapultTimer < 0.65) {
      st.pitch = clamp(st.pitch + 0.14 * dt, -0.2, 0.16)
    }
    st.bank *= Math.exp(-8 * dt)
    st.quat = quatFromHeadingPitchBank(st.heading, st.pitch, st.bank)
    const fwd = qForward(st.quat)
    st.vel = v3Scale(fwd, st.speed)
    st.pos = v3Add(st.pos, v3Scale(st.vel, dt))
    st.gForce = 2.8
    st.pullUpWarning = false
    st.aoaDeg = 3
    st.elevatorDeflect = 0.25
    st.aileronDeflect = 0
    return { crossedMach1: false, highGVapor: 0.2 }
  }

  // 2. Afterburner, Airbrake & Cobra Reversal
  const wantsBurner = input.afterburner && st.afterburnerFuel > 0.04 && !input.airbrake
  st.afterburnerActive = wantsBurner
  st.airbrakeActive = input.airbrake

  if (wantsBurner) {
    st.afterburnerFuel = Math.max(0, st.afterburnerFuel - stats.afterburnerDrainRate * dt)
    st.throttle = 1.35
  } else {
    st.afterburnerFuel = Math.min(1, st.afterburnerFuel + stats.afterburnerRegenRate * dt)
    st.throttle = input.airbrake ? 0.32 : 0.8
  }

  // 3. Orientation steering: Smooth damped Arcade FBW vs AI World-Dir vs Classic 6-DOF Pro Mode
  let turnIntensity = 0
  let visualRollCmd = 0
  let visualPitchCmd = 0

  if (input.desiredWorldDir) {
    // AI Pilot steering — uses the EXACT SAME smooth heading/pitch/bank model so AI jets look graceful too!
    const targetDir = v3Norm(input.desiredWorldDir)
    const desiredHeading = Math.atan2(-targetDir[0], -targetDir[2])
    const desiredPitch = Math.asin(clamp(targetDir[1], -0.82, 0.82))

    let hErr = desiredHeading - st.heading
    while (hErr > Math.PI) hErr -= Math.PI * 2
    while (hErr < -Math.PI) hErr += Math.PI * 2
    const pErr = desiredPitch - st.pitch

    const maxYaw = stats.turnRate * 0.72
    const maxPitch = stats.turnRate * 0.68
    const targetYawVel = clamp(hErr * 2.1, -maxYaw, maxYaw)
    const targetPitchVel = clamp(pErr * 2.1, -maxPitch, maxPitch)

    const damp = 1 - Math.exp(-7.5 * dt)
    st.yawVel += (targetYawVel - st.yawVel) * damp
    st.pitchVel += (targetPitchVel - st.pitchVel) * damp

    st.heading += st.yawVel * dt
    st.pitch = clamp(st.pitch + st.pitchVel * dt, -1.02, 1.02)

    const targetBank = clamp(st.yawVel * 0.95, -1.12, 1.12)
    st.bank += (targetBank - st.bank) * (1 - Math.exp(-6.5 * dt))
    st.quat = quatFromHeadingPitchBank(st.heading, st.pitch, st.bank)

    visualRollCmd = clamp(st.yawVel / Math.max(0.4, maxYaw), -1, 1)
    visualPitchCmd = clamp(st.pitchVel / Math.max(0.4, maxPitch), -1, 1)
    turnIntensity = Math.hypot(visualRollCmd, visualPitchCmd)
  } else if (!input.proMode) {
    // ARCADE FLY-BY-WIRE (Standard), with the Assisted layer on top when it is on.
    const deadzone = assisted ? 0.12 : 0.08
    const curve = assisted ? 1.5 : 1.7
    const shapedX = shapeStickInput(input.aimX, deadzone, curve)
    const shapedY = shapeStickInput(input.aimY, deadzone, curve)

    // Keyboard A/D & W/S blend smoothly with mouse (so both keyboard-only & mouse work effortlessly!)
    const steerRight = clamp(shapedX + input.roll * 0.72 + input.yaw * 0.65, -1, 1)
    const steerUp = clamp(shapedY + input.pitch * 0.78, -1, 1)

    // Subtle Cobra / airbrake tight-turn bonus when pulling hard while braking
    if (input.airbrake && Math.abs(steerUp) + Math.abs(steerRight) > 0.65 && st.speed > 75) {
      st.cobraTimer = Math.min(0.55, st.cobraTimer + dt * 1.6)
    } else {
      st.cobraTimer = Math.max(0, st.cobraTimer - dt * 2.5)
    }

    const agilityScale = 1 + st.cobraTimer * 0.45
    const maxYawRate = stats.turnRate * 0.62 * agilityScale // Calm ~0.92 rad/s (~52 deg/s max — easy to aim!)
    const maxPitchRate = stats.turnRate * 0.56 * agilityScale // Calm ~0.84 rad/s

    // Positive heading = turn LEFT (CCW around +Y), so steering right is negative yawVel
    const targetYawVel = -steerRight * maxYawRate
    let targetPitchVel = steerUp * maxPitchRate

    if (assisted) {
      // Auto-level: with the stick released the nose eases back to the horizon.
      if (Math.abs(steerUp) < 0.02) {
        targetPitchVel = clamp(-st.pitch * 1.1, -maxPitchRate * 0.6, maxPitchRate * 0.6)
      }
      // Stall protection: a slow jet cannot keep hauling its nose up.
      if (targetPitchVel > 0 && st.speed < ASSISTED_MIN_SPEED + 12) {
        targetPitchVel *= clamp((st.speed - ASSISTED_MIN_SPEED + 6) / 18, 0, 1)
      }
    }

    // Soft pitch limit cushion near +-58 deg so nose glides smoothly without hard bounce
    const maxPitchRad = assisted ? 0.92 : 1.02
    if (st.pitch > maxPitchRad - 0.15 && targetPitchVel > 0) {
      targetPitchVel *= clamp((maxPitchRad - st.pitch) / 0.15, 0, 1)
    } else if (st.pitch < -maxPitchRad + 0.15 && targetPitchVel < 0) {
      targetPitchVel *= clamp((st.pitch + maxPitchRad) / 0.15, 0, 1)
    }

    // Critically damped angular velocity smoothing -> completely eliminates twitchiness & jitter!
    const velSmooth = 1 - Math.exp(-(assisted ? 4.8 : 6.8) * dt)
    st.yawVel += (targetYawVel - st.yawVel) * velSmooth
    st.pitchVel += (targetPitchVel - st.pitchVel) * velSmooth

    st.heading += st.yawVel * dt
    st.pitch = clamp(st.pitch + st.pitchVel * dt, -maxPitchRad, maxPitchRad)

    // Smooth coordinated bank angle tied directly to yaw velocity -> wings level cleanly when flying straight!
    // Right turn (yawVel < 0) -> right wing down (positive bank around local +Z? Check: +Z points tailward,
    // rotating +theta around +Z lifts +X right wing UP, so right wing DOWN = negative bank = yawVel * +0.92!)
    const targetBank = clamp(st.yawVel * 0.92, -0.98, 0.98)
    const bankSmooth = 1 - Math.exp(-5.8 * dt)
    st.bank += (targetBank - st.bank) * bankSmooth

    st.quat = quatFromHeadingPitchBank(st.heading, st.pitch, st.bank)
    visualRollCmd = clamp(steerRight, -1, 1)
    visualPitchCmd = clamp(steerUp, -1, 1)
    turnIntensity = Math.hypot(st.yawVel / Math.max(0.4, maxYawRate), st.pitchVel / Math.max(0.4, maxPitchRate))
  } else {
    // CLASSIC PRO 6-DOF FLIGHT-SIM MODE (W/S pitch, A/D roll, Q/E yaw) — smoothly damped too!
    const pitchCmd = clamp(input.pitch, -1, 1)
    const rollCmd = clamp(-input.roll, -1, 1)
    const yawCmd = clamp(-input.yaw, -1, 1)

    if (input.airbrake && pitchCmd > 0.65 && st.speed < 200 && st.speed > 75) {
      st.cobraTimer = Math.min(0.6, st.cobraTimer + dt * 1.8)
    } else {
      st.cobraTimer = Math.max(0, st.cobraTimer - dt * 2.4)
    }

    const cobraBoost = 1 + st.cobraTimer * 0.6
    const pRate = stats.turnRate * 0.72 * cobraBoost
    const rRate = stats.rollRate * 0.72
    const yRate = stats.turnRate * 0.42

    // Smooth angular rate response so Pro mode feels crisp without jerky snap
    const damp = 1 - Math.exp(-9.0 * dt)
    st.pitchVel += (pitchCmd * pRate - st.pitchVel) * damp
    st.yawVel += (yawCmd * yRate - st.yawVel) * damp
    const rollVel = rollCmd * rRate

    const qPitch = qFromAxisAngle([1, 0, 0], st.pitchVel * dt)
    const qYaw = qFromAxisAngle([0, 1, 0], st.yawVel * dt)
    const qRoll = qFromAxisAngle([0, 0, 1], rollVel * dt)
    st.quat = qNorm(qMul(st.quat, qMul(qYaw, qMul(qPitch, qRoll))))

    // Keep Euler mirrors synced in case player toggles back to Arcade mode!
    const f = qForward(st.quat)
    const ang = extractFlightAngles(st.quat)
    st.heading = Math.atan2(-f[0], -f[2])
    st.pitch = clamp(ang.pitchRad, -1.02, 1.02)
    st.bank = clamp(-ang.rollRad, -1.0, 1.0)

    visualRollCmd = -rollCmd
    visualPitchCmd = pitchCmd
    turnIntensity = Math.min(1.4, Math.hypot(pitchCmd, yawCmd * 0.65) + st.cobraTimer * 0.7)
  }

  // 4. Longitudinal Aerodynamics: thrust, drag, climb/dive gravity energy, AoA G-bleed
  const newFwd = qForward(st.quat)
  const targetThrustSpeed = st.afterburnerActive
    ? stats.maxAfterburnerSpeed
    : st.airbrakeActive
      ? stats.cruiseSpeed * 0.58
      : stats.cruiseSpeed

  const maxAccel = st.afterburnerActive ? 135 : st.airbrakeActive ? 130 : 58
  const speedGap = targetThrustSpeed - st.speed
  let accel = clamp(
    speedGap * (st.airbrakeActive ? 1.85 : st.afterburnerActive ? 1.55 : 1.0),
    -140,
    maxAccel,
  )

  // Gravity energy exchange: climbing slows you down, diving accelerates past Mach 1.2!
  // Assisted flight holds speed: half the climb and turn bleed, and thrust tops up a slow jet.
  accel -= newFwd[1] * (assisted ? 18 : 38)

  // High-G AoA turn drag bleeds energy gently without stalling out!
  accel -= turnIntensity * turnIntensity * (assisted ? 7 : 14)
  if (assisted && !st.airbrakeActive && st.speed < stats.cruiseSpeed - 8) {
    accel += (stats.cruiseSpeed - st.speed) * 0.9
  }

  const minSpeed = assisted ? ASSISTED_MIN_SPEED : RAW_MIN_SPEED
  st.speed = clamp(st.speed + accel * dt, minSpeed, stats.maxAfterburnerSpeed * 1.18)
  st.vel = v3Scale(newFwd, st.speed)
  st.pos = v3Add(st.pos, v3Scale(st.vel, dt))

  // 5. Built-in F-22 Auto-GCAS (Ground & Ocean Collision Avoidance) + Soft Airspace Ceiling & Bounds!
  if (options?.autoGcas !== false) {
    const floorNow = sampleFloorHeight(mapId, st.pos[0], st.pos[2])
    // Assisted flight looks twice as far ahead and keeps more height, so it pulls up earlier.
    const lookDist = st.speed * (assisted ? 2.2 : 1.15)
    const floorAhead = sampleFloorHeight(
      mapId,
      st.pos[0] + newFwd[0] * lookDist,
      st.pos[2] + newFwd[2] * lookDist,
    )
    const minAlt = options?.tutorialSafe || assisted ? 48 : 34
    const warnAlt = options?.tutorialSafe || assisted ? 82 : 58
    const neededNow = floorNow + minAlt
    const neededAhead = floorAhead + warnAlt

    if (st.pos[1] < neededNow || st.pos[1] + newFwd[1] * lookDist < neededAhead) {
      st.autoGcasActive = true
      if (st.pos[1] < neededNow) {
        st.pos[1] = neededNow
      }
      // Gently lift pitch above horizon so the jet glides right over waves & ridges!
      if (!input.proMode) {
        const pullTarget = st.pos[1] < floorNow + minAlt + 12 ? (assisted ? 0.34 : 0.28) : assisted ? 0.2 : 0.16
        if (st.pitch < pullTarget) {
          st.pitch += (pullTarget - st.pitch) * Math.min(1, dt * 6.5)
          st.pitchVel = Math.max(0, st.pitchVel)
          st.quat = quatFromHeadingPitchBank(st.heading, st.pitch, st.bank)
          st.vel = v3Scale(qForward(st.quat), st.speed)
        }
      } else {
        const f = qForward(st.quat)
        if (f[1] < 0.14) {
          const pull = qFromAxisAngle(qRight(st.quat), 1.8 * dt)
          st.quat = qNorm(qMul(pull, st.quat))
          st.vel = v3Scale(qForward(st.quat), st.speed)
        }
      }
    }

    // In Red-Rock Canyon, gentle lateral wall-cushion prevents scraping into canyon walls while flying low!
    if (mapId === 'canyon' && st.pos[1] < 220) {
      const cx = canyonCenterX(st.pos[2])
      const offset = st.pos[0] - cx
      if (Math.abs(offset) > 155) {
        const pushDir = offset > 0 ? -1 : 1
        st.pos[0] += pushDir * Math.min(12, (Math.abs(offset) - 155) * 0.45)
        st.autoGcasActive = true
      }
    }
  }

  st.pullUpWarning = options?.autoGcas !== false && st.vel[1] < 0 && secondsToImpact(st, mapId) <= 3

  // Soft airspace ceiling & gentle inward turn at world edge
  if (st.pos[1] > map.ceilingY) {
    st.pos[1] = map.ceilingY
    if (!input.proMode && st.pitch > 0) st.pitch *= 0.85
  }
  const bound = map.worldHalfSize - 260
  if (Math.abs(st.pos[0]) > bound || Math.abs(st.pos[2]) > bound) {
    st.pos[0] = clamp(st.pos[0], -bound, bound)
    st.pos[2] = clamp(st.pos[2], -bound, bound)
    const toCenterHeading = Math.atan2(st.pos[0], st.pos[2])
    let diff = toCenterHeading - st.heading
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    st.heading += clamp(diff, -1.2 * dt, 1.2 * dt)
    st.quat = quatFromHeadingPitchBank(st.heading, st.pitch, st.bank)
  }

  // 6. Visual telemetry: smooth G-force, AoA, animated control surfaces, Mach 1.0 sonic boom!
  const instantG = clamp(1.0 + turnIntensity * (st.speed / 145) * 4.8 + st.cobraTimer * 2.5, 0.2, 9.2)
  st.gForce += (instantG - st.gForce) * Math.min(1, dt * 7)
  st.aoaDeg += (turnIntensity * 12 + st.cobraTimer * 24 - st.aoaDeg) * Math.min(1, dt * 7)
  st.aileronDeflect += (visualRollCmd - st.aileronDeflect) * Math.min(1, dt * 10)
  st.elevatorDeflect += (visualPitchCmd - st.elevatorDeflect) * Math.min(1, dt * 10)

  const isSupersonic = st.speed >= MACH_1_SPEED
  const crossedMach1 = !st.wasSupersonic && isSupersonic
  st.wasSupersonic = isSupersonic

  const highGVapor = clamp((st.gForce - 3.4) / 4.0, 0, 1)
  void qUp
  void v3Dot
  void v3Len
  return { crossedMach1, highGVapor }
}
