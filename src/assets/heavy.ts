// Heavy aircraft for the campaign: the enemy bomber (missions 7 and 9) and the Stormcrow flying
// fortress (mission 12). Both are original designs built from a few merged primitives, so each
// bomber costs two draw calls and the fortress about a dozen.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { AirframeId, LiveryId } from '../engine/progression'
import type { GroundTarget, JetEntity, SkyRaptorSim } from '../engine/sim'

/** The parts of a jet rig the scene uses: fighters (f22.ts) and bombers share it. */
export interface JetRigLike {
  root: THREE.Group
  airframe: AirframeId
  livery: LiveryId
  update(jet: JetEntity, time: number): void
}

function placed(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))
  m.setPosition(x, y, z)
  return geo.applyMatrix4(m)
}

function sweptWing(span: number, rootChord: number, tipChord: number, sweep: number, thickness: number): THREE.BufferGeometry {
  // Right-hand wing in x (span) / z (chord, +z aft); mirrored for the left.
  const shape = new THREE.Shape()
  shape.moveTo(0, -rootChord * 0.5)
  shape.lineTo(span, -rootChord * 0.5 + sweep)
  shape.lineTo(span, -rootChord * 0.5 + sweep + tipChord)
  shape.lineTo(0, rootChord * 0.5)
  shape.closePath()
  const right = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }).toNonIndexed()
  right.rotateX(Math.PI / 2)
  right.translate(0, thickness * 0.5, 0)
  right.clearGroups()
  const left = right.clone().scale(-1, 1, 1)
  // Mirroring flips the winding; swap two corners of every triangle so faces stay front-facing.
  for (const name of ['position', 'normal', 'uv']) {
    const attr = left.getAttribute(name) as THREE.BufferAttribute | undefined
    if (!attr) continue
    for (let i = 0; i < attr.count; i += 3) {
      for (let c = 0; c < attr.itemSize; c++) {
        const a = attr.getComponent(i, c)
        attr.setComponent(i, c, attr.getComponent(i + 2, c))
        attr.setComponent(i + 2, c, a)
      }
    }
  }
  return mergeGeometries([right, left])!
}

/** A four-engined enemy bomber, about twice a fighter's size, nose toward -Z like the jets. */
export function buildBomberRig(airframe: AirframeId, livery: LiveryId): JetRigLike {
  const root = new THREE.Group()
  const parts: THREE.BufferGeometry[] = [
    placed(new THREE.CylinderGeometry(2.6, 3.2, 36, 10), 0, 0, 0, Math.PI / 2).toNonIndexed(),
    placed(new THREE.ConeGeometry(2.6, 7, 10), 0, 0, -21.5, -Math.PI / 2).toNonIndexed(),
    placed(new THREE.ConeGeometry(3.2, 6, 10), 0, 0.6, 20.5, Math.PI / 2).toNonIndexed(),
    sweptWing(25, 11, 4.5, 9, 1.1),
    placed(sweptWing(9, 6, 2.5, 4, 0.7), 0, 1.2, 16),
    placed(new THREE.BoxGeometry(0.8, 8, 6), 0, 5, 16.5, -0.35).toNonIndexed(),
  ]
  for (const x of [-15, -8, 8, 15]) {
    parts.push(placed(new THREE.CylinderGeometry(1.25, 1.4, 7, 8), x, -1.3, -1 + Math.abs(x) * 0.36, Math.PI / 2).toNonIndexed())
  }
  const hull = new THREE.Mesh(
    mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ color: 0x5d5249, roughness: 0.62, metalness: 0.35, flatShading: true }),
  )
  root.add(hull)
  const glowGeo = mergeGeometries(
    [-15, -8, 8, 15].map((x) => placed(new THREE.CircleGeometry(1.1, 10), x, -1.3, 2.6 + Math.abs(x) * 0.36).toNonIndexed()),
  )!
  const glow = new THREE.Mesh(
    glowGeo,
    new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  )
  root.add(glow)
  return {
    root,
    airframe,
    livery,
    update(jet: JetEntity, time: number) {
      root.visible = jet.alive
      if (!jet.alive) return
      root.position.set(jet.flight.pos[0], jet.flight.pos[1], jet.flight.pos[2])
      root.quaternion.set(jet.flight.quat[0], jet.flight.quat[1], jet.flight.quat[2], jet.flight.quat[3])
      ;(glow.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(time * 30 + jet.flight.pos[0]) * 0.15
    },
  }
}

export interface FortressRig {
  root: THREE.Group
  update(sim: SkyRaptorSim, time: number): void
}

/**
 * The Stormcrow: a 230 m flying wing with four flak turrets, two engines and an armoured core.
 * Part meshes sit at the mounts the sim uses (x right, y up, z aft) and vanish when destroyed.
 */
export function buildFortressRig(): FortressRig {
  const root = new THREE.Group()
  root.visible = false
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.55, metalness: 0.55, flatShading: true })
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.5, metalness: 0.6, flatShading: true })
  const hull = new THREE.Mesh(
    mergeGeometries([
      sweptWing(116, 78, 16, 46, 9),
      placed(new THREE.BoxGeometry(44, 16, 92), 0, 2, 4).toNonIndexed(),
      placed(new THREE.ConeGeometry(16, 30, 6), 0, 2, -55, -Math.PI / 2).toNonIndexed(),
      placed(new THREE.BoxGeometry(1.6, 18, 22), -34, 12, 30, 0, 0, -0.3).toNonIndexed(),
      placed(new THREE.BoxGeometry(1.6, 18, 22), 34, 12, 30, 0, 0, 0.3).toNonIndexed(),
    ])!,
    hullMat,
  )
  root.add(hull)

  const parts = new Map<string, THREE.Object3D>()
  const mount = (id: string, obj: THREE.Object3D, x: number, y: number, z: number) => {
    obj.position.set(x, y, z)
    root.add(obj)
    parts.set(id, obj)
  }
  const turretGeo = mergeGeometries([
    new THREE.SphereGeometry(8, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).toNonIndexed(),
    placed(new THREE.BoxGeometry(2, 2, 14), -2.4, 3, -7).toNonIndexed(),
    placed(new THREE.BoxGeometry(2, 2, 14), 2.4, 3, -7).toNonIndexed(),
  ])!
  const turretUnder = turretGeo.clone().rotateZ(Math.PI)
  mount('crow-turret-1', new THREE.Mesh(turretGeo, trimMat), -70, 9, -12)
  mount('crow-turret-2', new THREE.Mesh(turretGeo, trimMat), 70, 9, -12)
  mount('crow-turret-3', new THREE.Mesh(turretUnder, trimMat), -38, -5, 34)
  mount('crow-turret-4', new THREE.Mesh(turretUnder, trimMat), 38, -5, 34)

  const glowMat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  for (const [i, x] of [-96, 96].entries()) {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(placed(new THREE.CylinderGeometry(10, 12, 40, 10), 0, 0, 0, Math.PI / 2), hullMat))
    const fire = new THREE.Mesh(placed(new THREE.CircleGeometry(8.5, 12), 0, 0, 20.2), glowMat)
    g.add(fire)
    mount(`crow-engine-${i + 1}`, g, x, 0, 30)
  }

  const coreMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  const core = new THREE.Group()
  const coreBall = new THREE.Mesh(new THREE.SphereGeometry(13, 14, 10), coreMat)
  const plate = new THREE.Mesh(new THREE.BoxGeometry(34, 5, 34), trimMat)
  plate.position.y = -12
  core.add(coreBall, plate)
  mount('crow-core', core, 0, -18, 4)

  const beacons: THREE.Mesh[] = []
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4646 })
  const beaconGeo = new THREE.SphereGeometry(1.6, 6, 4)
  for (const [x, z] of [
    [-116, 40],
    [116, 40],
    [0, -70],
  ] as Array<[number, number]>) {
    const b = new THREE.Mesh(beaconGeo, beaconMat)
    b.position.set(x, 5, z)
    root.add(b)
    beacons.push(b)
  }

  return {
    root,
    update(sim: SkyRaptorSim, time: number) {
      const f = sim.fortress
      root.visible = f !== null
      if (!f) return
      root.position.set(f.pos[0], f.pos[1], f.pos[2])
      root.rotation.set(0, f.heading, Math.sin(time * 0.4) * 0.03)
      const byId = new Map<string, GroundTarget>()
      for (const g of sim.groundTargets) if (g.airborne) byId.set(g.id, g)
      for (const [id, obj] of parts) {
        const gt = byId.get(id)
        obj.visible = Boolean(gt?.alive)
        if (id === 'crow-core') {
          plate.visible = Boolean(gt?.shielded)
          coreBall.scale.setScalar(1 + Math.sin(time * (gt?.shielded ? 2 : 7)) * 0.06)
        }
      }
      const blink = Math.sin(time * 4) > 0.2
      for (const b of beacons) b.visible = blink
      glowMat.opacity = 0.65 + Math.sin(time * 24) * 0.2
    },
  }
}
