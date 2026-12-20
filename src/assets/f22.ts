// Modularly Constructed 3D Fighter Jet Airframes (`src/assets/f22.ts`):
// - Hero F-22 Raptor: chiseled diamond stealth nose, trapezoidal delta wings with animated ailerons,
//   canted outward twin vertical stabilizers, gold-tinted bubble canopy, twin square thrust-vectoring
//   exhaust nozzles that glow fiery orange-blue & expand under afterburner, high-G wingtip vapor ribbons,
//   and translucent Mach 1.0 sonic vapor cone!
// - Unlockable Airframes: F/A-18 Hornet, Su-57 Felon, F-14 Swing-Wing (variable sweep!), Nightshade X-1 (id 'darkstar')!

import * as THREE from 'three'
import { MACH_1_SPEED } from '../engine/flight'
import { clamp } from '../engine/math'
import type { AirframeId, LiveryId } from '../engine/progression'
import { AIRFRAMES, LIVERIES } from '../engine/progression'
import type { JetEntity } from '../engine/sim'
import { getJetPanelTexture } from './textures'

export interface FighterJetRig {
  root: THREE.Group
  airframe: AirframeId
  livery: LiveryId
  leftAileron: THREE.Mesh
  rightAileron: THREE.Mesh
  leftElevon: THREE.Mesh
  rightElevon: THREE.Mesh
  leftSwingPivot?: THREE.Group
  rightSwingPivot?: THREE.Group
  burners: THREE.Mesh[]
  burnerCore: THREE.Mesh[]
  vaporLeft: THREE.Mesh
  vaporRight: THREE.Mesh
  machCone: THREE.Mesh
  navLightRed: THREE.Mesh
  navLightGreen: THREE.Mesh
  update(jet: JetEntity, time: number): void
}

/** Builds a clean tapered wing mesh from a 2D polygon extruded cleanly with zero z-fighting. */
function makeWingMesh(
  pts: Array<[number, number]>,
  thickness: number,
  mat: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape()
  shape.moveTo(pts[0]![0], pts[0]![1])
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i]![0], pts[i]![1])
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.3,
    bevelSize: 0.08,
    bevelSegments: 1,
  })
  // Rotate so shape X stays X (wingspan), shape Y becomes -Z (forward/back), depth becomes Y (thickness)
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, -thickness * 0.5, 0)
  return new THREE.Mesh(geo, mat)
}

export function buildFighterJetRig(airframe: AirframeId, livery: LiveryId): FighterJetRig {
  const root = new THREE.Group()
  const liv = LIVERIES[livery] ?? LIVERIES.stealth_gray
  const spec = AIRFRAMES[airframe] ?? AIRFRAMES.f22
  const panelTex = getJetPanelTexture(livery)

  const bodyMat = new THREE.MeshStandardMaterial({
    map: panelTex,
    roughness: airframe === 'darkstar' ? 0.34 : 0.46,
    metalness: airframe === 'darkstar' ? 0.62 : 0.42,
  })
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: liv.wingHex,
    roughness: 0.55,
    metalness: 0.48,
  })
  const accentMat = new THREE.MeshStandardMaterial({
    color: liv.stripeHex,
    roughness: 0.4,
    metalness: 0.35,
  })
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.35,
    metalness: 0.85,
  })
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: airframe === 'darkstar' ? 0x1a2634 : 0xd8a84a,
    emissive: airframe === 'darkstar' ? 0x0b261b : 0x3b2808,
    emissiveIntensity: 0.32,
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.86,
  })

  // ==================== 1. CHISELED STEALTH FUSELAGE ====================
  // Forward nose cone (4-sided chiseled diamond cross-section for authentic F-22 stealth look!)
  const noseLen = airframe === 'darkstar' ? 6.6 : 4.8
  const noseGeo = new THREE.ConeGeometry(airframe === 'darkstar' ? 1.15 : 1.32, noseLen, 4)
  noseGeo.rotateY(Math.PI / 4)
  noseGeo.rotateX(-Math.PI / 2)
  noseGeo.scale(1.25, 0.54, 1)
  const nose = new THREE.Mesh(noseGeo, bodyMat)
  nose.position.set(0, 0.04, -5.0 - (noseLen - 4.8) * 0.5)
  root.add(nose)

  // Mid blended stealth fuselage body
  const midGeo = new THREE.BoxGeometry(2.45, 1.08, 7.2)
  const midBody = new THREE.Mesh(midGeo, bodyMat)
  midBody.position.set(0, 0.05, 0.6)
  root.add(midBody)

  // Raised dorsal spine blending behind canopy
  const spineGeo = new THREE.BoxGeometry(1.38, 0.52, 6.2)
  const spine = new THREE.Mesh(spineGeo, darkTrimMat)
  spine.position.set(0, 0.64, 1.4)
  root.add(spine)

  // Stealth side air intakes (chined diamond boxes!)
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.82, 4.4), darkTrimMat)
    intake.position.set(side * 1.48, -0.08, -0.4)
    intake.rotation.z = side * 0.14
    root.add(intake)

    const inletMouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.62, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x0b0e12 }),
    )
    inletMouth.position.set(side * 1.48, -0.08, -2.58)
    root.add(inletMouth)
  }

  // Gold-tinted stealth bubble canopy
  const canopyGeo = new THREE.SphereGeometry(0.92, 16, 12)
  canopyGeo.scale(0.88, 0.72, 2.35)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.72, -2.35)
  root.add(canopy)

  // ==================== 2. WINGS + ANIMATED AILERONS ====================
  let leftSwingPivot: THREE.Group | undefined
  let rightSwingPivot: THREE.Group | undefined
  let leftAileron: THREE.Mesh
  let rightAileron: THREE.Mesh

  const wingSpan = airframe === 'darkstar' ? 6.4 : airframe === 'fa18' ? 6.8 : 7.4

  if (spec.swingWing) {
    // F-14 Swing-Wing dynamic variable geometry!
    leftSwingPivot = new THREE.Group()
    leftSwingPivot.position.set(-1.55, 0.02, -0.8)
    const lw = makeWingMesh(
      [
        [0, 0.9],
        [-5.9, -0.8],
        [-5.7, -2.1],
        [0, -1.6],
      ],
      0.2,
      bodyMat,
    )
    leftSwingPivot.add(lw)
    leftAileron = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.52), accentMat)
    leftAileron.position.set(-3.4, 0.02, 1.5)
    leftSwingPivot.add(leftAileron)
    root.add(leftSwingPivot)

    rightSwingPivot = new THREE.Group()
    rightSwingPivot.position.set(1.55, 0.02, -0.8)
    const rw = makeWingMesh(
      [
        [0, 0.9],
        [5.9, -0.8],
        [5.7, -2.1],
        [0, -1.6],
      ],
      0.2,
      bodyMat,
    )
    rightSwingPivot.add(rw)
    rightAileron = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.52), accentMat)
    rightAileron.position.set(3.4, 0.02, 1.5)
    rightSwingPivot.add(rightAileron)
    root.add(rightSwingPivot)
  } else {
    // Classic F-22 / Su-57 / Nightshade trapezoidal delta wings!
    const leForward = airframe === 'darkstar' ? 1.8 : 1.15
    const tipBack = airframe === 'darkstar' ? -3.4 : -2.65
    const rootBack = -2.9

    const leftWing = makeWingMesh(
      [
        [-1.2, leForward],
        [-wingSpan, tipBack],
        [-wingSpan + 0.35, tipBack - 1.05],
        [-1.2, rootBack],
      ],
      0.22,
      bodyMat,
    )
    leftWing.position.set(0, -0.02, 0.45)
    root.add(leftWing)

    const rightWing = makeWingMesh(
      [
        [1.2, leForward],
        [wingSpan, tipBack],
        [wingSpan - 0.35, tipBack - 1.05],
        [1.2, rootBack],
      ],
      0.22,
      bodyMat,
    )
    rightWing.position.set(0, -0.02, 0.45)
    root.add(rightWing)

    // Animated left & right ailerons along wing trailing edge
    leftAileron = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.62), accentMat)
    leftAileron.position.set(-wingSpan * 0.58, -0.02, 3.22)
    root.add(leftAileron)

    rightAileron = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.62), accentMat)
    rightAileron.position.set(wingSpan * 0.58, -0.02, 3.22)
    root.add(rightAileron)
  }

  // ==================== 3. CANTED TWIN VERTICAL TAILS + ELEVONS ====================
  const tailCant = airframe === 'darkstar' ? 0.58 : airframe === 'fa18' ? 0.34 : 0.44
  for (const side of [-1, 1]) {
    const finGeo = new THREE.BoxGeometry(0.16, 2.35, 2.25)
    const fin = new THREE.Mesh(finGeo, bodyMat)
    fin.position.set(side * 1.48, 1.25, 3.65)
    fin.rotation.z = -side * tailCant
    fin.rotation.x = -0.28 // Swept back stealth fin!
    root.add(fin)

    // Squadron stripe near tail tip
    const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.28, 1.55), accentMat)
    finTip.position.set(side * 1.82, 2.02, 3.92)
    finTip.rotation.z = -side * tailCant
    finTip.rotation.x = -0.28
    root.add(finTip)
  }

  // Twin horizontal stabilators (animated elevators!)
  const leftElevon = makeWingMesh(
    [
      [-1.1, 0.5],
      [-3.7, -0.55],
      [-3.5, -1.45],
      [-1.1, -1.2],
    ],
    0.15,
    darkTrimMat,
  )
  leftElevon.position.set(0, -0.02, 4.45)
  root.add(leftElevon)

  const rightElevon = makeWingMesh(
    [
      [1.1, 0.5],
      [3.7, -0.55],
      [3.5, -1.45],
      [1.1, -1.2],
    ],
    0.15,
    darkTrimMat,
  )
  rightElevon.position.set(0, -0.02, 4.45)
  root.add(rightElevon)

  // ==================== 4. TWIN THRUST-VECTORING NOZZLES + AFTERBURNER PLUMES ====================
  const burners: THREE.Mesh[] = []
  const burnerCore: THREE.Mesh[] = []

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: airframe === 'darkstar' ? 0x5ea8ff : 0xff7b29,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: airframe === 'darkstar' ? 0xc2ecff : 0x7ac5ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  for (const side of [-1, 1]) {
    const nx = side * 0.72
    // Square 2D thrust-vectoring stealth nozzle!
    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.64, 1.25), nozzleMat)
    nozzle.position.set(nx, 0.04, 4.65)
    root.add(nozzle)

    // Outer fiery orange-amber afterburner cone
    const coneGeo = new THREE.ConeGeometry(0.42, 4.4, 10, 1, true)
    coneGeo.rotateX(Math.PI / 2)
    coneGeo.translate(0, 0, 2.2)
    const flame = new THREE.Mesh(coneGeo, outerFlameMat.clone())
    flame.position.set(nx, 0.04, 5.18)
    root.add(flame)
    burners.push(flame)

    // Inner blue-white shock-diamond core cone
    const coreGeo = new THREE.ConeGeometry(0.24, 2.5, 8, 1, true)
    coreGeo.rotateX(Math.PI / 2)
    coreGeo.translate(0, 0, 1.25)
    const core = new THREE.Mesh(coreGeo, innerFlameMat.clone())
    core.position.set(nx, 0.04, 5.18)
    root.add(core)
    burnerCore.push(core)
  }

  // ==================== 5. WINGTIP VAPOR RIBBONS & MACH 1.0 SONIC VAPOR CONE ====================
  const vaporMat = new THREE.MeshBasicMaterial({
    color: 0xf4f9ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const vaporGeo = new THREE.PlaneGeometry(0.32, 16)
  vaporGeo.rotateX(-Math.PI / 2)
  vaporGeo.translate(0, 0, 8)
  const vaporLeft = new THREE.Mesh(vaporGeo, vaporMat.clone())
  vaporLeft.position.set(-wingSpan + 0.15, 0, 3.2)
  root.add(vaporLeft)

  const vaporRight = new THREE.Mesh(vaporGeo, vaporMat.clone())
  vaporRight.position.set(wingSpan - 0.15, 0, 3.2)
  root.add(vaporRight)

  // Translucent Prandtl-Glauert Mach vapor cone around mid-fuselage when breaking Mach 1.0!
  const machGeo = new THREE.ConeGeometry(4.6, 5.8, 22, 1, true)
  machGeo.rotateX(-Math.PI / 2)
  const machMat = new THREE.MeshBasicMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const machCone = new THREE.Mesh(machGeo, machMat)
  machCone.position.set(0, 0.1, 1.4)
  root.add(machCone)

  // Subtle aviation wingtip navigation lights (port red, starboard green)
  const navLightRed = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xff3b3b }),
  )
  navLightRed.position.set(-wingSpan + 0.2, 0.05, 3.0)
  root.add(navLightRed)

  const navLightGreen = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x3dff7a }),
  )
  navLightGreen.position.set(wingSpan - 0.2, 0.05, 3.0)
  root.add(navLightGreen)

  return {
    root,
    airframe,
    livery,
    leftAileron,
    rightAileron,
    leftElevon,
    rightElevon,
    leftSwingPivot,
    rightSwingPivot,
    burners,
    burnerCore,
    vaporLeft,
    vaporRight,
    machCone,
    navLightRed,
    navLightGreen,
    update(jet: JetEntity, time: number) {
      root.visible = jet.alive
      if (!jet.alive) return

      root.position.set(jet.flight.pos[0], jet.flight.pos[1], jet.flight.pos[2])
      root.quaternion.set(jet.flight.quat[0], jet.flight.quat[1], jet.flight.quat[2], jet.flight.quat[3])

      // Animate ailerons & horizontal elevators from live aerodynamic deflections!
      const ail = clamp(jet.flight.aileronDeflect, -1, 1) * 0.42
      const elv = clamp(jet.flight.elevatorDeflect, -1, 1) * 0.36
      leftAileron.rotation.x = ail
      rightAileron.rotation.x = -ail
      leftElevon.rotation.x = elv
      rightElevon.rotation.x = elv

      // Variable wing sweep on F-14 Swing-Wing based on Mach speed!
      if (leftSwingPivot && rightSwingPivot) {
        const sweep = clamp((jet.flight.speed - 140) / 220, 0, 1) * 0.62
        leftSwingPivot.rotation.y = sweep
        rightSwingPivot.rotation.y = -sweep
      }

      // Dynamic expanding fiery orange-blue afterburner plumes
      const ab = jet.flight.afterburnerActive
      const pulse = 0.9 + Math.sin(time * 42 + jet.flight.pos[0]) * 0.14
      const lenScale = ab ? 1.55 * pulse : 0.42 * pulse
      const radScale = ab ? 1.15 : 0.62
      for (let i = 0; i < burners.length; i++) {
        burners[i]!.scale.set(radScale, radScale, lenScale)
        ;(burners[i]!.material as THREE.MeshBasicMaterial).opacity = ab ? 0.88 : 0.34
        burnerCore[i]!.scale.set(radScale * 0.92, radScale * 0.92, lenScale * 0.95)
        ;(burnerCore[i]!.material as THREE.MeshBasicMaterial).opacity = ab ? 0.96 : 0.48
      }

      // Wingtip white vapor ribbons on high-G turns
      const vaporOp = clamp(jet.highGVapor * 0.72, 0, 0.72)
      ;(vaporLeft.material as THREE.MeshBasicMaterial).opacity = vaporOp
      ;(vaporRight.material as THREE.MeshBasicMaterial).opacity = vaporOp
      const vLen = 0.6 + jet.highGVapor * 1.1
      vaporLeft.scale.set(1, 1, vLen)
      vaporRight.scale.set(1, 1, vLen)

      // Translucent sonic Mach vapor cone near Mach 0.96..1.14!
      const mach = jet.flight.speed / MACH_1_SPEED
      // A brief, faint vapour cone right at the transonic crossing (it used to hide the jet in chase view).
      const coneStrength = clamp(1 - Math.abs(mach - 1.02) / 0.06, 0, 1)
      ;(machCone.material as THREE.MeshBasicMaterial).opacity = coneStrength * 0.16
      machCone.visible = coneStrength > 0.04
      if (machCone.visible) {
        const s = 0.88 + coneStrength * 0.25
        machCone.scale.set(s, s, s)
      }
    },
  }
}
