// Deterministic headless tests for the flight-school missions (M1 first flight -> M2 burner and
// guns -> M3 missiles and flares) and 12-jet AI battles. The rest of the campaign is covered in
// tests/campaign-missions.test.ts.

import { beforeAll, describe, expect, test } from 'bun:test'
import { MACH_1_SPEED, type FlightControlInput } from '../src/engine/flight'
import { qLookRotation, v3Sub } from '../src/engine/math'
import { FlightPhysicsWorld, initPhysics } from '../src/engine/physics'
import { createDefaultProfile } from '../src/engine/progression'
import { SkyRaptorSim } from '../src/engine/sim'

beforeAll(async () => {
  await initPhysics()
})

const idleCtrl: FlightControlInput = {
  aimX: 0,
  aimY: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  afterburner: false,
  airbrake: false,
  proMode: true,
}

describe('Flight school', () => {
  test('M1 (Solo Flight), M2 (Afterburner + Vulcan Drones), and M3 (Sidewinder + Flares vs instructor Ridge) progress incrementally', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const profile = createDefaultProfile()

      // ===== MISSION 1: SOLO FLIGHT SCHOOL (Steering + 5 Sky Rings ONLY!) =====
      const sim1 = new SkyRaptorSim(physics, 101)
      sim1.setProfile(profile, 'cadet_1')
      sim1.startSortie({ mode: 'campaign', missionNum: 1 })

      expect(sim1.rings.length).toBe(5)
      expect(sim1.getAvailableWeaponsForPlayer()).toEqual([])
      expect(sim1.isAfterburnerVisibleForPlayer()).toBe(false)
      expect(sim1.isFlaresVisibleForPlayer()).toBe(false)

      const p1 = sim1.getPlayer()!
      for (let i = 0; i < 90; i++) sim1.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: false })
      for (const r of sim1.rings) {
        p1.flight.pos = [...r.pos]
        sim1.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: false })
      }
      expect(sim1.ended).toBe(true)
      expect(sim1.summary?.victory).toBe(true)
      expect(profile.completedMissions).toContain(1)

      // ===== MISSION 2: AFTERBURNER MACH GATES -> VULCAN TARGET DRONES =====
      const sim2 = new SkyRaptorSim(physics, 102)
      sim2.setProfile(profile, 'cadet_1')
      sim2.startSortie({ mode: 'campaign', missionNum: 2 })

      expect(sim2.tutorialStep).toBe('afterburner')
      expect(sim2.isAfterburnerVisibleForPlayer()).toBe(true)
      expect(sim2.getAvailableWeaponsForPlayer()).toEqual([])
      expect(sim2.isFlaresVisibleForPlayer()).toBe(false)

      const p2 = sim2.getPlayer()!
      p2.flight.catapultTimer = 0
      p2.flight.speed = MACH_1_SPEED + 15
      for (const r of sim2.rings) {
        p2.flight.pos = [...r.pos]
        sim2.step(1 / 60, { control: { ...idleCtrl, afterburner: true }, fireCannon: false, fireMissile: false, deployFlares: false })
      }
      expect(sim2.tutorialStep).toBe('vulcan')
      expect(sim2.getAvailableWeaponsForPlayer()).toEqual(['vulcan'])
      expect(sim2.jets.filter((j) => j.isDrone && j.alive).length).toBe(3)

      for (const drone of sim2.jets.filter((j) => j.isDrone)) {
        drone.hp = 1
        p2.flight.pos = [drone.flight.pos[0], drone.flight.pos[1], drone.flight.pos[2] + 95]
        p2.flight.quat = qLookRotation(v3Sub(drone.flight.pos, p2.flight.pos))
        p2.cannonCooldown = 0
        sim2.step(1 / 60, { control: idleCtrl, fireCannon: true, fireMissile: false, deployFlares: false })
        for (let t = 0; t < 12; t++) {
          sim2.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: false })
        }
      }
      expect(sim2.ended).toBe(true)
      expect(sim2.summary?.victory).toBe(true)
      expect(profile.completedMissions).toContain(2)

      // ===== MISSION 3: SIDEWINDER LOCK-ON -> FLARES & INSTRUCTOR DUEL =====
      const sim3 = new SkyRaptorSim(physics, 103)
      sim3.setProfile(profile, 'cadet_1')
      sim3.startSortie({ mode: 'campaign', missionNum: 3 })

      expect(sim3.tutorialStep).toBe('sidewinder')
      expect(sim3.getAvailableWeaponsForPlayer()).toEqual(['vulcan', 'sidewinder'])
      expect(sim3.isFlaresVisibleForPlayer()).toBe(false)

      const p3 = sim3.getPlayer()!
      p3.flight.catapultTimer = 0
      // Splash the 2 training bandits -> unlocks Flares & spawns Instructor Ridge!
      for (const b of sim3.jets.filter((j) => j.team === 'red')) {
        b.alive = false
      }
      sim3.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: false })
      expect(sim3.tutorialStep).toBe('flares')
      expect(sim3.isFlaresVisibleForPlayer()).toBe(true)

      // Wait for training missile, pop flares, then splash Instructor Ridge!
      for (let t = 0; t < 80; t++) {
        sim3.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: false })
      }
      const msl = sim3.missiles.find((m) => m.isTrainingMissile)
      expect(msl).toBeDefined()
      msl!.pos = [p3.flight.pos[0], p3.flight.pos[1], p3.flight.pos[2] + 240]
      sim3.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: true })
      expect(p3.missilesEvaded).toBeGreaterThanOrEqual(1)

      const viper = sim3.jets.find((j) => j.id === 'instructor-viper')!
      expect(viper).toBeDefined()
      viper.alive = false
      sim3.step(1 / 60, { control: idleCtrl, fireCannon: false, fireMissile: false, deployFlares: false })
      expect(sim3.ended).toBe(true)
      expect(sim3.summary?.victory).toBe(true)
      expect(profile.completedMissions).toContain(3)
    } finally {
      physics.free()
    }
  })
})

describe('Headless 12-Jet 6v6 AI Aerial Battles (Pacific Atoll & Red-Rock Canyon)', () => {
  test('12 AI jets dogfight over Pacific Atoll with 0 terrain crashes, active missile locks, flares & kills', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const sim = new SkyRaptorSim(physics, 777)
      sim.startSortie({ mode: 'squadron', mapId: 'pacific', botCount: 11 })
      const p = sim.getPlayer()!
      p.isPlayer = false
      p.isBot = true
      p.ai = {
        archetype: 'boom_zoom',
        skill: 0.9,
        targetId: null,
        rethinkTimer: 0,
        reactionDelay: 0.2,
        maneuverPhase: 'engage',
        phaseTimer: 0,
        aimNoiseX: 0,
        aimNoiseY: 0,
        breakSide: 1,
        patrolCenter: [0, 320, 0],
      }
      p.botKpi = {
        archetype: 'boom_zoom',
        handle: p.handle,
        kills: 0,
        deaths: 0,
        missileShots: 0,
        missileHits: 0,
        gunKills: 0,
        flaresUsed: 0,
        flaresSuccess: 0,
        terrainCrashes: 0,
      }

      expect(sim.jets.length).toBe(12)

      for (let i = 0; i < 3300 && !sim.ended; i++) {
        sim.step(1 / 60)
      }

      const kpis = sim.getBotKpiList()
      const totalCrashes = kpis.reduce((sum, b) => sum + b.terrainCrashes, 0)
      const totalMissiles = kpis.reduce((sum, b) => sum + b.missileShots, 0)
      const totalKills = kpis.reduce((sum, b) => sum + b.kills, 0)
      const totalFlares = kpis.reduce((sum, b) => sum + b.flaresUsed, 0)

      expect(totalCrashes).toBe(0)
      expect(totalMissiles).toBeGreaterThan(8)
      expect(totalKills).toBeGreaterThan(2)
      expect(totalFlares).toBeGreaterThanOrEqual(1)
    } finally {
      physics.free()
    }
  })

  test('12 AI jets dogfight over rugged Red-Rock Canyon with 0 terrain/mesa crashes', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const sim = new SkyRaptorSim(physics, 888)
      sim.startSortie({ mode: 'squadron', mapId: 'canyon', botCount: 11 })
      const p = sim.getPlayer()!
      p.isPlayer = false
      p.isBot = true
      p.ai = {
        archetype: 'canyon_hugger',
        skill: 0.85,
        targetId: null,
        rethinkTimer: 0,
        reactionDelay: 0.2,
        maneuverPhase: 'engage',
        phaseTimer: 0,
        aimNoiseX: 0,
        aimNoiseY: 0,
        breakSide: -1,
        patrolCenter: [0, 380, 0],
      }
      p.botKpi = {
        archetype: 'canyon_hugger',
        handle: p.handle,
        kills: 0,
        deaths: 0,
        missileShots: 0,
        missileHits: 0,
        gunKills: 0,
        flaresUsed: 0,
        flaresSuccess: 0,
        terrainCrashes: 0,
      }

      for (let i = 0; i < 2400 && !sim.ended; i++) {
        sim.step(1 / 60)
      }

      const kpis = sim.getBotKpiList()
      const totalCrashes = kpis.reduce((sum, b) => sum + b.terrainCrashes, 0)
      const totalMissiles = kpis.reduce((sum, b) => sum + b.missileShots, 0)
      expect(totalCrashes).toBe(0)
      expect(totalMissiles).toBeGreaterThan(4)
    } finally {
      physics.free()
    }
  })
})

describe('Open Sky start', () => {
  test('the player launches clear of the fight and nothing engages them behind the spawn shield', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const sim = new SkyRaptorSim(physics, 404)
      const profile = createDefaultProfile()
      profile.completedMissions = [1, 2, 3]
      sim.setProfile(profile, 'cadet_1')
      sim.startSortie({ mode: 'opensky', mapId: 'pacific', botCount: 11 })
      const player = sim.getPlayer()!
      const nearest = Math.min(
        ...sim.jets.filter((j) => !j.isPlayer).map((j) => Math.hypot(...v3Sub(j.flight.pos, player.flight.pos))),
      )
      expect(nearest).toBeGreaterThan(900)

      // Climb straight out for 7 s without firing: no lock, no missile and no damage on the player.
      let trackedByMissile = false
      for (let i = 0; i < 7 * 60; i++) {
        sim.step(1 / 60, { control: { ...idleCtrl, aimY: 0.25 }, fireCannon: false, fireMissile: false, deployFlares: false })
        if (sim.missiles.some((m) => m.targetId === player.id)) trackedByMissile = true
      }
      expect(trackedByMissile).toBe(false)
      expect(player.hp).toBe(player.maxHp)
      expect(sim.jets.some((j) => !j.isPlayer && j.lockTargetId === player.id)).toBe(false)
      expect(player.spawnShield ?? 0).toBeGreaterThan(0)

      // Firing ends the shield at once.
      sim.step(1 / 60, { control: idleCtrl, fireCannon: true, fireMissile: false, deployFlares: false })
      expect(player.spawnShield ?? 0).toBe(0)
    } finally {
      physics.free()
    }
  })
})
