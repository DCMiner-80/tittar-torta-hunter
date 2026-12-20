// How each campaign mission plays: spawns, phases, checkpoints, objective text and the HUD arrow's
// target, and when it is won or lost. The mission list itself (titles, briefings, par, rewards) is
// in `src/engine/missions.ts`; difficulty numbers are in `src/engine/difficulty.ts`.
//
// A script's setup() runs once after the player's jet exists; update() runs every tick while the
// mission is live. Scripts only call the sim's public helpers.

import type { PilotArchetype } from './ai'
import type { DifficultyId } from './difficulty'
import { MACH_1_SPEED } from './flight'
import { canyonCenterX, sampleFloorHeight, sampleTerrainHeight } from './maps'
import { qForward, v3Add, v3Dist, v3Norm, v3Scale, v3Sub, type Vec3 } from './math'
import type { CampaignMissionDef } from './missions'
import type { AirframeId, LiveryId } from './progression'
import type { GroundTarget, JetEntity, ObjectiveTarget, SkyRaptorSim, SkyRing } from './sim'

export interface MissionScript {
  setup(player: JetEntity): void
  update(player: JetEntity, dt: number): void
  /** A bomber reached its drop point. */
  onBomberRelease?(bomber: JetEntity): void
}

/** Enemy pilot skill (0.55..1.05) by difficulty, before a mission's own offset. */
const ENEMY_SKILL: Record<DifficultyId, number> = { easy: 0.56, normal: 0.7, hard: 0.84 }

abstract class BaseMission implements MissionScript {
  protected phase = ''
  protected phaseTime = 0

  constructor(
    protected sim: SkyRaptorSim,
    protected def: CampaignMissionDef,
  ) {}

  abstract setup(player: JetEntity): void
  abstract update(player: JetEntity, dt: number): void

  /** Picks a number by difficulty. */
  protected pick<T>(easy: T, normal: T, hard: T): T {
    const id = this.sim.difficulty.id
    return id === 'easy' ? easy : id === 'hard' ? hard : normal
  }

  protected skill(offset = 0): number {
    return ENEMY_SKILL[this.sim.difficulty.id] + offset
  }

  protected setPhase(phase: string): void {
    this.phase = phase
    this.phaseTime = 0
  }

  protected tick(dt: number): void {
    this.phaseTime += dt
  }

  protected objective(title: string, progress: string, target: ObjectiveTarget | null): void {
    this.sim.objectiveTitle = title
    this.sim.objectiveProgress = progress
    this.sim.objectiveTarget = target
  }

  protected group(name: string): JetEntity[] {
    return this.sim.jets.filter((j) => j.group === name)
  }

  protected alive(name: string): JetEntity[] {
    return this.sim.jets.filter((j) => j.group === name && j.alive)
  }

  /** The group was spawned and every jet in it is down (or, for bombers, gone home). */
  protected cleared(name: string): boolean {
    const g = this.group(name)
    return g.length > 0 && g.every((j) => !j.alive)
  }

  protected nearest(jets: JetEntity[], from: Vec3): JetEntity | null {
    let best: JetEntity | null = null
    let bestD = Infinity
    for (const j of jets) {
      if (!j.alive) continue
      const d = v3Dist(j.flight.pos, from)
      if (d < bestD) {
        bestD = d
        best = j
      }
    }
    return best
  }

  protected airTarget(j: JetEntity | null, label?: string): ObjectiveTarget | null {
    return j ? { pos: j.flight.pos, vel: j.flight.vel, kind: 'air', id: j.id, label: label ?? j.handle } : null
  }

  protected groundTarget(g: GroundTarget | undefined): ObjectiveTarget | null {
    if (!g) return null
    return g.airborne
      ? { pos: g.pos, kind: 'air', id: g.id, label: g.label }
      : { pos: [g.pos[0], g.pos[1] + g.radius * 0.4, g.pos[2]], kind: 'ground', id: g.id, label: g.label }
  }

  protected spawnEnemy(opts: {
    group: string
    pos: Vec3
    archetype?: PilotArchetype
    handle?: string
    skill?: number
    airframe?: AirframeId
    livery?: LiveryId
    hp?: number
    boss?: boolean
    role?: JetEntity['role']
    facing?: Vec3
  }): JetEntity {
    const floor = sampleFloorHeight(this.sim.mapId, opts.pos[0], opts.pos[2])
    const pos: Vec3 = [opts.pos[0], Math.max(opts.pos[1], floor + 160), opts.pos[2]]
    return this.sim.spawnBotJet({
      id: opts.boss ? 'boss-eclipse' : undefined,
      handle: opts.handle ?? this.callsign(),
      team: 'red',
      archetype: opts.archetype ?? 'turn_fighter',
      airframe: opts.airframe ?? this.def.enemyAirframe,
      livery: opts.livery ?? 'desert_sand',
      pos,
      skill: opts.skill ?? this.skill(),
      hpOverride: opts.hp,
      isBoss: opts.boss,
      role: opts.role ?? (opts.boss ? 'ace' : 'fighter'),
      group: opts.group,
      facing: opts.facing ?? this.sim.getPlayer()?.flight.pos,
    })
  }

  protected spawnBomber(group: string, pos: Vec3, target: Vec3): JetEntity {
    return this.sim.spawnBotJet({
      handle: `bomber_${this.group(group).length + 1}`,
      team: 'red',
      archetype: 'wingman',
      airframe: 'f14',
      livery: 'desert_sand',
      pos,
      skill: 0.6,
      hpOverride: this.pick(180, 230, 270),
      role: 'bomber',
      group,
      facing: target,
      cruiseOverride: 78,
      bomberTarget: target,
    })
  }

  protected spawnWingman(handle: string, pos: Vec3, archetype: PilotArchetype = 'wingman'): JetEntity {
    return this.sim.spawnBotJet({
      handle,
      team: 'blue',
      archetype,
      airframe: 'f22',
      livery: 'navy_blue',
      pos,
      skill: 0.7,
      facing: [pos[0], pos[1], pos[2] - 1000],
    })
  }

  private callsignIdx = 0
  protected callsign(): string {
    const names = ['bandit', 'viper', 'cobra', 'hawk', 'raven', 'jackal', 'mako', 'talon', 'wraith', 'onyx', 'drake', 'grim']
    const n = names[this.callsignIdx % names.length]!
    this.callsignIdx++
    return `${n}_${this.callsignIdx}`
  }

  /** Passes rings in order; the next ring's checkpoint is set as each is passed. */
  protected passRings(player: JetEntity, rings: SkyRing[], slack: number, checkpointEvery = 1): number {
    let passed = 0
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i]!
      if (!r.passed && v3Dist(player.flight.pos, r.pos) < r.radius + slack) {
        r.passed = true
        player.score += 75
        this.sim.soundQueue.push({ kind: 'ring_pass' })
        const next = rings.find((x) => !x.passed)
        if (next && (i + 1) % checkpointEvery === 0) {
          this.sim.setCheckpoint(r.pos, this.sim.headingToward(r.pos, next.pos), `Ring ${i + 1}`)
        }
      }
      if (r.passed) passed++
    }
    return passed
  }

  protected ringTarget(rings: SkyRing[], label: string): ObjectiveTarget | null {
    const next = rings.find((r) => !r.passed)
    return next ? { pos: next.pos, kind: 'fly', id: `ring-${next.id}`, label } : null
  }

  protected radioOnce = new Set<string>()
  protected say(key: string, speaker: string, text: string, team: 'blue' | 'red' = 'blue'): void {
    if (this.radioOnce.has(key)) return
    this.radioOnce.add(key)
    this.sim.pushRadio(speaker, text, team)
  }

  /** The second briefing line, a few seconds in. */
  protected briefFollowUp(): void {
    const line = this.def.briefing[1]
    if (line && this.sim.time > 4.5) this.say('brief-2', line.speaker, line.text, line.speaker === 'Eclipse' ? 'red' : 'blue')
  }

  protected carrierTarget(): GroundTarget {
    const map = this.sim.mapId
    const home = this.sim.groundTargets.find((g) => g.id === 'carrier-home')
    if (home) return home
    const c =
      map === 'pacific'
        ? { pos: [0, 22, 1380] as Vec3 }
        : { pos: [0, 22, 1520] as Vec3 }
    const gt: GroundTarget = {
      id: 'carrier-home',
      kind: 'carrier',
      team: 'blue',
      label: 'Carrier',
      pos: c.pos,
      radius: 78,
      hp: 100,
      maxHp: 100,
      alive: true,
      samCooldown: 0,
    }
    this.sim.groundTargets.push(gt)
    return gt
  }
}

// ---------------------------------------------------------------- 1. First flight (steering only)
class FirstFlight extends BaseMission {
  setup(): void {
    this.sim.tutorialStep = 'rings'
    this.sim.rings = [
      { id: 1, pos: [0, 145, 760], radius: 92, passed: false },
      { id: 2, pos: [190, 195, 240], radius: 92, passed: false },
      { id: 3, pos: [60, 235, -300], radius: 92, passed: false },
      { id: 4, pos: [-220, 215, -780], radius: 92, passed: false },
      { id: 5, pos: [-80, 185, -1280], radius: 96, passed: false },
    ]
    this.spawnWingman('kestrel_1', [130, 190, 1180])
  }

  update(player: JetEntity): void {
    this.briefFollowUp()
    const done = this.passRings(player, this.sim.rings, 38, 2)
    this.objective('Fly through the rings', `${done}/${this.sim.rings.length}`, this.ringTarget(this.sim.rings, 'Ring'))
    if (done === this.sim.rings.length) {
      this.sim.tutorialStep = 'complete'
      this.sim.soundQueue.push({ kind: 'unlock_chime' })
      this.sim.finishSortie(true, 'First flight done. Afterburner and guns unlocked.')
    }
  }
}

// ---------------------------------------------------------------- 2. Burner and guns
class BurnerAndGuns extends BaseMission {
  setup(): void {
    this.sim.tutorialStep = 'afterburner'
    this.sim.rings = [
      { id: 10, pos: [0, 175, 680], radius: 98, passed: false, isAfterburnerGate: true },
      { id: 11, pos: [90, 215, 60], radius: 98, passed: false, isAfterburnerGate: true },
    ]
    this.spawnWingman('kestrel_1', [120, 210, 1180])
  }

  update(player: JetEntity): void {
    this.briefFollowUp()
    if (this.sim.tutorialStep === 'afterburner') {
      const done = this.passRings(player, this.sim.rings, 45)
      this.objective('Boost through the gold gates', `${done}/2`, this.ringTarget(this.sim.rings, 'Gate'))
      if (done === this.sim.rings.length || (player.flight.speed >= MACH_1_SPEED && done > 0)) {
        this.sim.rings = []
        this.sim.tutorialStep = 'vulcan'
        player.selectedWeapon = 'vulcan'
        this.sim.soundQueue.push({ kind: 'unlock_chime' })
        this.sim.pushRadio('Ridge', 'Guns hot. Three slow drones ahead.', 'blue')
        const fwd = qForward(player.flight.quat)
        const flat = v3Norm([fwd[0], 0, fwd[2]])
        const base = v3Add(player.flight.pos, v3Scale(flat, 520))
        this.sim.setCheckpoint(player.flight.pos, player.flight.heading, 'Drones')
        const offsets: Vec3[] = [
          [-140, 235, 0],
          [140, 255, -130],
          [0, 225, -260],
        ]
        offsets.forEach(([ox, oy, oz], idx) => {
          this.sim.spawnBotJet({
            handle: `drone_${idx + 1}`,
            team: 'red',
            archetype: 'turn_fighter',
            airframe: 'fa18',
            livery: 'desert_sand',
            pos: [base[0] + ox, Math.max(sampleFloorHeight('pacific', base[0] + ox, base[2] + oz) + 150, oy), base[2] + oz],
            skill: 0.35,
            isDrone: true,
            hpOverride: 38,
            group: 'drones',
          })
        })
      }
      return
    }
    const left = this.alive('drones')
    this.objective('Shoot down the drones', `${3 - left.length}/3`, this.airTarget(this.nearest(left, player.flight.pos), 'Drone'))
    if (left.length === 0) {
      this.sim.tutorialStep = 'complete'
      this.sim.soundQueue.push({ kind: 'unlock_chime' })
      this.sim.finishSortie(true, 'Drones down. Hangar and Sidewinders unlocked.')
    }
  }
}

// ---------------------------------------------------------------- 3. Missiles and flares
class MissilesAndFlares extends BaseMission {
  private refire = 1.2

  setup(player: JetEntity): void {
    this.sim.tutorialStep = 'sidewinder'
    player.selectedWeapon = 'sidewinder'
    this.spawnWingman('kestrel_1', [125, 220, 1160])
    for (const [i, pos] of ([
      [-240, 260, -420],
      [260, 285, -860],
    ] as Vec3[]).entries()) {
      this.sim.spawnBotJet({
        handle: `trainer_${i + 1}`,
        team: 'red',
        archetype: 'turn_fighter',
        airframe: 'fa18',
        livery: 'desert_sand',
        pos,
        skill: 0.45,
        isDrone: true,
        hpOverride: 62,
        group: 'trainers',
      })
    }
  }

  update(player: JetEntity, dt: number): void {
    this.briefFollowUp()
    const sim = this.sim
    sim.tutorialStepTimer += dt
    if (sim.tutorialStep === 'sidewinder') {
      const left = this.alive('trainers')
      this.objective('Lock and hit the training jets', `${2 - left.length}/2`, this.airTarget(this.nearest(left, player.flight.pos), 'Trainer'))
      if (left.length === 0) {
        sim.tutorialStep = 'flares'
        sim.tutorialStepTimer = 0
        sim.tutorialTrainingMissileFired = false
        player.flareCharges = player.maxFlares
        player.flareCooldown = 0
        sim.soundQueue.push({ kind: 'unlock_chime' })
        sim.pushRadio('Ridge', 'Good hits. Dummy missile coming: flares when it beeps, then splash me.', 'blue')
        sim.setCheckpoint(player.flight.pos, player.flight.heading, 'Flares')
        const fwd = qForward(player.flight.quat)
        const vPos = v3Add(player.flight.pos, v3Scale(v3Norm([fwd[0], 0, fwd[2]]), 700))
        vPos[1] = Math.max(sampleFloorHeight('pacific', vPos[0], vPos[2]) + 150, 260)
        sim.spawnBotJet({
          id: 'instructor-viper',
          handle: 'ridge_s',
          team: 'red',
          archetype: 'turn_fighter',
          airframe: 'f14',
          livery: 'navy_blue',
          pos: vPos,
          skill: 0.52,
          isInstructor: true,
          hpOverride: 64,
          group: 'instructor',
        })
      }
      return
    }

    const ridge = sim.jets.find((j) => j.id === 'instructor-viper')
    const evaded = player.missilesEvaded >= 1
    // The dummy missile: fired a moment after the step starts, and again if it is not flared.
    const live = sim.missiles.some((m) => m.isTrainingMissile && !m.divertedByFlare)
    if (!evaded && !live && player.alive) {
      this.refire -= dt
      if (this.refire <= 0) {
        if (sim.tutorialTrainingMissileFired) sim.showBanner('Again: flares when it beeps', 2)
        sim.tutorialTrainingMissileFired = true
        this.refire = 2.5
        const fwd = qForward(player.flight.quat)
        const launchPos = v3Add(player.flight.pos, v3Scale(fwd, -540))
        launchPos[1] = Math.max(130, player.flight.pos[1] + 25)
        sim.missiles.push({
          id: sim.newId(),
          ownerId: 'training-launcher',
          team: 'red',
          weapon: 'sidewinder',
          targetId: player.id,
          targetIsGround: false,
          pos: launchPos,
          vel: v3Scale(fwd, 250),
          dir: [...fwd],
          speed: 250,
          life: 0,
          maxLife: 7.5,
          divertedByFlare: false,
          flareTargetPos: null,
          nearEvadeChecked: false,
          isTrainingMissile: true,
        })
      }
    }
    this.objective(
      evaded ? 'Splash Ridge' : 'Flare the dummy missile',
      evaded ? '' : 'Flares',
      evaded ? this.airTarget(ridge?.alive ? ridge : null, 'Ridge') : null,
    )
    if (!ridge?.alive && evaded) {
      sim.tutorialStep = 'complete'
      sim.soundQueue.push({ kind: 'unlock_chime' })
      sim.finishSortie(true, 'Combat qualified. Open Sky and the F/A-18 unlocked.')
    }
  }
}

// ---------------------------------------------------------------- 4. Canyon run
class CanyonRun extends BaseMission {
  private gates: SkyRing[] = []

  setup(): void {
    const sim = this.sim
    const sx = canyonCenterX(2180)
    sim.placePlayer([sx, sampleFloorHeight('canyon', sx, 2180) + 100, 2180], sim.headingToward([sx, 0, 2180], [canyonCenterX(1850), 0, 1850]))
    const gateZs = [1650, 1050, 420, -240, -900, -1520]
    this.gates = gateZs.map((z, idx) => {
      const gx = canyonCenterX(z)
      return { id: idx + 1, pos: [gx, sampleFloorHeight('canyon', gx, z) + 92, z], radius: 95, passed: false, isCanyonGate: true }
    })
    sim.rings = this.gates
    const bunker = sim.groundTargets.find((g) => g.id === 'canyon-bunker')
    if (bunker) bunker.hp = bunker.maxHp = 140
    sim.getPlayer()!.selectedWeapon = 'agm88'
    sim.getPlayer()!.spawnShield = sim.difficulty.spawnShieldSec
    this.setPhase('gates')
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    if (this.phase === 'gates') {
      // A gate flown past (not through) is missed; the run carries on.
      for (const g of this.gates) {
        if (!g.passed && player.flight.pos[2] < g.pos[2] - 140) g.passed = true
      }
      const done = this.passRings(player, this.gates, 42, 2)
      this.objective('Fly the canyon gates', `${done}/${this.gates.length}`, this.ringTarget(this.gates, 'Gate'))
      if (done >= 3) {
        if (this.group('guard').length === 0) {
          const n = this.pick(1, 2, 2)
          const arch: PilotArchetype[] = ['canyon_hugger', 'turn_fighter', 'boom_zoom']
          for (let i = 0; i < n; i++) {
            const z = -1700 - i * 220
            const x = canyonCenterX(z) + (i % 2 === 0 ? -80 : 80)
            this.spawnEnemy({ group: 'guard', pos: [x, sampleFloorHeight('canyon', x, z) + 200, z], archetype: arch[i]!, skill: this.skill(-0.04) })
          }
          sim.pushRadio('Ridge', 'Bandits up at the far end. Stay low, they lose you in the walls.', 'blue')
        }
      }
      if (this.gates.every((g) => g.passed) || player.flight.pos[2] < -1580) {
        const last = this.gates[this.gates.length - 1]!
        sim.setCheckpoint(last.pos, sim.headingToward(last.pos, [canyonCenterX(-2050), 0, -2050]), 'Bunker approach')
        player.ammo.agm88 = Math.max(player.ammo.agm88, player.stats.agm88Max)
        this.setPhase('strike')
        sim.pushRadio('Ridge', 'Bunker ahead. Strike missile: press 4, hold it in the ring, fire.', 'blue')
      }
      return
    }
    const bunker = sim.groundTargets.find((g) => g.id === 'canyon-bunker')
    if (this.phase === 'strike') {
      this.objective('Destroy the bunker', bunker ? `${Math.round((bunker.hp / bunker.maxHp) * 100)}%` : '', this.groundTarget(bunker))
      if (!bunker?.alive) {
        sim.samsSilenced = true
        sim.rings = []
        this.setPhase('climb')
        sim.pushRadio('Ridge', 'Bunker down and the SAM net with it. Climb out!', 'blue')
      }
      return
    }
    const climbTo: Vec3 = [player.flight.pos[0], 420, player.flight.pos[2] - 300]
    this.objective('Climb out of the canyon', `${Math.round(player.flight.pos[1] * 3.28)} / 1150 ft`, { pos: climbTo, kind: 'fly', label: 'Climb' })
    if (player.alive && player.flight.pos[1] > 350) sim.finishSortie(true, 'Bunker destroyed and a clean climb out.')
  }
}

// ---------------------------------------------------------------- 5. Cargo escort
class CargoEscort extends BaseMission {
  private waves = 0

  setup(): void {
    const sim = this.sim
    sim.placePlayer([60, 360, 1420], 0)
    sim.awacs = {
      active: true,
      label: 'Cargo',
      pos: [0, 340, 1280],
      vel: [0, 0, -56],
      quat: [0, 0, 0, 1],
      hp: 460,
      maxHp: 460,
      waypointIdx: 0,
      waypoints: [
        [Math.sin(600 * 0.0012) * 280, 350, 600],
        [Math.sin(-200 * 0.0012) * 280, 370, -200],
        [Math.sin(-1100 * 0.0012) * 280, 385, -1100],
        [0, 410, -2050],
      ],
    }
    this.spawnWingman('kestrel_1', [-95, 360, 1340])
    sim.getPlayer()!.spawnShield = sim.difficulty.spawnShieldSec
  }

  private spawnWave(): void {
    const sim = this.sim
    this.waves++
    const n = this.waves === 1 ? this.pick(1, 2, 2) : this.waves === 2 ? this.pick(2, 2, 3) : this.pick(1, 2, 3)
    const ahead = sim.awacs.pos[2] - 2100
    const arch: PilotArchetype[] = ['turn_fighter', 'boom_zoom', 'bvr_sniper']
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 360
      this.spawnEnemy({
        group: `wave${this.waves}`,
        pos: [x, 480 + i * 40, Math.max(-2600, ahead)],
        archetype: arch[(i + this.waves) % arch.length]!,
        livery: 'arctic_camo',
        facing: sim.awacs.pos,
      })
    }
    const a = sim.awacs
    if (this.waves > 1) {
      sim.setCheckpoint([a.pos[0] + 120, a.pos[1] + 40, a.pos[2] + 420], sim.headingToward(a.pos, [a.pos[0], 0, a.pos[2] - 1000]), `Wave ${this.waves}`)
    }
    sim.pushRadio('Cargo', this.waves === 1 ? 'Contacts north. Here they come.' : `Wave ${this.waves} inbound!`, 'blue')
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    if (sim.awacs.hp <= 0) {
      sim.awacs.active = false
      sim.spawnExplosion(sim.awacs.pos, 48, 'jet')
      sim.finishSortie(false, 'The cargo plane was shot down')
      return
    }
    // Waves come on a clock along the route (or as soon as the last one is down).
    const due = [6, 32, 60][this.waves]
    if (due !== undefined && (sim.time > due || (this.waves > 0 && this.cleared(`wave${this.waves}`) && sim.time > due - 12))) {
      this.spawnWave()
    }
    const enemies = sim.jets.filter((j) => j.team === 'red' && j.alive)
    const hull = Math.round((sim.awacs.hp / sim.awacs.maxHp) * 100)
    const arrived = sim.awacs.waypointIdx >= sim.awacs.waypoints.length
    this.objective(
      enemies.length ? 'Guard the cargo plane' : 'Stay with the cargo plane',
      `${hull}% · wave ${Math.max(1, this.waves)}/3`,
      this.airTarget(this.nearest(enemies, sim.awacs.pos)) ?? { pos: sim.awacs.pos, vel: sim.awacs.vel, kind: 'protect', id: 'awacs', label: 'Cargo' },
    )
    if (this.waves === 3 && enemies.length === 0 && arrived) {
      sim.finishSortie(true, 'The cargo plane made it through the pass.')
    }
  }
}

// ---------------------------------------------------------------- 6. Eclipse
class Eclipse extends BaseMission {
  setup(): void {
    this.spawnWingman('kestrel_1', [120, 260, 1140])
    this.setPhase('launch')
    this.sim.getPlayer()!.spawnShield = this.sim.difficulty.spawnShieldSec
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    // The wingmen come one at a time: the second when the first is down (or after a while).
    const spawnPhantom = (i: number) =>
      this.spawnEnemy({
        group: 'phantoms',
        handle: `phantom_${i + 2}`,
        pos: [(i - 0.5) * 520, 460 + i * 30, Math.min(-600, player.flight.pos[2] - 1900)],
        archetype: i === 0 ? 'turn_fighter' : 'boom_zoom',
        airframe: 'su57',
        livery: 'eclipse_ace',
        skill: this.skill(this.pick(-0.04, -0.04, -0.1)),
        hp: this.pick(115, 115, 90),
      })
    if (this.phase === 'launch' && sim.time > 3) {
      spawnPhantom(0)
      this.setPhase('phantoms')
    }
    if (this.phase === 'phantoms' && this.group('phantoms').length === 1 && (this.cleared('phantoms') || this.phaseTime > 30)) {
      spawnPhantom(1)
      sim.pushRadio('Kestrel', 'Second Phantom inbound.', 'blue')
    }
    if (this.phase === 'phantoms') {
      const left = this.alive('phantoms')
      const down = this.group('phantoms').length - left.length
      this.objective('Shoot down the Phantom wingmen', `${down}/2`, this.airTarget(this.nearest(left, player.flight.pos)))
      if (left.length === 0 && this.group('phantoms').length === 2) {
        sim.setCheckpoint([0, 440, 600], 0, 'Eclipse')
        this.spawnEnemy({
          group: 'eclipse',
          handle: 'ECLIPSE',
          pos: [0, 520, Math.min(-600, player.flight.pos[2] - 1900)],
          archetype: 'eclipse_boss',
          airframe: 'darkstar',
          livery: 'eclipse_ace',
          skill: this.pick(0.74, 0.84, 0.8),
          hp: this.pick(220, 230, 170),
          boss: true,
        })
        sim.pushRadio('ECLIPSE', 'Not bad. My turn.', 'red')
        this.setPhase('eclipse')
      }
      return
    }
    if (this.phase === 'eclipse') {
      const boss = this.alive('eclipse')[0] ?? null
      this.objective('Beat Eclipse', boss ? `${Math.round((boss.hp / boss.maxHp) * 100)}%` : '', this.airTarget(boss, 'ECLIPSE'))
      if (!boss) sim.finishSortie(true, 'Eclipse is down. His squadron will remember.')
    }
  }
}

// ---------------------------------------------------------------- 7. Intercept
class Intercept extends BaseMission {
  private waves = 0
  private wavesTotal = 2

  setup(): void {
    this.carrierTarget()
    this.wavesTotal = 3
    this.spawnWingman('kestrel_1', [140, 240, 1180])
    this.sim.getPlayer()!.spawnShield = this.sim.difficulty.spawnShieldSec
  }

  private spawnWave(): void {
    const sim = this.sim
    this.waves++
    const carrier = this.carrierTarget().pos
    const target: Vec3 = [carrier[0], 0, carrier[2]]
    const origins: Vec3[] =
      this.waves === 1
        ? [
            [-300, 560, -2700],
            [320, 600, -2820],
          ]
        : this.waves === 2
          ? [
              [1900, 620, -2300],
              [2150, 580, -2050],
            ]
          : [
              [-2000, 600, -2200],
              [-2250, 640, -1900],
            ]
    for (const o of origins) this.spawnBomber(`bombers${this.waves}`, o, [target[0], o[1], target[2]])
    const escorts = this.waves === 1 ? this.pick(0, 1, 1) : this.waves === 2 ? this.pick(1, 1, 2) : this.pick(1, 2, 2)
    for (let i = 0; i < escorts; i++) {
      const o = origins[i % origins.length]!
      this.spawnEnemy({ group: `escort${this.waves}`, pos: [o[0] + 200, o[1] + 120, o[2] + 250], archetype: i === 0 ? 'turn_fighter' : 'bvr_sniper' })
    }
    if (this.waves > 1) sim.setCheckpoint([carrier[0], 420, carrier[2] - 300], 0, `Wave ${this.waves}`)
    sim.pushRadio('Carrier', this.waves === 1 ? 'Two bombers, due north.' : `Wave ${this.waves}: bombers from the ${this.waves === 2 ? 'north-east' : 'north-west'}.`, 'blue')
  }

  onBomberRelease(bomber: JetEntity): void {
    const c = this.carrierTarget()
    c.hp = Math.max(0, c.hp - this.pick(26, 34, 45))
    this.sim.spawnExplosion([c.pos[0] + (this.sim.rng() - 0.5) * 60, c.pos[1] + 10, c.pos[2]], 40, 'bunker')
    this.sim.showBanner('The carrier is hit!', 2)
    this.sim.pushRadio('Carrier', c.hp > 0 ? `Bombs on the deck. Hull ${Math.round(c.hp)}%.` : 'We are going down!', 'blue')
    void bomber
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    const carrier = this.carrierTarget()
    if (carrier.hp <= 0) {
      sim.finishSortie(false, 'The carrier was sunk')
      return
    }
    if (this.waves === 0 && sim.time > 2.5) this.spawnWave()
    else if (this.waves > 0 && this.waves < this.wavesTotal && ((this.cleared(`bombers${this.waves}`) && this.phaseTime > 14) || this.phaseTime > 38)) {
      this.phaseTime = 0
      this.spawnWave()
    }
    // The arrow points at the bomber closest to dropping.
    const bombers = sim.jets.filter((j) => j.role === 'bomber' && j.alive && !j.bombed)
    let urgent: JetEntity | null = null
    let best = Infinity
    for (const b of bombers) {
      const d = Math.hypot(b.flight.pos[0] - carrier.pos[0], b.flight.pos[2] - carrier.pos[2])
      if (d < best) {
        best = d
        urgent = b
      }
    }
    const escorts = sim.jets.filter((j) => j.team === 'red' && j.alive && j.role !== 'bomber')
    let stopped = 0
    let total = 0
    for (let w = 1; w <= this.wavesTotal; w++) {
      const g = this.group(`bombers${w}`)
      total += w <= this.waves ? g.length : 2
      stopped += g.filter((b) => !b.alive && !b.bombed).length
    }
    this.objective(
      'Stop the bombers',
      `${stopped}/${total} · carrier ${Math.round(carrier.hp)}%`,
      this.airTarget(urgent, 'Bomber') ?? this.airTarget(this.nearest(escorts, player.flight.pos)),
    )
    const allResolved = this.waves === this.wavesTotal && this.group(`bombers${this.waves}`).every((b) => !b.alive || b.bombed)
    const anyLeft = sim.jets.some((j) => j.role === 'bomber' && j.alive && !j.bombed)
    if (allResolved && !anyLeft) sim.finishSortie(true, 'The bomber raid is broken. The carrier holds.')
  }
}

// ---------------------------------------------------------------- 8. Radar strike
class RadarStrike extends BaseMission {
  private radars: GroundTarget[] = []
  private capSpawned = false

  private valleyX(z: number): number {
    return Math.sin(z * 0.0012) * 360
  }

  setup(): void {
    const sim = this.sim
    sim.samCeilingY = 380
    const z0 = 1500
    const x0 = this.valleyX(z0)
    sim.placePlayer([x0, sampleFloorHeight('glacier', x0, z0) + 210, z0], Math.PI * 0.02)
    sim.getPlayer()!.selectedWeapon = 'agm88'
    sim.getPlayer()!.spawnShield = sim.difficulty.spawnShieldSec
    const mk = (id: string, x: number, z: number, label: string): GroundTarget => ({
      id,
      kind: 'radar',
      team: 'red',
      label,
      pos: [x, sampleTerrainHeight('glacier', x, z), z],
      radius: 34,
      hp: 260,
      maxHp: 260,
      alive: true,
      samCooldown: 0,
      armoured: true,
    })
    const existing = sim.groundTargets.find((g) => g.id === 'glacier-radar-1')
    if (existing) {
      existing.hp = existing.maxHp = 260
      existing.label = 'Radar Bravo'
      existing.armoured = true
    }
    this.radars = [mk('radar-alpha', this.valleyX(200) + 90, 200, 'Radar Alpha'), existing ?? mk('radar-bravo', -520, -900, 'Radar Bravo'), mk('radar-charlie', this.valleyX(-2500) + 40, -2500, 'Radar Charlie')]
    for (const r of this.radars) if (!sim.groundTargets.includes(r)) sim.groundTargets.push(r)
    for (const [i, z] of [-300, -1500].entries()) {
      const x = this.valleyX(z) + (i === 0 ? 640 : -640)
      sim.groundTargets.push({
        id: `sam-ridge-${i + 1}`,
        kind: 'sam',
        team: 'red',
        label: `SAM ${i === 0 ? 'East' : 'West'}`,
        pos: [x, sampleTerrainHeight('glacier', x, z), z],
        radius: 26,
        hp: 90,
        maxHp: 90,
        alive: true,
        samCooldown: 4,
      })
    }
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    if (!this.capSpawned && (sim.time > 14 || this.radars[0]!.alive === false)) {
      this.capSpawned = true
      const n = this.pick(1, 2, 2)
      for (let i = 0; i < n; i++) {
        this.spawnEnemy({ group: 'cap', pos: [this.valleyX(-1600) + (i - 1) * 300, 520, -1600 - i * 200], archetype: i === 1 ? 'boom_zoom' : 'turn_fighter', livery: 'arctic_camo' })
      }
      sim.pushRadio('Ridge', 'Interceptors scrambled from the north.', 'blue')
    }
    const left = this.radars.filter((r) => r.alive)
    const next = left.sort((a, b) => b.pos[2] - a.pos[2])[0]
    const down = this.radars.length - left.length
    if (down > this.sim.checkpointsReached && down < this.radars.length && next) {
      const prev = this.radars.find((r) => !r.alive && !this.radioOnce.has(`cp-${r.id}`))
      if (prev) {
        this.radioOnce.add(`cp-${prev.id}`)
        const at: Vec3 = [prev.pos[0], sampleFloorHeight('glacier', prev.pos[0], prev.pos[2]) + 230, prev.pos[2]]
        sim.setCheckpoint(at, sim.headingToward(at, next.pos), prev.label)
        player.ammo.agm88 = Math.min(player.stats.agm88Max, player.ammo.agm88 + 2)
        const n = this.pick(0, 1, 1)
        for (let i = 0; i < n; i++) {
          this.spawnEnemy({ group: `cap-${prev.id}`, pos: [this.valleyX(next.pos[2] - 1200) + (i - 0.5) * 300, 520, next.pos[2] - 1200], archetype: 'turn_fighter', livery: 'arctic_camo' })
        }
      }
    }
    this.objective('Destroy the radar sites', `${down}/${this.radars.length}`, this.groundTarget(next))
    if (left.length === 0) sim.finishSortie(true, 'All three radar sites are down. The pass is blind.')
  }
}

// ---------------------------------------------------------------- 9. Carrier defence
class CarrierDefence extends BaseMission {
  private wave = 0
  private gap = 0

  setup(): void {
    this.carrierTarget()
    this.spawnWingman('kestrel_1', [140, 240, 1180])
    this.spawnWingman('talon_x', [-160, 280, 1150], 'boom_zoom')
    this.sim.getPlayer()!.spawnShield = this.sim.difficulty.spawnShieldSec
  }

  onBomberRelease(): void {
    const c = this.carrierTarget()
    c.hp = Math.max(0, c.hp - this.pick(20, 26, 34))
    this.sim.spawnExplosion([c.pos[0] + (this.sim.rng() - 0.5) * 60, c.pos[1] + 10, c.pos[2]], 40, 'bunker')
    this.sim.showBanner('The carrier is hit!', 2)
  }

  private spawnWave(): void {
    const sim = this.sim
    this.wave++
    const carrier = this.carrierTarget().pos
    const g = `w${this.wave}`
    if (this.wave === 1) {
      const n = this.pick(2, 3, 3)
      for (let i = 0; i < n; i++) this.spawnEnemy({ group: g, pos: [(i - 1) * 380, 480, -2000 - i * 150], archetype: i === 1 ? 'boom_zoom' : 'turn_fighter' })
      sim.pushRadio('Carrier', 'First wave: fighters, north.', 'blue')
    } else if (this.wave === 2) {
      for (const o of [
        [2600, 560, -500],
        [2750, 600, -200],
      ] as Vec3[])
        this.spawnBomber(g, o, [carrier[0], o[1], carrier[2]])
      const n = this.pick(1, 2, 2)
      for (let i = 0; i < n; i++) this.spawnEnemy({ group: g, pos: [2300, 640, -700 + i * 300], archetype: 'turn_fighter' })
      sim.pushRadio('Carrier', 'Second wave from the east: bombers with cover.', 'blue')
    } else {
      const nb = this.pick(2, 3, 3)
      for (let i = 0; i < nb; i++) {
        const o: Vec3 = [-2300 + i * 260, 600, -1800 - i * 200]
        this.spawnBomber(g, o, [carrier[0], o[1], carrier[2]])
      }
      this.spawnEnemy({ group: g, handle: 'jackal_ace', pos: [-1900, 700, -2100], archetype: 'boom_zoom', skill: this.skill(0.08) })
      if (this.sim.difficulty.id === 'hard') this.spawnEnemy({ group: g, pos: [-2100, 640, -1500], archetype: 'bvr_sniper' })
      sim.pushRadio('Carrier', 'Last wave, north-west. Everything they have.', 'blue')
    }
    if (this.wave > 1) sim.setCheckpoint([carrier[0], 420, carrier[2] - 300], 0, `Wave ${this.wave}`)
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    const carrier = this.carrierTarget()
    if (carrier.hp <= 0) {
      sim.finishSortie(false, 'The carrier was sunk')
      return
    }
    const current = `w${this.wave}`
    if (this.wave === 0 && sim.time > 7) this.spawnWave()
    else if (this.wave > 0 && this.wave < 3) {
      const done = this.group(current).every((j) => !j.alive || j.bombed)
      if (done || this.phaseTime > 70) {
        this.gap += dt
        if (this.gap > 4 || this.phaseTime > 70) {
          this.gap = 0
          this.phaseTime = 0
          this.spawnWave()
        }
      }
    }
    const live = this.alive(current).filter((j) => !j.bombed)
    const bombers = live.filter((j) => j.role === 'bomber')
    const pickFrom = bombers.length ? bombers : live
    this.objective(
      'Defend the carrier',
      `Wave ${Math.max(1, this.wave)}/3 · ${Math.round(carrier.hp)}%`,
      this.airTarget(this.nearest(pickFrom, bombers.length ? carrier.pos : player.flight.pos)) ?? { pos: carrier.pos, kind: 'protect', id: carrier.id, label: 'Carrier' },
    )
    if (this.wave === 3 && this.group('w3').every((j) => !j.alive || j.bombed)) {
      sim.finishSortie(true, 'Three waves beaten. The carrier holds.')
    }
  }
}

// ---------------------------------------------------------------- 10. Night storm
class NightStorm extends BaseMission {
  private reinforced = false

  setup(): void {
    this.spawnWingman('kestrel_1', [120, 260, 1300])
    this.sim.getPlayer()!.spawnShield = this.sim.difficulty.spawnShieldSec
    for (const id of ['oilrig-alpha', 'oilrig-bravo']) {
      const rig = this.sim.groundTargets.find((g) => g.id === id)
      if (rig) {
        rig.hp = rig.maxHp = 240
        rig.armoured = true
      }
    }
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    if (this.group('guard').length === 0 && sim.time > 9) {
      const n = 2
      for (let i = 0; i < n; i++) this.spawnEnemy({ group: 'guard', pos: [-300 + i * 420, 420, -1300 - i * 200], archetype: i === 1 ? 'boom_zoom' : 'turn_fighter', livery: 'eclipse_ace' })
      sim.pushRadio('Ridge', 'Guard fighters over the rigs.', 'blue')
    }
    const rigs = sim.groundTargets.filter((g) => g.kind === 'oilrig')
    const rigsLeft = rigs.filter((r) => r.alive)
    if (!this.reinforced && rigsLeft.length < rigs.length) {
      this.reinforced = true
      const down = rigs.find((r) => !r.alive)!
      sim.setCheckpoint([down.pos[0], 380, down.pos[2] + 900], 0, down.label)
      player.ammo.agm88 = Math.min(player.stats.agm88Max, player.ammo.agm88 + 2)
      const n = 1
      for (let i = 0; i < n; i++) this.spawnEnemy({ group: 'reinforce', pos: [600 - i * 400, 500, -2200], archetype: 'turn_fighter', livery: 'eclipse_ace' })
      if (n) sim.pushRadio('Ridge', 'More of them coming in from the north.', 'blue')
    }
    const guards = sim.jets.filter((j) => j.team === 'red' && j.alive)
    if (rigsLeft.length) {
      const next = rigsLeft.sort((a, b) => v3Dist(a.pos, player.flight.pos) - v3Dist(b.pos, player.flight.pos))[0]
      this.objective('Destroy the oil rigs', `${rigs.length - rigsLeft.length}/${rigs.length}`, this.groundTarget(next))
    } else {
      if (!this.radioOnce.has('rigs-done')) {
        this.say('rigs-done', 'Ridge', 'Both rigs burning. Now clear the sky.')
        sim.setCheckpoint([0, 400, -300], 0, 'Rigs down')
      }
      this.objective('Clear the guard fighters', `${guards.length} left`, this.airTarget(this.nearest(guards, player.flight.pos)))
      if (guards.length === 0 && this.group('guard').length > 0) sim.finishSortie(true, 'Rigs burning, sky clear. Home before the storm breaks.')
    }
  }
}

// ---------------------------------------------------------------- 11. Ace duels
class AceDuels extends BaseMission {
  private duel = 0
  private gap = 0
  private readonly aces: Array<{ handle: string; archetype: PilotArchetype; livery: LiveryId }> = [
    { handle: 'VIPER', archetype: 'turn_fighter', livery: 'desert_sand' },
    { handle: 'HALO', archetype: 'boom_zoom', livery: 'arctic_camo' },
    { handle: 'SABLE', archetype: 'bvr_sniper', livery: 'eclipse_ace' },
  ]

  private valleyX(z: number): number {
    return Math.sin(z * 0.0012) * 360
  }

  setup(): void {
    const z0 = 1300
    this.sim.placePlayer([this.valleyX(z0), 470, z0], 0)
    this.sim.getPlayer()!.spawnShield = this.sim.difficulty.spawnShieldSec
  }

  private nextDuel(player: JetEntity): void {
    const ace = this.aces[this.duel]!
    this.duel++
    const z = player.flight.pos[2] - 2000
    const zc = Math.max(-2400, z)
    this.spawnEnemy({
      group: `ace${this.duel}`,
      handle: ace.handle,
      pos: [this.valleyX(zc), 560, zc],
      archetype: ace.archetype,
      livery: ace.livery,
      skill: this.skill(0.02 + this.duel * 0.04),
      hp: this.pick(140, 160, 180),
      role: 'ace',
    })
    const cp: Vec3 = [player.flight.pos[0], Math.max(420, player.flight.pos[1]), player.flight.pos[2]]
    if (this.duel > 1) this.sim.setCheckpoint(cp, player.flight.heading, ace.handle)
    this.sim.pushRadio(ace.handle, ['Let us dance.', 'Look up.', 'I see you from here.'][this.duel - 1]!, 'red')
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    if (this.duel === 0 && this.sim.time > 3) this.nextDuel(player)
    const current = this.alive(`ace${this.duel}`)[0] ?? null
    if (this.duel > 0 && !current) {
      if (this.duel >= this.aces.length) {
        this.sim.finishSortie(true, 'Three aces beaten, one at a time.')
        return
      }
      this.gap += dt
      if (this.gap > 3 && player.alive) {
        this.gap = 0
        this.nextDuel(player)
      }
    }
    const done = Math.max(0, this.duel - (current ? 1 : 0))
    this.objective(current ? `Beat ${current.handle}` : 'Next ace incoming', `${done}/3`, this.airTarget(current))
  }
}

// ---------------------------------------------------------------- 12. Stormcrow (final boss)
class Stormcrow extends BaseMission {
  setup(): void {
    const sim = this.sim
    this.spawnWingman('kestrel_1', [120, 280, 1300])
    sim.getPlayer()!.spawnShield = sim.difficulty.spawnShieldSec
    sim.fortress = {
      pos: [850, 560, -700],
      heading: 0,
      speed: 38,
      orbitCenter: [0, 560, -700],
      orbitRadius: 850,
      angle: 0,
      phase: 1,
      missileCooldown: 6,
    }
    const part = (id: string, kind: GroundTarget['kind'], label: string, mount: Vec3, radius: number, hp: number, shielded: boolean): GroundTarget => ({
      id,
      kind,
      team: 'red',
      label,
      pos: v3Add(sim.fortress!.pos, mount),
      radius,
      hp,
      maxHp: hp,
      alive: true,
      samCooldown: 2 + sim.rng() * 2,
      airborne: true,
      mount,
      shielded,
    })
    const th = this.pick(90, 100, 120)
    const eh = this.pick(180, 210, 240)
    sim.groundTargets.push(
      part('crow-turret-1', 'turret', 'Flak turret', [-70, 16, -12], 14, th, false),
      part('crow-turret-2', 'turret', 'Flak turret', [70, 16, -12], 14, th, false),
      part('crow-turret-3', 'turret', 'Flak turret', [-38, -12, 34], 14, th, false),
      part('crow-turret-4', 'turret', 'Flak turret', [38, -12, 34], 14, th, false),
      part('crow-engine-1', 'engine', 'Engine', [-96, 0, 30], 22, eh, true),
      part('crow-engine-2', 'engine', 'Engine', [96, 0, 30], 22, eh, true),
      part('crow-core', 'core', 'Core', [0, -18, 4], 26, this.pick(260, 300, 360), true),
    )
    this.setPhase('turrets')
  }

  private parts(kind: GroundTarget['kind']): GroundTarget[] {
    return this.sim.groundTargets.filter((g) => g.kind === kind)
  }

  private fortressCheckpoint(label: string): void {
    const f = this.sim.fortress!
    const away = v3Norm(v3Sub([0, 0, 1500], [f.pos[0], 0, f.pos[2]]))
    const at: Vec3 = [f.pos[0] + away[0] * 1500, 650, f.pos[2] + away[2] * 1500]
    this.sim.setCheckpoint(at, this.sim.headingToward(at, f.pos), label)
  }

  private nearestPart(kind: GroundTarget['kind'], from: Vec3): GroundTarget | undefined {
    return this.parts(kind)
      .filter((g) => g.alive)
      .sort((a, b) => v3Dist(a.pos, from) - v3Dist(b.pos, from))[0]
  }

  update(player: JetEntity, dt: number): void {
    this.tick(dt)
    this.briefFollowUp()
    const sim = this.sim
    const f = sim.fortress!
    if (this.phase === 'turrets') {
      if (this.group('escort1').length === 0 && sim.time > 6) {
        const n = 1
        for (let i = 0; i < n; i++) this.spawnEnemy({ group: 'escort1', pos: [f.pos[0] + (i - 0.5) * 400, 620, f.pos[2] + 500], archetype: 'turn_fighter', livery: 'eclipse_ace' })
      }
      const left = this.parts('turret').filter((g) => g.alive)
      this.objective('Destroy the flak turrets', `${4 - left.length}/4`, this.groundTarget(this.nearestPart('turret', player.flight.pos)))
      if (left.length === 0) {
        f.phase = 2
        for (const e of this.parts('engine')) e.shielded = false
        this.fortressCheckpoint('Engines')
        sim.pushRadio('Ridge', 'Turrets down, engines exposed. It will fire missiles now: flares ready.', 'blue')
        const n = this.pick(0, 1, 1)
        for (let i = 0; i < n; i++) this.spawnEnemy({ group: 'escort2', pos: [f.pos[0], 680, f.pos[2] - 600 - i * 200], archetype: 'boom_zoom', livery: 'eclipse_ace' })
        this.setPhase('engines')
      }
      return
    }
    if (this.phase === 'engines') {
      const left = this.parts('engine').filter((g) => g.alive)
      this.objective('Destroy the engines', `${2 - left.length}/2`, this.groundTarget(this.nearestPart('engine', player.flight.pos)))
      if (left.length === 0) {
        f.phase = 3
        f.speed = 22
        const core = this.parts('core')[0]
        if (core) core.shielded = false
        this.fortressCheckpoint('Core')
        sim.pushRadio('ECLIPSE', 'Then I will finish this myself.', 'red')
        this.spawnEnemy({
          group: 'eclipse',
          handle: 'ECLIPSE',
          pos: [f.pos[0], f.pos[1] - 60, f.pos[2]],
          archetype: 'eclipse_boss',
          airframe: 'darkstar',
          livery: 'eclipse_ace',
          skill: this.pick(0.72, 0.84, 0.96),
          hp: this.pick(160, 200, 240),
          boss: true,
        })
        this.setPhase('core')
      }
      return
    }
    const core = this.parts('core')[0]
    this.objective('Destroy the core', core ? `${Math.round((core.hp / core.maxHp) * 100)}%` : '', this.groundTarget(core?.alive ? core : undefined))
    if (!core?.alive) {
      sim.spawnExplosion(f.pos, 120, 'bunker')
      for (const g of sim.groundTargets) if (g.airborne) g.alive = false
      sim.fortress = null
      sim.finishSortie(true, 'The Stormcrow is down. Campaign complete.')
    }
  }
}

export function createMissionScript(sim: SkyRaptorSim, def: CampaignMissionDef): MissionScript {
  switch (def.num) {
    case 1:
      return new FirstFlight(sim, def)
    case 2:
      return new BurnerAndGuns(sim, def)
    case 3:
      return new MissilesAndFlares(sim, def)
    case 4:
      return new CanyonRun(sim, def)
    case 5:
      return new CargoEscort(sim, def)
    case 6:
      return new Eclipse(sim, def)
    case 7:
      return new Intercept(sim, def)
    case 8:
      return new RadarStrike(sim, def)
    case 9:
      return new CarrierDefence(sim, def)
    case 10:
      return new NightStorm(sim, def)
    case 11:
      return new AceDuels(sim, def)
    default:
      return new Stormcrow(sim, def)
  }
}
