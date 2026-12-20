// Deterministic headless tests for Aerodynamic Flight Physics, Weapons, Missiles, Flares,
// Cannon Lead Math, and Rapier3D Terrain/Carrier Collisions!

import { beforeAll, describe, expect, test } from 'bun:test'
import { createInitialFlightState, MACH_1_SPEED, stepJetFlight, type FlightControlInput } from '../src/engine/flight'
import { AIRSPACE_MAPS, canyonCenterX, sampleTerrainHeight } from '../src/engine/maps'
import { computeLeadPoint, createRng, qForward, qLookRotation, v3Dist, v3Sub } from '../src/engine/math'
import { FlightPhysicsWorld, initPhysics } from '../src/engine/physics'
import {
  buyUpgrade,
  computeJetStats,
  createDefaultProfile,
  isHangarUnlocked,
  isOpenSkyUnlocked,
  isWeaponUnlockedForProfile,
  unlockOrSelectAirframe,
} from '../src/engine/progression'
import { evaluateLockRate, stepMissile, WEAPONS, type ActiveFlare, type ActiveMissile } from '../src/engine/weapons'

beforeAll(async () => {
  await initPhysics()
})

const neutralInput: FlightControlInput = {
  aimX: 0,
  aimY: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  afterburner: false,
  airbrake: false,
  proMode: true,
}

describe('Aerodynamic flight physics (thrust, afterburner, airbrake, climb/dive, high-G bleed, Cobra)', () => {
  test('afterburner breaks Mach 1.0 and triggers crossedMach1 sonic boom flag', () => {
    const stats = computeJetStats(createDefaultProfile())
    const st = createInitialFlightState([0, 400, 0], [0, 0, 0, 1], 150)
    let sonicBooms = 0
    for (let i = 0; i < 240; i++) {
      const res = stepJetFlight(st, { ...neutralInput, afterburner: true }, stats, 'pacific', 1 / 60)
      if (res.crossedMach1) sonicBooms++
    }
    expect(st.speed).toBeGreaterThanOrEqual(MACH_1_SPEED)
    expect(sonicBooms).toBe(1)
  })

  test('airbrake decelerates sharply while diving accelerates and climbing bleeds speed', () => {
    const stats = computeJetStats(createDefaultProfile())
    const brakeJet = createInitialFlightState([0, 450, 0], [0, 0, 0, 1], 235)
    for (let i = 0; i < 120; i++) {
      stepJetFlight(brakeJet, { ...neutralInput, airbrake: true }, stats, 'pacific', 1 / 60)
    }
    expect(brakeJet.speed).toBeLessThan(135)

    // Climb vs Dive energy exchange
    const climbJet = createInitialFlightState([0, 400, 0], qLookRotation([0, 0.75, -0.66]), 165)
    const diveJet = createInitialFlightState([0, 800, 0], qLookRotation([0, -0.75, -0.66]), 165)
    for (let i = 0; i < 90; i++) {
      stepJetFlight(climbJet, neutralInput, stats, 'pacific', 1 / 60)
      stepJetFlight(diveJet, neutralInput, stats, 'pacific', 1 / 60)
    }
    expect(diveJet.speed).toBeGreaterThan(climbJet.speed + 28)
  })

  test('Arcade Fly-By-Wire is jitter-free (zero bank oscillation), calm near center, and Auto-GCAS prevents ocean crashes', () => {
    const stats = computeJetStats(createDefaultProfile())
    const st = createInitialFlightState([0, 160, 0], [0, 0, 0, 1], 145)

    // Tiny deadzone cursor movement produces zero jitter!
    for (let i = 0; i < 30; i++) {
      stepJetFlight(st, { ...neutralInput, proMode: false, aimX: 0.04, aimY: -0.03 }, stats, 'pacific', 1 / 60)
    }
    expect(Math.abs(st.bank)).toBeLessThan(0.001)
    expect(Math.abs(st.yawVel)).toBeLessThan(0.001)

    // Smooth right turn builds bank monotonically without side-to-side reversal!
    let prevBank = 0
    for (let i = 0; i < 45; i++) {
      stepJetFlight(st, { ...neutralInput, proMode: false, aimX: 0.65, aimY: 0 }, stats, 'pacific', 1 / 60)
      expect(st.bank).toBeLessThanOrEqual(prevBank + 1e-4) // Right turn = negative bank, strictly monotonic!
      prevBank = st.bank
    }
    expect(st.bank).toBeLessThan(-0.2)

    // Returning mouse to center smoothly levels wings back toward 0 with zero overshoot!
    for (let i = 0; i < 90; i++) {
      stepJetFlight(st, { ...neutralInput, proMode: false, aimX: 0, aimY: 0 }, stats, 'pacific', 1 / 60)
      expect(st.bank).toBeLessThanOrEqual(0.002) // Never overshoots to positive!
    }
    expect(Math.abs(st.bank)).toBeLessThan(0.03)

    // Diving straight at the ocean triggers Auto-GCAS and keeps jet safely above water!
    const diver = createInitialFlightState([0, 130, 0], [0, 0, 0, 1], 150)
    let gcasTriggered = false
    for (let i = 0; i < 180; i++) {
      stepJetFlight(
        diver,
        { ...neutralInput, proMode: false, aimX: 0, aimY: -0.9 },
        stats,
        'pacific',
        1 / 60,
        { autoGcas: true, tutorialSafe: true },
      )
      if (diver.autoGcasActive) gcasTriggered = true
      expect(diver.pos[1]).toBeGreaterThanOrEqual(45)
    }
    expect(gcasTriggered).toBe(true)
  })

  test('high-G pull-up generates G-force vapor, AoA energy bleed, and Cobra reversal boosts turn authority', () => {
    const stats = computeJetStats(createDefaultProfile())
    const normalTurn = createInitialFlightState([0, 500, 0], [0, 0, 0, 1], 165)
    const cobraTurn = createInitialFlightState([0, 500, 0], [0, 0, 0, 1], 165)
    let maxVapor = 0
    for (let i = 0; i < 60; i++) {
      const r = stepJetFlight(normalTurn, { ...neutralInput, pitch: 1 }, stats, 'pacific', 1 / 60)
      maxVapor = Math.max(maxVapor, r.highGVapor)
      stepJetFlight(cobraTurn, { ...neutralInput, pitch: 1, airbrake: true }, stats, 'pacific', 1 / 60)
    }
    expect(normalTurn.gForce).toBeGreaterThan(3.8)
    expect(maxVapor).toBeGreaterThan(0.15)
    expect(cobraTurn.cobraTimer).toBeGreaterThan(0.3)
    expect(cobraTurn.aoaDeg).toBeGreaterThan(normalTurn.aoaDeg)
  })
})

describe('Weapons, lock-on aspect, homing missile, flare diversion & cannon lead math', () => {
  test('Sidewinder locks faster from rear aspect than head-on and rejects off-cone targets', () => {
    const rear = evaluateLockRate([0, 300, 0], [0, 0, -1], [0, 300, -700], [0, 0, -1], 'sidewinder', 1)
    const headOn = evaluateLockRate([0, 300, 0], [0, 0, -1], [0, 300, -700], [0, 0, 1], 'sidewinder', 1)
    const behind = evaluateLockRate([0, 300, 0], [0, 0, -1], [0, 300, 700], [0, 0, -1], 'sidewinder', 1)
    expect(rear.inCone).toBe(true)
    expect(headOn.inCone).toBe(true)
    expect(rear.ratePerSec).toBeGreaterThan(headOn.ratePerSec * 1.4)
    expect(behind.inCone).toBe(false)
  })

  test('cannon lead intercept predicts exact moving target collision point', () => {
    const shooterPos: [number, number, number] = [0, 300, 0]
    const shooterVel: [number, number, number] = [0, 0, -200]
    const targetPos: [number, number, number] = [200, 300, -600]
    const targetVel: [number, number, number] = [-180, 0, 0]
    const lead = computeLeadPoint(shooterPos, shooterVel, targetPos, targetVel, WEAPONS.vulcan.speed)
    expect(lead.flightTime).toBeGreaterThan(0.2)
    expect(lead.point[0]).toBeLessThan(targetPos[0])
    // Target advances to lead.point at t = lead.flightTime
    const targetAtT: [number, number, number] = [
      targetPos[0] + targetVel[0] * lead.flightTime,
      targetPos[1] + targetVel[1] * lead.flightTime,
      targetPos[2] + targetVel[2] * lead.flightTime,
    ]
    expect(v3Dist(lead.point, targetAtT)).toBeLessThan(0.1)
  })

  test('homing missile tracks moving target and reliably diverts to nearby countermeasure flares', () => {
    const rng = createRng(42)
    // Pure homing test without flares
    const m: ActiveMissile = {
      id: 1,
      ownerId: 'p1',
      team: 'blue',
      weapon: 'sidewinder',
      targetId: 'e1',
      targetIsGround: false,
      pos: [0, 300, 0],
      vel: [0, 0, -400],
      dir: [0, 0, -1],
      speed: 400,
      life: 0,
      maxLife: 6,
      divertedByFlare: false,
      flareTargetPos: null,
      nearEvadeChecked: false,
    }
    const targetPos: [number, number, number] = [140, 340, -600]
    for (let i = 0; i < 130; i++) {
      stepMissile(m, 1 / 60, targetPos, [0, 0, -120], [], false, rng)
      targetPos[2] -= 120 / 60
      if (v3Dist(m.pos, targetPos) < 25) break
    }
    expect(v3Dist(m.pos, targetPos)).toBeLessThan(35)

    // Flare diversion test
    let divertedCount = 0
    for (let trial = 0; trial < 20; trial++) {
      const mt: ActiveMissile = {
        id: trial + 10,
        ownerId: 'p1',
        team: 'blue',
        weapon: 'sidewinder',
        targetId: 'e1',
        targetIsGround: false,
        pos: [0, 300, -180],
        vel: [0, 0, -450],
        dir: [0, 0, -1],
        speed: 450,
        life: 0.4,
        maxLife: 6,
        divertedByFlare: false,
        flareTargetPos: null,
        nearEvadeChecked: false,
      }
      const flares: ActiveFlare[] = [
        { id: 1, ownerId: 'e1', team: 'red', pos: [25, 290, -240], vel: [20, -10, 0], life: 0.1, maxLife: 2.5 },
        { id: 2, ownerId: 'e1', team: 'red', pos: [-25, 285, -250], vel: [-20, -10, 0], life: 0.1, maxLife: 2.5 },
      ]
      for (let s = 0; s < 30; s++) {
        stepMissile(mt, 1 / 60, [0, 300, -320], [0, 0, -150], flares, false, rng)
        if (mt.divertedByFlare) break
      }
      if (mt.divertedByFlare) divertedCount++
    }
    expect(divertedCount).toBeGreaterThanOrEqual(16)
  })
})

describe('Rapier3D terrain/canyon/carrier collision & Hangar progressive unlocks', () => {
  test('Rapier3D detects Pacific carrier flight deck, ocean surface, and Red-Rock Canyon terrain occlusion', () => {
    const physics = new FlightPhysicsWorld()
    try {
      physics.loadMap('pacific')
      const blueCarrier = AIRSPACE_MAPS.pacific.carriers[0]!
      const deckHit = physics.testSphereCollision([blueCarrier.pos[0], blueCarrier.deckY - 2, blueCarrier.pos[2]], 5)
      expect(deckHit?.kind).toBe('carrier')

      const oceanHit = physics.testSphereCollision([500, -1, 500], 4)
      expect(oceanHit?.kind).toBe('ocean')

      const highSky = physics.testSphereCollision([0, 450, 0], 6)
      expect(highSky).toBeNull()

      // Switch to Red-Rock Canyon and verify canyon mesa wall blocks AMRAAM radar LoS!
      physics.loadMap('canyon')
      const cz = 0
      const cx = canyonCenterX(cz)
      const rimH = sampleTerrainHeight('canyon', cx + 480, cz)
      expect(rimH).toBeGreaterThan(180)
      const occluded = physics.isTerrainOccluded([cx, 80, cz], [cx + 850, 80, cz])
      expect(occluded).toBe(true)
    } finally {
      physics.free()
    }
  })

  test('progressive unlocks follow incremental M1 -> M2 -> M3 -> M4 tutorial campaign', () => {
    const p = createDefaultProfile()
    expect(isHangarUnlocked(p)).toBe(false)
    expect(isOpenSkyUnlocked(p)).toBe(false)
    expect(isWeaponUnlockedForProfile(p, 'vulcan')).toBe(false)
    expect(isWeaponUnlockedForProfile(p, 'sidewinder')).toBe(false)
    expect(isWeaponUnlockedForProfile(p, 'amraam')).toBe(false)

    // Clear M1 (Solo Flight) -> unlocks Vulcan & M2
    p.completedMissions.push(1)
    expect(isWeaponUnlockedForProfile(p, 'vulcan')).toBe(true)
    expect(isHangarUnlocked(p)).toBe(false)

    // Clear M2 (Afterburner & Vulcan) -> unlocks Hangar & Sidewinder
    p.completedMissions.push(2)
    expect(isHangarUnlocked(p)).toBe(true)
    expect(isWeaponUnlockedForProfile(p, 'sidewinder')).toBe(true)
    expect(isOpenSkyUnlocked(p)).toBe(false)

    // Clear M3 (Sidewinders & Flares) -> unlocks Open Sky & F/A-18
    p.completedMissions.push(3)
    expect(isOpenSkyUnlocked(p)).toBe(true)

    // Hangar upgrades & airframe purchase
    p.credits = 1200
    expect(buyUpgrade(p, 'engines')).toBe(true)
    expect(p.upgrades.engines).toBe(1)
    expect(unlockOrSelectAirframe(p, 'fa18')).toBe(true)
    expect(p.selectedAirframe).toBe('fa18')
    void qForward
    void v3Sub
  })
})
