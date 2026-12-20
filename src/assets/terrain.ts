// Modular 3D Airspace Environments (`src/assets/terrain.ts`) for all 4 Maps:
// 1. Pacific Carrier Atoll — sparkling sunlit ocean, volcanic green islands, twin carriers, volumetric cloud banks
// 2. Red-Rock Canyon Run — terraced sandstone desert gorge, SAM cliff rims, valley bunker
// 3. Alpine Glacier Peaks — towering snow-capped granite peaks, glacial ice valley pass
// 4. Sunset Storm Archipelago — crimson dusk thunderheads, lightning glow, volcanic sea stacks

import * as THREE from 'three'
import { AIRSPACE_MAPS, buildTerrainGridData, type AirspaceMapId } from '../engine/maps'
import { createRng } from '../engine/math'
import { buildAircraftCarrier, type CarrierRig } from './carrier'
import { getCloudTexture, getOceanTexture } from './textures'

export interface AirspaceEnvironment {
  root: THREE.Group
  mapId: AirspaceMapId
  skyDome: THREE.Mesh
  oceanMesh: THREE.Mesh | null
  carriers: CarrierRig[]
  cloudSprites: THREE.Sprite[]
  update(time: number, lightningFlash: number): void
  dispose(): void
}

/** Builds a smooth vertical sky gradient dome matching the map's atmospheric lighting. */
function buildSkyDome(topHex: number, horizonHex: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(6200, 28, 18)
  const pos = geo.attributes.position!
  const colors = new Float32Array(pos.count * 3)
  const top = new THREE.Color(topHex)
  const hor = new THREE.Color(horizonHex)
  const nadir = new THREE.Color(horizonHex).multiplyScalar(0.58)
  const c = new THREE.Color()

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 6200
    if (y >= 0) {
      c.copy(hor).lerp(top, Math.pow(y, 0.62))
    } else {
      c.copy(hor).lerp(nadir, Math.min(1, -y * 2.5))
    }
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
  return new THREE.Mesh(geo, mat)
}

/** Builds rich elevation- and slope-colored terrain geometry directly from the analytical heightfield! */
function buildTerrainMesh(mapId: AirspaceMapId): THREE.Mesh {
  const { positions, indices } = buildTerrainGridData(mapId, 112)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setIndex(new THREE.BufferAttribute(indices, 1))
  geo.computeVertexNormals()

  const norm = geo.attributes.normal!
  const count = positions.length / 3
  const colors = new Float32Array(count * 3)
  const col = new THREE.Color()

  for (let i = 0; i < count; i++) {
    const x = positions[i * 3]!
    const y = positions[i * 3 + 1]!
    const z = positions[i * 3 + 2]!
    const ny = norm.getY(i)
    const micro = Math.sin(x * 0.023) * Math.cos(z * 0.019) * 0.04

    if (mapId === 'pacific') {
      if (y < 6) {
        col.setHex(0xdcc79c) // Golden tropical beach sand
      } else if (ny < 0.72 || y > 155) {
        col.setHex(0x5b635e) // Volcanic basalt cliff
      } else {
        col.setHex(y > 75 ? 0x356939 : 0x4c8a47) // Lush Pacific jungle canopy
      }
    } else if (mapId === 'canyon') {
      // Terraced red-rock sandstone strata bands!
      const band = Math.floor(y / 28) % 3
      if (y < 30) {
        col.setHex(0x7c583e) // Shadowed canyon floor / dry riverbed
      } else if (ny < 0.75) {
        col.setHex(band === 0 ? 0xb85935 : band === 1 ? 0x9c4228 : 0xcc6e43) // Sandstone cliff strata
      } else {
        col.setHex(y > 260 ? 0xd98a55 : 0xc26e41) // Sunlit desert mesa plateau
      }
    } else if (mapId === 'glacier') {
      if (y < 68) {
        col.setHex(0x9bc4df) // Glacial frozen river blue-ice
      } else if (ny < 0.72) {
        col.setHex(0x5c6876) // Exposed alpine granite face
      } else {
        col.setHex(0xedf4fa) // Crisp sunlit snowpack
      }
    } else {
      // Sunset Storm Archipelago: dark obsidian volcanic sea stacks
      if (y < 14) col.setHex(0x4a423e)
      else if (ny < 0.75) col.setHex(0x3a3238)
      else col.setHex(0x4b4a42)
    }

    colors[i * 3] = Math.min(1, Math.max(0, col.r + micro))
    colors[i * 3 + 1] = Math.min(1, Math.max(0, col.g + micro))
    colors[i * 3 + 2] = Math.min(1, Math.max(0, col.b + micro))
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: mapId === 'glacier' ? 0.52 : 0.88,
    metalness: mapId === 'glacier' ? 0.12 : 0.04,
    flatShading: true,
  })
  return new THREE.Mesh(geo, mat)
}

export function buildAirspaceEnvironment(mapId: AirspaceMapId): AirspaceEnvironment {
  const def = AIRSPACE_MAPS[mapId]
  const root = new THREE.Group()

  // 1. Sky Dome
  const skyDome = buildSkyDome(def.skyTopHex, def.skyHorizonHex)
  root.add(skyDome)

  // 2. Terrain Mesh
  const terrainMesh = buildTerrainMesh(mapId)
  root.add(terrainMesh)

  // 3. Sparkling Fresnel Ocean Surface (Pacific & Storm maps)
  let oceanMesh: THREE.Mesh | null = null
  if (def.hasOcean) {
    const tex = getOceanTexture()
    const oceanGeo = new THREE.PlaneGeometry(def.worldHalfSize * 3.2, def.worldHalfSize * 3.2)
    oceanGeo.rotateX(-Math.PI / 2)
    // The storm sea is dark but never black: less metal (nothing to reflect) and a little rougher.
    const oceanMat = new THREE.MeshStandardMaterial({
      color: mapId === 'storm' ? 0x7a93b6 : 0xe4f5ff,
      map: tex,
      roughness: mapId === 'storm' ? 0.42 : 0.2,
      metalness: mapId === 'storm' ? 0.06 : 0.22,
    })
    oceanMesh = new THREE.Mesh(oceanGeo, oceanMat)
    oceanMesh.position.y = def.waterLevelY
    root.add(oceanMesh)
  }

  // 4. Aircraft Carriers & Naval Escorts
  const carriers: CarrierRig[] = []
  for (const cp of def.carriers) {
    const rig = buildAircraftCarrier(cp)
    root.add(rig.root)
    carriers.push(rig)
  }

  // 5. Multi-Layer Fluffy Volumetric-Style Cloud Banks
  const rng = createRng(mapId.charCodeAt(0) * 997 + 13)
  const cloudTex = getCloudTexture()
  const cloudSprites: THREE.Sprite[] = []
  const cloudCount = Math.round(52 * def.cloudDensity)
  const baseTint =
    mapId === 'storm'
      ? 0x5c475e
      : mapId === 'canyon'
        ? 0xffe4cc
        : mapId === 'glacier'
          ? 0xe8f3fc
          : 0xffffff

  for (let i = 0; i < cloudCount; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: baseTint,
      transparent: true,
      opacity: mapId === 'storm' ? 0.84 : 0.72,
      depthWrite: false,
      fog: true,
    })
    const sprite = new THREE.Sprite(mat)
    const cx = (rng() - 0.5) * def.worldHalfSize * 1.95
    const cz = (rng() - 0.5) * def.worldHalfSize * 1.95
    const cy = def.cloudY + (rng() - 0.35) * 320
    const scaleX = 280 + rng() * 380
    const scaleY = scaleX * (mapId === 'storm' ? 0.68 : 0.44)
    sprite.position.set(cx, cy, cz)
    sprite.scale.set(scaleX, scaleY, 1)
    root.add(sprite)
    cloudSprites.push(sprite)
  }

  return {
    root,
    mapId,
    skyDome,
    oceanMesh,
    carriers,
    cloudSprites,
    update(time: number, lightningFlash: number) {
      if (oceanMesh) {
        const mat = oceanMesh.material as THREE.MeshStandardMaterial
        if (mat.map) {
          mat.map.offset.set(time * 0.015, time * 0.022)
        }
      }
      for (const c of carriers) c.update(time)

      // Subtle lightning illumination inside thunderhead clouds on Sunset Storm Archipelago!
      if (def.hasLightning) {
        const cTint = new THREE.Color(baseTint).lerp(new THREE.Color(0xfff4d6), lightningFlash * 0.85)
        for (let i = 0; i < cloudSprites.length; i += 2) {
          cloudSprites[i]!.material.color.copy(cTint)
        }
      }
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
          else obj.material.dispose()
        }
      })
    },
  }
}
