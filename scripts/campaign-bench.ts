// Campaign difficulty bench: the bot pilot (scripts/bot-pilot.ts) flies every mission on every
// difficulty, headless, and reports completion rate, deaths, first death and clear time.
//
//   bun scripts/campaign-bench.ts                       # every mission, difficulty and style, 12 runs each
//   bun scripts/campaign-bench.ts --runs 30 --missions 4,5 --styles competent --difficulties normal
//   bun scripts/campaign-bench.ts --json out.json       # also write the raw table
//   bun scripts/campaign-bench.ts --standard            # fly the Standard model instead of Assisted
//   bun scripts/campaign-bench.ts --set normal.lives=3  # try a difficulty value without editing the table

import { DIFFICULTIES, type DifficultyId } from '../src/engine/difficulty'
import { CAMPAIGN_MISSION_COUNT } from '../src/engine/missions'
import { FlightPhysicsWorld, initPhysics } from '../src/engine/physics'
import { createDefaultProfile } from '../src/engine/progression'
import { SkyRaptorSim } from '../src/engine/sim'
import { BotPilot, type BotStyle } from './bot-pilot'

await initPhysics()

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? (process.argv[i + 1] ?? null) : null
}

const physics = new FlightPhysicsWorld()
const missionCount = CAMPAIGN_MISSION_COUNT
const runs = Number(arg('runs') ?? 12)
const missions = (arg('missions') ?? Array.from({ length: missionCount }, (_, i) => i + 1).join(','))
  .split(',')
  .map(Number)
const styles = (arg('styles') ?? 'novice,competent').split(',') as BotStyle[]
const difficulties = (arg('difficulties') ?? 'easy,normal,hard').split(',')
const maxSec = Number(arg('max-sec') ?? 600)
const assisted = !process.argv.includes('--standard')
// Tuning: --set normal.damageTakenMult=0.9,hard.lives=3 changes the table for this run only.
for (const pair of (arg('set') ?? '').split(',').filter(Boolean)) {
  const [path, value] = pair.split('=')
  const [id, key] = path!.split('.') as [DifficultyId, string]
  ;(DIFFICULTIES[id] as unknown as Record<string, number | null>)[key] = value === 'null' ? null : Number(value)
}

export interface CellResult {
  mission: number
  difficulty: string
  style: BotStyle
  runs: number
  cleared: number
  deathsAvg: number
  firstMinuteDeaths: number
  medianClearSec: number | null
  timeouts: number
  reasons: Record<string, number>
}

function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]!
}

const results: CellResult[] = []
const t0 = performance.now()
for (const mission of missions) {
  for (const difficulty of difficulties) {
    for (const style of styles) {
      let cleared = 0
      let deaths = 0
      let firstMinute = 0
      let timeouts = 0
      const times: number[] = []
      const reasons: Record<string, number> = {}
      for (let r = 0; r < runs; r++) {
        const seed = 1000 * mission + 97 * r + (style === 'novice' ? 7 : 3)
        const sim = new SkyRaptorSim(physics, seed)
        const profile = createDefaultProfile()
        profile.completedMissions = Array.from({ length: mission - 1 }, (_, i) => i + 1)
        profile.difficulty = difficulty as DifficultyId
        sim.setProfile(profile, 'bench_bot')
        sim.startSortie({ mode: 'campaign', missionNum: mission })
        const bot = new BotPilot(style, seed * 31 + 5, assisted)
        const dt = 1 / 60
        let firstDeathAt: number | null = null
        let wasAlive = true
        for (let i = 0; i < maxSec * 60 && !sim.ended; i++) {
          sim.step(dt, bot.act(sim, dt))
          const alive = sim.getPlayer()?.alive ?? false
          if (wasAlive && !alive && firstDeathAt === null) firstDeathAt = sim.time
          wasAlive = alive
        }
        const player = sim.getPlayer()
        const d = sim.summary?.deaths ?? player?.deaths ?? 0
        deaths += d
        if (firstDeathAt !== null && firstDeathAt < 60) firstMinute++
        if (!sim.ended) {
          timeouts++
          reasons.timeout = (reasons.timeout ?? 0) + 1
        } else if (sim.summary?.victory) {
          cleared++
          times.push(sim.summary.durationSec)
        } else {
          const why = sim.summary?.reason ?? 'lost'
          reasons[why] = (reasons[why] ?? 0) + 1
        }
      }
      const cell: CellResult = {
        mission,
        difficulty,
        style,
        runs,
        cleared,
        deathsAvg: deaths / runs,
        firstMinuteDeaths: firstMinute,
        medianClearSec: median(times),
        timeouts,
        reasons,
      }
      results.push(cell)
      const med = cell.medianClearSec === null ? '   -  ' : `${cell.medianClearSec.toFixed(0).padStart(4)} s`
      console.log(
        `M${String(mission).padStart(2)} ${difficulty.padEnd(6)} ${style.padEnd(9)} clear ${String(Math.round((cleared / runs) * 100)).padStart(3)}%  deaths ${cell.deathsAvg.toFixed(2)}  died<60s ${firstMinute}/${runs}  median ${med}  ${Object.entries(reasons)
          .map(([k, v]) => `${k}×${v}`)
          .join(', ')}`,
      )
    }
  }
}
physics.free()
console.log(`[campaign-bench] ${results.length} cells in ${((performance.now() - t0) / 1000).toFixed(1)} s`)

const out = arg('json')
if (out) await Bun.write(out, JSON.stringify(results, null, 2))
