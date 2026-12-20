// Headless performance benchmark for Dogfight Simulator:
// Verifies 12-jet aerodynamics + missile homing + Rapier3D collision + 12 AI pilots stay < 3 ms/tick!

import { FlightPhysicsWorld, initPhysics } from '../src/engine/physics'
import { SkyRaptorSim } from '../src/engine/sim'

await initPhysics()

function runBench(mapId: 'pacific' | 'canyon', ticks: number): { avgMs: number; p95Ms: number; crashes: number } {
  const physics = new FlightPhysicsWorld()
  try {
    const sim = new SkyRaptorSim(physics, mapId === 'pacific' ? 1234 : 5678)
    sim.startSortie({ mode: 'squadron', mapId, botCount: 11 })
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

    // Warmup 120 ticks
    for (let i = 0; i < 120; i++) sim.step(1 / 60)

    const times: number[] = []
    for (let i = 0; i < ticks; i++) {
      const t0 = performance.now()
      sim.step(1 / 60)
      times.push(performance.now() - t0)
    }

    times.sort((a, b) => a - b)
    const sum = times.reduce((a, b) => a + b, 0)
    const avgMs = sum / times.length
    const p95Ms = times[Math.floor(times.length * 0.95)]!
    const crashes = sim.getBotKpiList().reduce((acc, b) => acc + b.terrainCrashes, 0)
    return { avgMs, p95Ms, crashes }
  } finally {
    physics.free()
  }
}

const pacific = runBench('pacific', 1200)
const canyon = runBench('canyon', 1200)

console.log(
  `[bench] Pacific 12-jet 6v6: avg ${pacific.avgMs.toFixed(3)} ms/tick, p95 ${pacific.p95Ms.toFixed(3)} ms/tick, crashes=${pacific.crashes}`,
)
console.log(
  `[bench] Canyon  12-jet 6v6: avg ${canyon.avgMs.toFixed(3)} ms/tick, p95 ${canyon.p95Ms.toFixed(3)} ms/tick, crashes=${canyon.crashes}`,
)

if (pacific.avgMs >= 3.0 || canyon.avgMs >= 3.0) {
  console.error('FAIL: tick budget exceeded 3.0 ms/tick!')
  process.exit(1)
}
if (pacific.crashes > 0 || canyon.crashes > 0) {
  console.error('FAIL: AI terrain crashes must be 0!')
  process.exit(1)
}
console.log('PASS: 12-jet aero + missile + Rapier3D + AI simulation within < 3.0 ms/tick budget!')
