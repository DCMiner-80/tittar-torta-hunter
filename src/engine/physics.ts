// Rapier3D (@dimforge/rapier3d-simd-compat) physics collision world for Dogfight Simulator.
// Holds fixed trimesh terrain collider, carrier flight deck/island cuboids, and ground target spheres
// for authoritative terrain/canyon/carrier collision detection and line-of-sight radar masking!

import type { Collider, RigidBody, World as RWorld } from '@dimforge/rapier3d-simd-compat'
import { AIRSPACE_MAPS, buildTerrainGridData, type AirspaceMapId } from './maps'
import { type Vec3 } from './math'

export let RAPIER: typeof import('@dimforge/rapier3d-simd-compat').default
let readyPromise: Promise<void> | null = null

export function initPhysics(): Promise<void> {
  if (!readyPromise) {
    readyPromise = import('@dimforge/rapier3d-simd-compat').then(async (m) => {
      RAPIER = m.default
      await RAPIER.init()
    })
  }
  return readyPromise
}

export type ColliderOwner =
  | { kind: 'terrain' }
  | { kind: 'ocean' }
  | { kind: 'carrier'; id: string; team: 'blue' | 'red' }
  | { kind: 'landmark'; id: string }

export interface FlightCollisionHit {
  owner: ColliderOwner
  point: Vec3
  normal: Vec3
  distance: number
}

export class FlightPhysicsWorld {
  readonly rw: RWorld
  readonly ground: RigidBody
  private owners = new Map<number, ColliderOwner>()
  private mapColliders: Collider[] = []

  constructor() {
    this.rw = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.rw.timestep = 1 / 60
    this.ground = this.rw.createRigidBody(RAPIER.RigidBodyDesc.fixed())
  }

  loadMap(mapId: AirspaceMapId): void {
    // Clear previous map colliders cleanly
    for (const c of this.mapColliders) {
      this.owners.delete(c.handle)
      this.rw.removeCollider(c, false)
    }
    this.mapColliders.length = 0

    const def = AIRSPACE_MAPS[mapId]

    // 1. Terrain trimesh collider (64x64 grid gives crisp canyon walls + fast BVH queries)
    const { positions, indices } = buildTerrainGridData(mapId, 64)
    const terrainDesc = RAPIER.ColliderDesc.trimesh(positions, indices)
    const terrainCol = this.rw.createCollider(terrainDesc, this.ground)
    this.owners.set(terrainCol.handle, { kind: 'terrain' })
    this.mapColliders.push(terrainCol)

    // 2. Ocean slab if map has ocean
    if (def.hasOcean) {
      const oceanDesc = RAPIER.ColliderDesc.cuboid(def.worldHalfSize, 2, def.worldHalfSize).setTranslation(
        0,
        def.waterLevelY - 2,
        0,
      )
      const oceanCol = this.rw.createCollider(oceanDesc, this.ground)
      this.owners.set(oceanCol.handle, { kind: 'ocean' })
      this.mapColliders.push(oceanCol)
    }

    // 3. Carrier hulls & island superstructures
    for (const carrier of def.carriers) {
      const deckDesc = RAPIER.ColliderDesc.cuboid(
        carrier.width * 0.5,
        carrier.deckY * 0.5,
        carrier.length * 0.5,
      ).setTranslation(carrier.pos[0], carrier.deckY * 0.5, carrier.pos[2])
      const deckCol = this.rw.createCollider(deckDesc, this.ground)
      this.owners.set(deckCol.handle, { kind: 'carrier', id: carrier.id, team: carrier.team })
      this.mapColliders.push(deckCol)

      // Carrier island tower on starboard side
      const sign = Math.cos(carrier.headingRad) >= 0 ? 1 : -1
      const towerDesc = RAPIER.ColliderDesc.cuboid(8, 16, 22).setTranslation(
        carrier.pos[0] + sign * (carrier.width * 0.36),
        carrier.deckY + 16,
        carrier.pos[2] + sign * 24,
      )
      const towerCol = this.rw.createCollider(towerDesc, this.ground)
      this.owners.set(towerCol.handle, { kind: 'carrier', id: carrier.id, team: carrier.team })
      this.mapColliders.push(towerCol)
    }

    // 4. Ground & naval landmark targets (bunkers, SAMs, oil rigs)
    for (const lm of def.landmarks) {
      const lmDesc = RAPIER.ColliderDesc.ball(lm.radius * 0.72).setTranslation(
        lm.pos[0],
        lm.pos[1] + lm.radius * 0.45,
        lm.pos[2],
      )
      const lmCol = this.rw.createCollider(lmDesc, this.ground)
      this.owners.set(lmCol.handle, { kind: 'landmark', id: lm.id })
      this.mapColliders.push(lmCol)
    }

    // Build broadphase BVH immediately so raycasts/overlaps work before any step()
    this.rw.step()
  }

  /** Cast a ray through terrain/canyon/carrier colliders (used for radar terrain-masking & crash prediction). */
  castRay(origin: Vec3, dir: Vec3, maxDist: number): FlightCollisionHit | null {
    const ray = new RAPIER.Ray(
      { x: origin[0], y: origin[1], z: origin[2] },
      { x: dir[0], y: dir[1], z: dir[2] },
    )
    const hit = this.rw.castRayAndGetNormal(ray, maxDist, true)
    if (!hit) return null
    const owner = this.owners.get(hit.collider.handle)
    if (!owner) return null
    const t = hit.timeOfImpact
    return {
      owner,
      distance: t,
      point: [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t],
      normal: [hit.normal.x, hit.normal.y, hit.normal.z],
    }
  }

  /** Checks if a jet's bounding sphere overlaps terrain, ocean, carrier, or landmark. */
  testSphereCollision(pos: Vec3, radius: number): ColliderOwner | null {
    const shape = new RAPIER.Ball(radius)
    let hitOwner: ColliderOwner | null = null
    this.rw.intersectionsWithShape(
      { x: pos[0], y: pos[1], z: pos[2] },
      { x: 0, y: 0, z: 0, w: 1 },
      shape,
      (col) => {
        const owner = this.owners.get(col.handle)
        if (owner) {
          hitOwner = owner
          return false
        }
        return true
      },
    )
    return hitOwner
  }

  /** True if terrain blocks line of sight between A and B (canyon radar masking for AMRAAMs!). */
  isTerrainOccluded(a: Vec3, b: Vec3): boolean {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (dist < 25) return false
    const dir: Vec3 = [dx / dist, dy / dist, dz / dist]
    const hit = this.castRay(a, dir, dist - 18)
    return hit !== null && hit.owner.kind === 'terrain'
  }

  free(): void {
    this.owners.clear()
    this.mapColliders.length = 0
    this.rw.free()
  }
}
