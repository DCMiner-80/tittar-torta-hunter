// 4 Distinct 3D Airspace Maps with analytical heightfields, trimesh generators for Rapier3D,
// aircraft carrier coordinates, Red-Rock Canyon corridor spline, and SAM ceiling metadata.

import { clamp, smoothstep, type Vec3 } from './math'

export type AirspaceMapId = 'pacific' | 'canyon' | 'glacier' | 'storm'

export interface CarrierPlacement {
  id: string
  team: 'blue' | 'red'
  pos: Vec3
  headingRad: number
  deckY: number
  length: number
  width: number
}

export interface GroundLandmark {
  id: string
  kind: 'sam' | 'bunker' | 'oilrig' | 'radar'
  team: 'red' | 'blue'
  pos: Vec3
  radius: number
  maxHp: number
  label: string
}

export interface AirspaceMapDef {
  id: AirspaceMapId
  name: string
  subtitle: string
  worldHalfSize: number
  ceilingY: number
  waterLevelY: number
  hasOcean: boolean
  samCeilingY: number | null // M3 Canyon Run radar ceiling!
  skyTopHex: number
  skyHorizonHex: number
  fogHex: number
  fogNear: number
  fogFar: number
  sunColorHex: number
  sunDir: Vec3
  ambientHex: number
  cloudY: number
  cloudDensity: number
  hasLightning: boolean
  carriers: CarrierPlacement[]
  landmarks: GroundLandmark[]
}

export const WORLD_HALF_SIZE = 3400

/** Smooth 2D value noise (deterministic, zero external deps). */
function hash2(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0
  h = ((h ^ (h >>> 13)) * 1274126177) | 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function noise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = hash2(ix, iz, seed)
  const b = hash2(ix + 1, iz, seed)
  const c = hash2(ix, iz + 1, seed)
  const d = hash2(ix + 1, iz + 1, seed)
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

function fbm(x: number, z: number, seed: number, octaves = 3): number {
  let val = 0
  let amp = 0.55
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    val += noise2(x * freq, z * freq, seed + i * 31) * amp
    freq *= 2.05
    amp *= 0.48
  }
  return val
}

/**
 * Red-Rock Canyon winding centerline x = canyonCenterX(z) for the low-level trench run!
 * Runs from z = +2400 (entry) north to z = -2200 (fortified mountain valley bunker).
 */
export function canyonCenterX(z: number): number {
  return (
    Math.sin(z * 0.00145) * 420 +
    Math.sin(z * 0.0031 + 1.1) * 165
  )
}

export function canyonCenterSlope(z: number): number {
  return (
    Math.cos(z * 0.00145) * 420 * 0.00145 +
    Math.cos(z * 0.0031 + 1.1) * 165 * 0.0031
  )
}

/**
 * Analytical terrain elevation (meters) at world (x, z) for any of the 4 airspace maps.
 * Used for both Rapier3D trimesh baking, Three.js terrain geometry, and ultra-fast AI avoidance!
 */
export function sampleTerrainHeight(mapId: AirspaceMapId, x: number, z: number): number {
  if (mapId === 'pacific') {
    // Open sparkling ocean around twin carriers at (0, +1400) and (0, -1400),
    // with 6 lush volcanic tropical islands spaced cleanly around the dogfight basin!
    const islands: Array<[number, number, number, number]> = [
      [-920, -280, 420, 210],
      [960, 220, 450, 235],
      [-760, 1080, 340, 145],
      [820, -1040, 370, 165],
      [1450, -320, 480, 250],
      [-1480, 440, 460, 225],
      [60, -2050, 520, 270],
    ]
    let h = -22
    for (let i = 0; i < islands.length; i++) {
      const [ix, iz, rad, peak] = islands[i]!
      const dx = x - ix
      const dz = z - iz
      const d = Math.sqrt(dx * dx + dz * dz)
      if (d < rad * 1.45) {
        const t = 1 - smoothstep(0, rad * 1.35, d)
        const ridge = 0.65 + 0.55 * fbm(x * 0.0038, z * 0.0038, 17 + i * 7, 3)
        const elev = -20 + t * t * peak * ridge
        if (elev > h) h = elev
      }
    }
    return h
  }

  if (mapId === 'canyon') {
    // Dramatic Red-Rock Canyon Run: deep winding sandstone gorge with flat river floor (~18m)
    // rising steeply to towering 280–420m terraced red mesas, ending in a sunken caldera bunker at z=-2100!
    const cx = canyonCenterX(z)
    const distToCanyon = Math.abs(x - cx)
    // Open valley caldera around the fortified bunker at (canyonCenterX(-2050), -2050)
    const bx = canyonCenterX(-2050)
    const distToCaldera = Math.hypot(x - bx, z + 2050)
    const calderaBowl = 1 - smoothstep(180, 460, distToCaldera)

    // Wide flyable canyon corridor (~190m half-width at floor, widening up to 310m at rim)
    const canyonCarve = 1 - smoothstep(135, 340, distToCanyon)
    const carve = Math.max(canyonCarve, calderaBowl)

    const mesaBase = 240 + fbm(x * 0.0014, z * 0.0014, 91, 3) * 195
    // Stepped sandstone strata terrace quantization
    const terrace = Math.floor(mesaBase / 34) * 34 + (mesaBase % 34) * 0.38
    const floorY = 16 + fbm(x * 0.004, z * 0.004, 44, 2) * 10
    let h = terrace * (1 - carve) + floorY * carve

    // Rim wall around southern entry stays open so player spawns cleanly at z=+2250
    if (z > 2200) {
      const openFactor = smoothstep(2200, 2750, z)
      h = h * (1 - openFactor * 0.55) + 45 * openFactor * 0.55
    }
    return h
  }

  if (mapId === 'glacier') {
    // Alpine Glacier Peaks: winding frozen glacial valley pass through sharp snow-capped peaks!
    const valleyX = Math.sin(z * 0.0012) * 360
    const distValley = Math.abs(x - valleyX)
    const valleyMask = 1 - smoothstep(240, 720, distValley)

    const n1 = fbm(x * 0.0012, z * 0.0012, 303, 3)
    const ridge = 1 - Math.abs(fbm(x * 0.0021, z * 0.0021, 511, 3) * 2 - 1)
    const mountainH = 90 + n1 * 210 + ridge * ridge * 260
    const glacierFloor = 32 + fbm(x * 0.003, z * 0.003, 77, 2) * 18
    return mountainH * (1 - valleyMask) + glacierFloor * valleyMask
  }

  // 'storm' — Sunset Storm Archipelago: dark volcanic sea stacks & ocean platforms
  const stacks: Array<[number, number, number, number]> = [
    [-1080, -680, 320, 220],
    [1120, -480, 340, 240],
    [-880, 820, 360, 200],
    [980, 940, 330, 210],
    [0, -1550, 390, 260],
    [1680, 120, 410, 250],
    [-1650, -120, 400, 245],
  ]
  let h = -24
  for (let i = 0; i < stacks.length; i++) {
    const [ix, iz, rad, peak] = stacks[i]!
    const d = Math.hypot(x - ix, z - iz)
    if (d < rad * 1.4) {
      const t = 1 - smoothstep(0, rad * 1.3, d)
      const crag = 0.7 + 0.5 * fbm(x * 0.0045, z * 0.0045, 701 + i * 13, 3)
      const elev = -22 + Math.pow(t, 1.55) * peak * crag
      if (elev > h) h = elev
    }
  }
  return h
}

export const AIRSPACE_MAPS: Record<AirspaceMapId, AirspaceMapDef> = {
  pacific: {
    id: 'pacific',
    name: 'Pacific Carrier Atoll',
    subtitle: 'Sunlit tropical islands & carrier strike groups',
    worldHalfSize: WORLD_HALF_SIZE,
    ceilingY: 1650,
    waterLevelY: 0,
    hasOcean: true,
    samCeilingY: null,
    skyTopHex: 0x1b5ca8,
    skyHorizonHex: 0x9cd2f5,
    fogHex: 0x9bcff2,
    fogNear: 1200,
    fogFar: 5200,
    sunColorHex: 0xfff5dc,
    sunDir: [0.55, 0.72, -0.42],
    ambientHex: 0x87b4dc,
    cloudY: 420,
    cloudDensity: 1.0,
    hasLightning: false,
    carriers: [
      {
        id: 'cvn-blue',
        team: 'blue',
        pos: [0, 0, 1380],
        headingRad: 0, // Faces -Z (North) for immediate catapult launch!
        deckY: 22,
        length: 260,
        width: 58,
      },
      {
        id: 'cvn-red',
        team: 'red',
        pos: [0, 0, -1420],
        headingRad: Math.PI,
        deckY: 22,
        length: 260,
        width: 58,
      },
    ],
    landmarks: [],
  },
  canyon: {
    id: 'canyon',
    name: 'Red-Rock Canyon Run',
    subtitle: 'Low-altitude desert gorge under SAM radar',
    worldHalfSize: WORLD_HALF_SIZE,
    ceilingY: 1650,
    waterLevelY: -40,
    hasOcean: false,
    samCeilingY: 185,
    skyTopHex: 0x2665a8,
    skyHorizonHex: 0xf1b684,
    fogHex: 0xe6ad7c,
    fogNear: 1000,
    fogFar: 4600,
    sunColorHex: 0xffe0b2,
    sunDir: [0.68, 0.56, -0.48],
    ambientHex: 0xc99672,
    cloudY: 640,
    cloudDensity: 0.55,
    hasLightning: false,
    carriers: [],
    landmarks: [
      {
        id: 'sam-rim-1',
        kind: 'sam',
        team: 'red',
        pos: [canyonCenterX(700) - 295, sampleTerrainHeight('canyon', canyonCenterX(700) - 295, 700), 700],
        radius: 26,
        maxHp: 90,
        label: 'SAM Site Alpha',
      },
      {
        id: 'sam-rim-2',
        kind: 'sam',
        team: 'red',
        pos: [canyonCenterX(-450) + 295, sampleTerrainHeight('canyon', canyonCenterX(-450) + 295, -450), -450],
        radius: 26,
        maxHp: 90,
        label: 'SAM Site Bravo',
      },
      {
        id: 'canyon-bunker',
        kind: 'bunker',
        team: 'red',
        pos: [canyonCenterX(-2050), sampleTerrainHeight('canyon', canyonCenterX(-2050), -2050), -2050],
        radius: 52,
        maxHp: 180,
        label: 'Fortified Valley Bunker',
      },
    ],
  },
  glacier: {
    id: 'glacier',
    name: 'Alpine Glacier Peaks',
    subtitle: 'High-altitude snow ridges & mountain passes',
    worldHalfSize: WORLD_HALF_SIZE,
    ceilingY: 1800,
    waterLevelY: -40,
    hasOcean: false,
    samCeilingY: null,
    skyTopHex: 0x1a487f,
    skyHorizonHex: 0xcbe2f5,
    fogHex: 0xc5dcf0,
    fogNear: 1100,
    fogFar: 4800,
    sunColorHex: 0xf7fbff,
    sunDir: [-0.5, 0.68, -0.52],
    ambientHex: 0x9abbd6,
    cloudY: 540,
    cloudDensity: 0.9,
    hasLightning: false,
    carriers: [],
    landmarks: [
      {
        id: 'glacier-radar-1',
        kind: 'radar',
        team: 'red',
        pos: [-520, sampleTerrainHeight('glacier', -520, -900), -900],
        radius: 34,
        maxHp: 120,
        label: 'Ridge Radar Outpost',
      },
    ],
  },
  storm: {
    id: 'storm',
    name: 'Sunset Storm Archipelago',
    subtitle: 'Crimson thunderheads & oil-rig fortresses',
    worldHalfSize: WORLD_HALF_SIZE,
    ceilingY: 1650,
    waterLevelY: 0,
    hasOcean: true,
    samCeilingY: null,
    skyTopHex: 0x241d38,
    skyHorizonHex: 0xd96b43,
    fogHex: 0x8f4e45,
    fogNear: 850,
    fogFar: 3800,
    sunColorHex: 0xff9352,
    sunDir: [-0.72, 0.28, -0.63],
    ambientHex: 0x6f5568,
    cloudY: 360,
    cloudDensity: 1.35,
    hasLightning: true,
    carriers: [
      {
        id: 'cvn-storm-blue',
        team: 'blue',
        pos: [0, 0, 1520],
        headingRad: 0,
        deckY: 22,
        length: 260,
        width: 58,
      },
    ],
    landmarks: [
      {
        id: 'oilrig-alpha',
        kind: 'oilrig',
        team: 'red',
        pos: [-420, 0, -320],
        radius: 48,
        maxHp: 160,
        label: 'Oil Rig Alpha',
      },
      {
        id: 'oilrig-bravo',
        kind: 'oilrig',
        team: 'red',
        pos: [460, 0, -820],
        radius: 48,
        maxHp: 160,
        label: 'Oil Rig Bravo',
      },
    ],
  },
}

/**
 * Generates deterministic grid vertex + index buffers shared by Rapier3D trimesh physics
 * and Three.js terrain mesh rendering.
 */
export function buildTerrainGridData(
  mapId: AirspaceMapId,
  segments = 96,
): { positions: Float32Array; indices: Uint32Array; halfSize: number } {
  const def = AIRSPACE_MAPS[mapId]
  const half = def.worldHalfSize
  const side = segments + 1
  const positions = new Float32Array(side * side * 3)
  const step = (half * 2) / segments

  let ptr = 0
  for (let iz = 0; iz <= segments; iz++) {
    const z = -half + iz * step
    for (let ix = 0; ix <= segments; ix++) {
      const x = -half + ix * step
      const y = sampleTerrainHeight(mapId, x, z)
      positions[ptr++] = x
      positions[ptr++] = y
      positions[ptr++] = z
    }
  }

  const indices = new Uint32Array(segments * segments * 6)
  let ip = 0
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * side + ix
      const b = a + 1
      const c = a + side
      const d = c + 1
      indices[ip++] = a
      indices[ip++] = c
      indices[ip++] = b
      indices[ip++] = b
      indices[ip++] = c
      indices[ip++] = d
    }
  }
  return { positions, indices, halfSize: half }
}

/** Safe floor altitude (max of terrain elevation and ocean surface). */
export function sampleFloorHeight(mapId: AirspaceMapId, x: number, z: number): number {
  const def = AIRSPACE_MAPS[mapId]
  const th = sampleTerrainHeight(mapId, x, z)
  return def.hasOcean ? Math.max(def.waterLevelY, th) : th
}
