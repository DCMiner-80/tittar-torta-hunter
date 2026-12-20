// Instanced Munitions, Contrails, Flares, Explosions, Sky Rings, Ground Targets & AWACS (`src/assets/munitions.ts`).
// Uses InstancedMesh pools for buttery 60 FPS rendering of cannon tracers, missile smoke trails,
// blinding white-amber countermeasure flares, billboard fireball + smoke explosions, and debris spirals!

import * as THREE from 'three'
import type { AwacsEntity, GroundTarget, SkyRaptorSim } from '../engine/sim'
import { getFireballTexture, getGlowSpriteTexture, getSmokePuffTexture, getSoftPuffTexture } from './textures'

/** An explosion never covers more than this share of the camera's distance to it, so a blast
 * right next to the camera stays a fireball instead of a wall of colour. */
const EXPLOSION_MAX_SIZE_PER_METER = 0.45

const MAX_TRACERS = 260
const MAX_SMOKE = 480
const MAX_DEBRIS = 96

interface SmokeParticle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  maxAge: number
  scale: number
  warm: boolean
}

export class MunitionsAndFxPool {
  readonly root = new THREE.Group()

  private tracerMesh: THREE.InstancedMesh
  private smokeMesh: THREE.InstancedMesh
  private debrisMesh: THREE.InstancedMesh
  private missileGroup = new THREE.Group()
  private flareGroup = new THREE.Group()
  private explosionGroup = new THREE.Group()
  private ringGroup = new THREE.Group()
  private targetGroup = new THREE.Group()
  private awacsRig: { root: THREE.Group; dome: THREE.Mesh }

  private smokePool: SmokeParticle[] = []
  private smokeCursor = 0
  private debrisPool: SmokeParticle[] = []
  private debrisCursor = 0
  private seenExplosionIds = new Set<number>()

  private missileMeshes = new Map<number, THREE.Group>()
  private flareSprites = new Map<number, THREE.Sprite>()
  private explosionMeshes = new Map<number, { group: THREE.Group; fire: THREE.Sprite; smoke: THREE.Sprite }>()
  private ringMeshes = new Map<number, THREE.Mesh>()
  private targetMeshes = new Map<string, THREE.Group>()

  private dummy = new THREE.Object3D()
  private tmpDir = new THREE.Vector3()
  private upAxis = new THREE.Vector3(0, 1, 0)
  private tmpColor = new THREE.Color()

  constructor() {
    // 1. Instanced 20mm Vulcan Cannon Tracers (glowing amber-white streaks!)
    const tracerGeo = new THREE.CylinderGeometry(0.18, 0.18, 18, 5)
    const tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffe48a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS)
    this.tracerMesh.frustumCulled = false
    this.tracerMesh.count = 0
    this.root.add(this.tracerMesh)

    // 2. Instanced Missile Contrail & Flare Smoke Puffs: soft round billboards turned to the camera
    // (low-poly balls read as hard white polygons whenever a trail passes near the camera)
    const smokeGeo = new THREE.PlaneGeometry(2, 2)
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: getSoftPuffTexture(),
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE)
    this.smokeMesh.frustumCulled = false
    this.smokeMesh.count = 0
    this.root.add(this.smokeMesh)

    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokePool.push({ x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0, age: 99, maxAge: 1, scale: 1, warm: false })
    }

    // 3. Instanced Burning Debris Chunks (small, so a burst near the camera stays specks, not shards)
    const debrisGeo = new THREE.TetrahedronGeometry(0.75, 0)
    const debrisMat = new THREE.MeshBasicMaterial({ color: 0xc4521c })
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS)
    this.debrisMesh.frustumCulled = false
    this.debrisMesh.count = 0
    this.root.add(this.debrisMesh)
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debrisPool.push({ x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0, age: 99, maxAge: 1, scale: 1, warm: true })
    }

    this.root.add(this.missileGroup, this.flareGroup, this.explosionGroup, this.ringGroup, this.targetGroup)

    // 4. Allied AWACS Escort Rig (M5 Glacier Escort!)
    this.awacsRig = buildAwacsRig()
    this.awacsRig.root.visible = false
    this.root.add(this.awacsRig.root)
  }

  private emitSmoke(x: number, y: number, z: number, scale: number, maxAge: number, warm: boolean): void {
    const p = this.smokePool[this.smokeCursor]!
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE
    p.x = x
    p.y = y
    p.z = z
    p.vx = (Math.random() - 0.5) * 4
    p.vy = 1.5 + Math.random() * 2.5
    p.vz = (Math.random() - 0.5) * 4
    p.age = 0
    p.maxAge = maxAge
    p.scale = scale
    p.warm = warm
  }

  private emitDebrisBurst(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.debrisPool[this.debrisCursor]!
      this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS
      const ang = Math.random() * Math.PI * 2
      const spd = 25 + Math.random() * 45
      p.x = x
      p.y = y
      p.z = z
      p.vx = Math.cos(ang) * spd
      p.vy = 20 + Math.random() * 60
      p.vz = Math.sin(ang) * spd
      p.age = 0
      p.maxAge = 1.2 + Math.random() * 0.8
      p.scale = 0.7 + Math.random() * 0.6
      p.warm = true
    }
  }

  resetMapTargets(): void {
    for (const g of this.targetMeshes.values()) this.targetGroup.remove(g)
    this.targetMeshes.clear()
    for (const r of this.ringMeshes.values()) this.ringGroup.remove(r)
    this.ringMeshes.clear()
    for (const m of this.missileMeshes.values()) this.missileGroup.remove(m)
    this.missileMeshes.clear()
    for (const f of this.flareSprites.values()) this.flareGroup.remove(f)
    this.flareSprites.clear()
    for (const e of this.explosionMeshes.values()) this.explosionGroup.remove(e.group)
    this.explosionMeshes.clear()
    this.seenExplosionIds.clear()
  }

  update(sim: SkyRaptorSim, dt: number, time: number, camera?: THREE.Camera): void {
    const cameraPos = camera?.position
    // 1. Update Instanced Cannon Tracers
    let tCount = 0
    for (let i = 0; i < sim.cannons.length && tCount < MAX_TRACERS; i++) {
      const c = sim.cannons[i]!
      this.dummy.position.set(c.pos[0], c.pos[1], c.pos[2])
      this.tmpDir.set(c.vel[0], c.vel[1], c.vel[2]).normalize()
      this.dummy.quaternion.setFromUnitVectors(this.upAxis, this.tmpDir)
      this.dummy.scale.set(1, 1, 1)
      this.dummy.updateMatrix()
      this.tracerMesh.setMatrixAt(tCount++, this.dummy.matrix)
    }
    this.tracerMesh.count = tCount
    this.tracerMesh.instanceMatrix.needsUpdate = true

    // 2. Update Guided Missiles + Contrail Smoke Emitters
    const liveMissiles = new Set<number>()
    for (const m of sim.missiles) {
      liveMissiles.add(m.id)
      let mesh = this.missileMeshes.get(m.id)
      if (!mesh) {
        mesh = buildMissileMesh(m.weapon === 'amraam' ? 0x62b4ff : m.weapon === 'agm88' ? 0xf2a541 : 0xff7b47)
        this.missileGroup.add(mesh)
        this.missileMeshes.set(m.id, mesh)
      }
      mesh.position.set(m.pos[0], m.pos[1], m.pos[2])
      this.tmpDir.set(m.dir[0], m.dir[1], m.dir[2]).normalize()
      mesh.quaternion.setFromUnitVectors(this.upAxis, this.tmpDir)
      this.emitSmoke(m.pos[0] - m.dir[0] * 4, m.pos[1] - m.dir[1] * 4, m.pos[2] - m.dir[2] * 4, 2.2, 0.95, false)
    }
    for (const [id, mesh] of this.missileMeshes) {
      if (!liveMissiles.has(id)) {
        this.missileGroup.remove(mesh)
        this.missileMeshes.delete(id)
      }
    }

    // 3. Update Blinding White-Amber Countermeasure Flares + Spiraling Smoke Arcs
    const liveFlares = new Set<number>()
    const glowTex = getGlowSpriteTexture()
    for (const f of sim.flares) {
      liveFlares.add(f.id)
      let sp = this.flareSprites.get(f.id)
      if (!sp) {
        sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xfff0c2,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        )
        this.flareGroup.add(sp)
        this.flareSprites.set(f.id, sp)
      }
      sp.position.set(f.pos[0], f.pos[1], f.pos[2])
      const fade = Math.max(0, 1 - f.life / f.maxLife)
      const pulse = 1 + Math.sin(time * 38 + f.id) * 0.18
      sp.scale.set(16 * fade * pulse, 16 * fade * pulse, 1)
      sp.material.opacity = fade
      if (Math.random() < 0.65) {
        this.emitSmoke(f.pos[0], f.pos[1], f.pos[2], 1.7, 0.85, true)
      }
    }
    for (const [id, sp] of this.flareSprites) {
      if (!liveFlares.has(id)) {
        this.flareGroup.remove(sp)
        sp.material.dispose()
        this.flareSprites.delete(id)
      }
    }

    // 4. Update Fireball + Smoke Explosions (sonic booms are shown by the jet's vapor cone instead)
    const liveExplosions = new Set<number>()
    for (const ex of sim.explosions) {
      if (ex.kind === 'sonic') continue
      liveExplosions.add(ex.id)
      if (!this.seenExplosionIds.has(ex.id)) {
        this.seenExplosionIds.add(ex.id)
        if (ex.kind === 'jet' || ex.kind === 'bunker') {
          this.emitDebrisBurst(ex.pos[0], ex.pos[1], ex.pos[2], ex.kind === 'bunker' ? 22 : 14)
        }
      }
      let entry = this.explosionMeshes.get(ex.id)
      if (!entry) {
        const group = new THREE.Group()
        const smoke = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: getSmokePuffTexture(), transparent: true, depthWrite: false, opacity: 0 }),
        )
        const fire = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: getFireballTexture(), transparent: true, depthWrite: false }),
        )
        fire.material.rotation = Math.random() * Math.PI * 2
        smoke.material.rotation = Math.random() * Math.PI * 2
        group.add(smoke, fire)
        group.position.set(ex.pos[0], ex.pos[1], ex.pos[2])
        this.explosionGroup.add(group)
        entry = { group, fire, smoke }
        this.explosionMeshes.set(ex.id, entry)
      }
      const p = Math.min(1, ex.age / ex.duration)
      const easeOut = 1 - Math.pow(1 - p, 2.5)
      const camDist = cameraPos ? cameraPos.distanceTo(entry.group.position) : Infinity
      const cap = Math.max(2, camDist * EXPLOSION_MAX_SIZE_PER_METER)
      const fireSize = Math.min(cap, ex.radius * (0.45 + easeOut * 0.95))
      entry.fire.scale.set(fireSize, fireSize, 1)
      entry.fire.material.opacity = Math.max(0, Math.pow(1 - p, 1.6))
      const smokeSize = Math.min(cap * 1.2, ex.radius * (0.6 + easeOut * 1.5))
      entry.smoke.scale.set(smokeSize, smokeSize, 1)
      entry.smoke.material.opacity = Math.max(0, Math.min(1, p * 4) * (1 - p) * 0.75)
      entry.group.position.y = ex.pos[1] + easeOut * ex.radius * 0.25
    }
    for (const [id, entry] of this.explosionMeshes) {
      if (!liveExplosions.has(id)) {
        this.explosionGroup.remove(entry.group)
        entry.fire.material.dispose()
        entry.smoke.material.dispose()
        this.explosionMeshes.delete(id)
      }
    }

    // 5. Update Instanced Smoke & Debris Pools
    let sCount = 0
    for (let i = 0; i < MAX_SMOKE; i++) {
      const p = this.smokePool[i]!
      if (p.age >= p.maxAge) continue
      p.age += dt
      if (p.age >= p.maxAge) continue
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      const frac = p.age / p.maxAge
      this.dummy.position.set(p.x, p.y, p.z)
      const camDist = cameraPos ? cameraPos.distanceTo(this.dummy.position) : Infinity
      const sc = Math.min(p.scale * (0.65 + frac * 2.4) * (1 - frac * 0.45), camDist * 0.3)
      if (camera) this.dummy.quaternion.copy(camera.quaternion)
      else this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.set(sc, sc, sc)
      this.dummy.updateMatrix()
      this.smokeMesh.setMatrixAt(sCount, this.dummy.matrix)
      this.tmpColor.setHex(p.warm ? 0xffdfb0 : 0xeff5fc)
      this.smokeMesh.setColorAt(sCount, this.tmpColor)
      sCount++
    }
    this.smokeMesh.count = sCount
    this.smokeMesh.instanceMatrix.needsUpdate = true
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true

    let dCount = 0
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const p = this.debrisPool[i]!
      if (p.age >= p.maxAge) continue
      p.age += dt
      if (p.age >= p.maxAge) continue
      p.vy -= 28 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      this.dummy.position.set(p.x, p.y, p.z)
      // A chunk right in front of the lens would be a big orange triangle: skip it.
      if (cameraPos && cameraPos.distanceToSquared(this.dummy.position) < 64) continue
      const sc = p.scale * (1 - p.age / p.maxAge)
      this.dummy.rotation.set(time * 6 + i, time * 4 + i, 0)
      this.dummy.scale.set(sc, sc, sc)
      this.dummy.updateMatrix()
      this.debrisMesh.setMatrixAt(dCount++, this.dummy.matrix)
    }
    this.debrisMesh.count = dCount
    this.debrisMesh.instanceMatrix.needsUpdate = true

    // 6. Update Glowing Tutorial & Canyon Run Sky Rings!
    const liveRings = new Set<number>()
    for (const r of sim.rings) {
      if (r.passed) continue
      liveRings.add(r.id)
      let mesh = this.ringMeshes.get(r.id)
      if (!mesh) {
        const ringColor = r.isAfterburnerGate ? 0xffb347 : r.isCanyonGate ? 0x62b4ff : 0x6da34d
        mesh = new THREE.Mesh(
          new THREE.TorusGeometry(r.radius * 0.72, 3.2, 10, 28),
          new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: 0.85,
          }),
        )
        mesh.position.set(r.pos[0], r.pos[1], r.pos[2])
        this.ringGroup.add(mesh)
        this.ringMeshes.set(r.id, mesh)
      }
      mesh.rotation.z = time * 0.8 + r.id
    }
    for (const [id, mesh] of this.ringMeshes) {
      if (!liveRings.has(id)) {
        this.ringGroup.remove(mesh)
        this.ringMeshes.delete(id)
      }
    }

    // 7. Update Ground/Naval Targets (SAM sites, Fortified Valley Bunker, Offshore Oil Rigs!)
    for (const gt of sim.groundTargets) {
      if (gt.kind === 'carrier' || gt.airborne) continue // Carriers and the Stormcrow's parts have their own rigs
      let mesh = this.targetMeshes.get(gt.id)
      if (!mesh) {
        mesh = buildGroundTargetMesh(gt)
        this.targetGroup.add(mesh)
        this.targetMeshes.set(gt.id, mesh)
      }
      mesh.visible = gt.alive
      if (gt.alive) {
        const dish = mesh.getObjectByName('radar-spin')
        if (dish) dish.rotation.y = time * 2.4
      }
    }

    // 8. Update Allied AWACS (M5 Glacier Escort)
    this.updateAwacs(sim.awacs, time)
  }

  private updateAwacs(awacs: AwacsEntity, time: number): void {
    this.awacsRig.root.visible = awacs.active && awacs.hp > 0
    if (!this.awacsRig.root.visible) return
    this.awacsRig.root.position.set(awacs.pos[0], awacs.pos[1], awacs.pos[2])
    this.awacsRig.root.quaternion.set(awacs.quat[0], awacs.quat[1], awacs.quat[2], awacs.quat[3])
    this.awacsRig.dome.rotation.y = time * 2.2
  }
}

function buildMissileMesh(flameHex: number): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 6.2, 6),
    new THREE.MeshStandardMaterial({ color: 0xeaf0f5, roughness: 0.35, metalness: 0.4 }),
  )
  g.add(body)
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 1.3, 6),
    new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.4 }),
  )
  nose.position.y = 3.7
  g.add(nose)
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 3.2, 6),
    new THREE.MeshBasicMaterial({ color: flameHex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92 }),
  )
  flame.rotation.x = Math.PI
  flame.position.y = -4.2
  g.add(flame)
  return g
}

function buildGroundTargetMesh(gt: GroundTarget): THREE.Group {
  const g = new THREE.Group()
  g.position.set(gt.pos[0], gt.pos[1], gt.pos[2])
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x545a60, roughness: 0.72, metalness: 0.3 })
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.65, metalness: 0.45 })
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4646 })

  if (gt.kind === 'bunker') {
    // Fortified Mountain Valley Bunker (M4 canyon strike target)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(42, 54, 18, 8), steelMat)
    base.position.y = 9
    g.add(base)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), darkMat)
    dome.position.y = 16
    g.add(dome)
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 8, 10), beaconMat)
    vent.position.y = 43
    g.add(vent)
  } else if (gt.kind === 'oilrig') {
    // Offshore Oil-Rig Fortress Platform (Sunset Storm Archipelago!)
    for (const [lx, lz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]] as Array<[number, number]>) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.5, 42, 8), darkMat)
      leg.position.set(lx, 18, lz)
      g.add(leg)
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(64, 7, 64), steelMat)
    deck.position.y = 36
    g.add(deck)
    const derrick = new THREE.Mesh(new THREE.ConeGeometry(12, 34, 4), darkMat)
    derrick.position.set(-10, 56, -8)
    g.add(derrick)
    const dish = new THREE.Mesh(new THREE.BoxGeometry(16, 4, 2), beaconMat)
    dish.name = 'radar-spin'
    dish.position.set(14, 48, 12)
    g.add(dish)
  } else {
    // SAM Radar Emplacement on Canyon Cliff Rim
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(16, 19, 6, 8), steelMat)
    pad.position.y = 3
    g.add(pad)
    const turret = new THREE.Mesh(new THREE.BoxGeometry(10, 9, 10), darkMat)
    turret.position.y = 10
    g.add(turret)
    const dish = new THREE.Mesh(new THREE.BoxGeometry(14, 4.5, 1.8), beaconMat)
    dish.name = 'radar-spin'
    dish.position.y = 18
    g.add(dish)
  }
  return g
}

function buildAwacsRig(): { root: THREE.Group; dome: THREE.Mesh } {
  const root = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: 0xd0dce6, roughness: 0.45, metalness: 0.3 })
  const accent = new THREE.MeshStandardMaterial({ color: 0x3b6fa8, roughness: 0.4 })
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 28, 10), mat)
  body.rotation.x = Math.PI / 2
  root.add(body)
  const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.7, 5.2), mat)
  wing.position.set(0, 0, 1)
  root.add(wing)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.2, 4.4), accent)
  tail.position.set(0, 3.6, 12)
  root.add(tail)
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 1.2, 16), accent)
  dome.position.set(0, 5.4, 3)
  root.add(dome)
  return { root, dome }
}
