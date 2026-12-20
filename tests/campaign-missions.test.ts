// The 12-mission campaign: mission data, the difficulty table, checkpoints and lives, the AI's
// attack limits, assisted flight, stars and old saves. The bot pilot (scripts/bot-pilot.ts) flies
// every mission on Easy as a sloppy novice and must clear it without dying in the first minute.

import { beforeAll, describe, expect, test } from 'bun:test'
import { BotPilot } from '../scripts/bot-pilot'
import { DIFFICULTIES, DIFFICULTY_IDS } from '../src/engine/difficulty'
import {
  ASSISTED_MIN_SPEED,
  createInitialFlightState,
  stepJetFlight,
  type FlightControlInput,
} from '../src/engine/flight'
import { getBoard, MISSION_COUNT, MISSION_MIN_SEC } from '../src/engine/leaderboards'
import { AIRSPACE_MAPS } from '../src/engine/maps'
import { qLookRotation } from '../src/engine/math'
import { CAMPAIGN_MISSIONS, rateMission, starCount, STAR_MAX_HULL_LOST } from '../src/engine/missions'
import { FlightPhysicsWorld, initPhysics } from '../src/engine/physics'
import { computeJetStats, createDefaultProfile, mergeProgress, sanitizeProfile, WEAPON_IDS } from '../src/engine/progression'
import { SkyRaptorSim } from '../src/engine/sim'

beforeAll(async () => {
  await initPhysics()
})

const idle: FlightControlInput = {
  aimX: 0,
  aimY: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  afterburner: false,
  airbrake: false,
  proMode: false,
  assisted: true,
}

function startMission(physics: FlightPhysicsWorld, num: number, difficulty: 'easy' | 'normal' | 'hard', seed = 7): SkyRaptorSim {
  const sim = new SkyRaptorSim(physics, seed)
  const profile = createDefaultProfile()
  profile.completedMissions = Array.from({ length: num - 1 }, (_, i) => i + 1)
  profile.difficulty = difficulty
  sim.setProfile(profile, 'test_pilot')
  sim.startSortie({ mode: 'campaign', missionNum: num })
  return sim
}

describe('Mission data', () => {
  test('twelve missions, numbered in order, each with a board, a briefing, objectives and a fair par', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(MISSION_COUNT)
    expect(new Set(CAMPAIGN_MISSIONS.map((m) => m.id)).size).toBe(MISSION_COUNT)
    CAMPAIGN_MISSIONS.forEach((m, i) => {
      expect(m.num).toBe(i + 1)
      expect(AIRSPACE_MAPS[m.mapId]).toBeDefined()
      expect(getBoard(`mission-${m.num}`)).not.toBeNull()
      expect(m.briefing.length).toBe(2)
      expect(m.objectives.length).toBeGreaterThan(0)
      for (const o of m.objectives) expect(o.length).toBeLessThan(40)
      expect(m.parSec).toBeGreaterThan(MISSION_MIN_SEC * 2)
      for (const w of m.weapons) expect(WEAPON_IDS).toContain(w)
    })
    // The flight school adds one weapon at a time; every sortie after it has the full arsenal.
    expect(CAMPAIGN_MISSIONS.slice(0, 3).map((m) => m.weapons.length)).toEqual([0, 1, 2])
    expect(CAMPAIGN_MISSIONS.slice(4).every((m) => m.weapons.length === 4)).toBe(true)
  })

  test('the difficulty table gets stricter from Easy to Normal to Hard on every knob', () => {
    const [e, n, h] = DIFFICULTY_IDS.map((id) => DIFFICULTIES[id])
    const lessOrEqual: Array<keyof typeof e> = [
      'damageTakenMult',
      'playerHitRadius',
      'enemyBurstSec',
      'enemyAgility',
      'enemySpeedMult',
      'enemyHpMult',
      'enemyMissilesInFlight',
      'maxAttackers',
      'graceDamageMult',
    ]
    const moreOrEqual: Array<keyof typeof e> = [
      'playerHpMult',
      'enemyGunSpread',
      'enemyGunConeDeg',
      'enemyBurstPauseSec',
      'enemyReactionSec',
      'enemyLockTimeMult',
      'enemyMissileGapSec',
      'playerFlares',
      'playerFlareChance',
      'spawnShieldSec',
      'respawnShieldSec',
      'graceSec',
      'flakSpread',
      'checkpointRepair',
    ]
    for (const k of lessOrEqual) {
      expect(e![k] as number).toBeLessThanOrEqual(n![k] as number)
      expect(n![k] as number).toBeLessThanOrEqual(h![k] as number)
    }
    for (const k of moreOrEqual) {
      expect(e![k] as number).toBeGreaterThanOrEqual(n![k] as number)
      expect(n![k] as number).toBeGreaterThanOrEqual(h![k] as number)
    }
    // Easy never runs out of lives; Normal and Hard do.
    expect(e!.lives).toBeNull()
    expect(n!.lives).toBeGreaterThanOrEqual(h!.lives!)
    expect(h!.lives).toBeGreaterThan(1)
  })

  test('stars: par, little damage and no lives lost, and accuracy', () => {
    const all = rateMission({ parSec: 60, durationSec: 55, deaths: 0, hullLost: 0.2, shots: 40, hits: 14 })
    expect(starCount(all)).toBe(3)
    expect(rateMission({ parSec: 60, durationSec: 61, deaths: 0, hullLost: 0, shots: 0, hits: 0 }).time).toBe(false)
    expect(rateMission({ parSec: 60, durationSec: 30, deaths: 1, hullLost: 0.1, shots: 0, hits: 0 }).damage).toBe(false)
    expect(rateMission({ parSec: 60, durationSec: 30, deaths: 0, hullLost: STAR_MAX_HULL_LOST + 0.01, shots: 0, hits: 0 }).damage).toBe(false)
    expect(rateMission({ parSec: 60, durationSec: 30, deaths: 0, hullLost: 0, shots: 100, hits: 10 }).accuracy).toBe(false)
    // A mission with almost no shots fired (rings) earns the accuracy star.
    expect(rateMission({ parSec: 60, durationSec: 30, deaths: 0, hullLost: 0, shots: 2, hits: 0 }).accuracy).toBe(true)
  })
})

describe('Saves', () => {
  test('old six-mission saves keep their clears; new pilots start on Easy with assisted flight', () => {
    const fresh = createDefaultProfile()
    expect(fresh.difficulty).toBe('easy')
    expect(fresh.flightAssist).toBe(true)

    const old = sanitizeProfile({
      completedMissions: [1, 2, 3, 4, 5, 6],
      bestMissionTimeSec: { '4': 88.4, '6': 140 },
      proFlightControls: true,
    })
    expect(old.completedMissions).toEqual([1, 2, 3, 4, 5, 6])
    expect(old.bestMissionTimeSec).toEqual({ '4': 88.4, '6': 140 })
    // A veteran without a saved difficulty starts on Normal; their Pro controls stay on.
    expect(old.difficulty).toBe('normal')
    expect(old.proFlightControls).toBe(true)
    expect(old.flightAssist).toBe(true)
    expect(old.missionStars).toEqual({})

    // Missions 7 to 12 are valid now; nonsense is still dropped.
    const later = sanitizeProfile({ completedMissions: [1, 7, 12, 13, 0, 2.5], missionStars: { '7': 2, '12': 5, '13': 3 } })
    expect(later.completedMissions).toEqual([1, 7, 12])
    expect(later.missionStars).toEqual({ '7': 2, '12': 3 })

    // Two copies merge to the best stars, and settings come from the newer copy.
    const a = sanitizeProfile({ missionStars: { '1': 3, '2': 1 }, difficulty: 'hard', savedAt: 5 })
    const b = sanitizeProfile({ missionStars: { '2': 2, '3': 1 }, difficulty: 'easy', flightAssist: false, savedAt: 9 })
    const m = mergeProgress(a, b)
    expect(m.missionStars).toEqual({ '1': 3, '2': 2, '3': 1 })
    expect(m.difficulty).toBe('easy')
    expect(m.flightAssist).toBe(false)
  })
})

describe('Assisted flight', () => {
  test('let go of the stick and the nose returns to the horizon; Standard holds the climb', () => {
    const stats = computeJetStats(createDefaultProfile())
    for (const assisted of [true, false]) {
      const st = createInitialFlightState([0, 600, 0], qLookRotation([0, 0, -1]), stats.cruiseSpeed)
      for (let i = 0; i < 60; i++) stepJetFlight(st, { ...idle, assisted, aimY: 0.8 }, stats, 'pacific', 1 / 60)
      const climbing = st.pitch
      expect(climbing).toBeGreaterThan(0.3)
      for (let i = 0; i < 240; i++) stepJetFlight(st, { ...idle, assisted }, stats, 'pacific', 1 / 60)
      if (assisted) expect(Math.abs(st.pitch)).toBeLessThan(0.08)
      else expect(st.pitch).toBeGreaterThan(climbing - 0.05)
    }
  })

  test('holds speed in a long climb (no stall) and pulls up before the sea; Standard warns first', () => {
    const stats = computeJetStats(createDefaultProfile())
    const climb = createInitialFlightState([0, 300, 0], qLookRotation([0, 0, -1]), stats.cruiseSpeed)
    for (let i = 0; i < 20 * 60; i++) stepJetFlight(climb, { ...idle, aimY: 1 }, stats, 'pacific', 1 / 60)
    expect(climb.speed).toBeGreaterThanOrEqual(ASSISTED_MIN_SPEED)

    const dive = createInitialFlightState([0, 260, 0], qLookRotation([0, -0.6, -1]), stats.cruiseSpeed)
    let lowest = Infinity
    let warned = false
    for (let i = 0; i < 10 * 60; i++) {
      stepJetFlight(dive, { ...idle, aimY: -0.7 }, stats, 'pacific', 1 / 60, { autoGcas: true })
      lowest = Math.min(lowest, dive.pos[1])
      warned ||= dive.pullUpWarning
    }
    expect(lowest).toBeGreaterThan(40)

    const raw = createInitialFlightState([0, 400, 0], qLookRotation([0, -0.5, -1]), stats.cruiseSpeed)
    for (let i = 0; i < 6 * 60 && !raw.pullUpWarning; i++) {
      stepJetFlight(raw, { ...idle, assisted: false }, stats, 'pacific', 1 / 60, { autoGcas: true })
    }
    expect(raw.pullUpWarning).toBe(true)
    // It warns with time to react: the jet is still well clear of the water.
    expect(raw.pos[1]).toBeGreaterThan(90)
    void warned
  })
})

describe('Checkpoints, lives and fair fights', () => {
  test('shot down in a mission: back at the last checkpoint with a shield; out of lives ends it', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const sim = startMission(physics, 4, 'normal')
      const player = sim.getPlayer()!
      const lives = DIFFICULTIES.normal.lives!
      expect(sim.livesLeft).toBe(lives)
      sim.setCheckpoint([player.flight.pos[0], 140, 1350], 0.1, 'Gate 2')
      for (let life = 1; life <= lives; life++) {
        player.spawnShield = 0
        ;(sim as unknown as { damageJet: (v: unknown, a: number, b: null, c: string) => void }).damageJet(player, 99999, null, 'gun')
        expect(player.alive).toBe(false)
        expect(sim.livesLeft).toBe(lives - life)
        for (let i = 0; i < 4 * 60 && !sim.ended && !player.alive; i++) {
          sim.step(1 / 60, { control: idle, fireCannon: false, fireMissile: false, deployFlares: false })
        }
        if (life < lives) {
          expect(player.alive).toBe(true)
          expect(player.hp).toBe(player.maxHp)
          expect(Math.abs(player.flight.pos[2] - 1350)).toBeLessThan(20)
          expect(player.spawnShield ?? 0).toBeGreaterThan(0)
        } else {
          for (let i = 0; i < 3 * 60 && !sim.ended; i++) sim.step(1 / 60, { control: idle, fireCannon: false, fireMissile: false, deployFlares: false })
        }
      }
      expect(sim.ended).toBe(true)
      expect(sim.summary?.victory).toBe(false)
      expect(sim.summary?.reason).toBe('Out of lives')
    } finally {
      physics.free()
    }
  })

  test('on Easy at most one enemy attacks at a time, and nobody is hurt behind the start shield', () => {
    const physics = new FlightPhysicsWorld()
    try {
      const sim = startMission(physics, 9, 'easy')
      const player = sim.getPlayer()!
      let most = 0
      let hpAtShieldEnd = player.hp
      for (let i = 0; i < 120 * 60 && !sim.ended; i++) {
        // A passive player circling over the carrier.
        sim.step(1 / 60, { control: { ...idle, aimX: 0.35, aimY: 0.05 }, fireCannon: false, fireMissile: false, deployFlares: false })
        const attackers = sim.jets.filter((j) => j.alive && j.team === 'red' && j.role !== 'bomber' && j.lockTargetId === player.id)
        most = Math.max(most, attackers.length)
        if (sim.time < DIFFICULTIES.easy.spawnShieldSec) hpAtShieldEnd = player.hp
      }
      expect(most).toBeLessThanOrEqual(DIFFICULTIES.easy.maxAttackers)
      expect(hpAtShieldEnd).toBe(player.maxHp)
    } finally {
      physics.free()
    }
  })

  test('the novice bot clears every mission on Easy and is never shot down in the first minute', () => {
    const physics = new FlightPhysicsWorld()
    try {
      for (const m of CAMPAIGN_MISSIONS) {
        const sim = startMission(physics, m.num, 'easy', 500 + m.num)
        const bot = new BotPilot('novice', 77 + m.num)
        let firstDeath = Infinity
        for (let i = 0; i < 480 * 60 && !sim.ended; i++) {
          sim.step(1 / 60, bot.act(sim, 1 / 60))
          if (!sim.getPlayer()!.alive) firstDeath = Math.min(firstDeath, sim.time)
        }
        expect({ mission: m.num, victory: sim.summary?.victory }).toEqual({ mission: m.num, victory: true })
        expect(firstDeath).toBeGreaterThan(60)
      }
    } finally {
      physics.free()
    }
  }, 60_000)
})
