// Modular Nuclear Aircraft Carrier (`CVN-78`) & Escort Destroyer (`src/assets/carrier.ts`):
// Full angled flight deck with painted yellow runway stripes, animated radar mast on the island
// superstructure, raised jet blast deflectors, catapult launch rail, and animated ocean wake foam!

import * as THREE from 'three'
import type { CarrierPlacement } from '../engine/maps'
import { getCarrierDeckTexture } from './textures'

export interface CarrierRig {
  root: THREE.Group
  radarDish: THREE.Group
  wakePlanes: THREE.Mesh[]
  update(time: number): void
}

export function buildAircraftCarrier(placement: CarrierPlacement): CarrierRig {
  const root = new THREE.Group()
  root.position.set(placement.pos[0], placement.pos[1], placement.pos[2])
  root.rotation.y = placement.headingRad

  const hullMat = new THREE.MeshStandardMaterial({
    color: placement.team === 'blue' ? 0x4b5663 : 0x524447,
    roughness: 0.68,
    metalness: 0.35,
  })
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2b3139,
    roughness: 0.55,
    metalness: 0.52,
  })
  const deckMat = new THREE.MeshStandardMaterial({
    map: getCarrierDeckTexture(),
    roughness: 0.82,
    metalness: 0.14,
  })
  const accentMat = new THREE.MeshStandardMaterial({
    color: placement.team === 'blue' ? 0x6da34d : 0xcf2f2f,
    roughness: 0.45,
    metalness: 0.25,
  })

  // 1. Armored lower steel hull & flared bow
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(42, 18, 226), hullMat)
  lowerHull.position.set(0, 9, 0)
  root.add(lowerHull)

  // Tapered steel bow prow
  const bowGeo = new THREE.ConeGeometry(21, 34, 4)
  bowGeo.rotateY(Math.PI / 4)
  bowGeo.rotateX(-Math.PI / 2)
  bowGeo.scale(1.0, 0.62, 1)
  const bow = new THREE.Mesh(bowGeo, hullMat)
  bow.position.set(0, 10, -126)
  root.add(bow)

  // 2. Full angled flight deck (sits cleanly at placement.deckY = 22m!)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(placement.width, 3.2, placement.length), deckMat)
  deck.position.set(0, placement.deckY - 1.6, 0)
  root.add(deck)

  // Port angled flight deck overhang extension
  const overhang = new THREE.Mesh(new THREE.BoxGeometry(16, 2.8, 148), darkSteelMat)
  overhang.position.set(-32, placement.deckY - 1.8, 12)
  overhang.rotation.y = 0.12
  root.add(overhang)

  // 3. Starboard Island Superstructure with bridge glass & animated rotating radar mast!
  const islandGroup = new THREE.Group()
  islandGroup.position.set(22, placement.deckY, 26)
  root.add(islandGroup)

  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(11, 20, 34), hullMat)
  towerBase.position.set(0, 10, 0)
  islandGroup.add(towerBase)

  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(13.5, 5.5, 18), darkSteelMat)
  bridgeDeck.position.set(-0.8, 21.5, -5)
  islandGroup.add(bridgeDeck)

  // Illuminated panoramic bridge windows
  const bridgeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(14, 2.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x89d1ff, emissive: 0x3b76a8, emissiveIntensity: 0.65, roughness: 0.15 }),
  )
  bridgeGlass.position.set(-0.8, 22, -6)
  islandGroup.add(bridgeGlass)

  // Team identification band on island
  const idBand = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.4, 34.4), accentMat)
  idBand.position.set(0, 15, 0)
  islandGroup.add(idBand)

  // Mast tower + rotating radar dish
  const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 16, 8), darkSteelMat)
  mastPole.position.set(0, 31, 4)
  islandGroup.add(mastPole)

  const radarDish = new THREE.Group()
  radarDish.position.set(0, 38.5, 4)
  const dishBar = new THREE.Mesh(new THREE.BoxGeometry(11, 1.8, 1.4), new THREE.MeshStandardMaterial({ color: 0xdce4ed, roughness: 0.35 }))
  radarDish.add(dishBar)
  islandGroup.add(radarDish)

  // 4. Deck Jet Blast Deflectors (angled steel panels behind catapult launch rails!)
  const jbdMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.5, metalness: 0.65 })
  for (const [jx, jz] of [[-8, -22], [10, -14]] as Array<[number, number]>) {
    const jbd = new THREE.Mesh(new THREE.BoxGeometry(11, 4.2, 0.8), jbdMat)
    jbd.position.set(jx, placement.deckY + 1.8, jz)
    jbd.rotation.x = -0.58
    root.add(jbd)
  }

  // 5. Trailing animated ocean wake foam behind the carrier stern!
  const wakePlanes: THREE.Mesh[] = []
  for (let i = 0; i < 4; i++) {
    const wMat = new THREE.MeshBasicMaterial({
      color: 0xe6f6ff,
      transparent: true,
      opacity: 0.42 - i * 0.08,
      depthWrite: false,
    })
    const wGeo = new THREE.PlaneGeometry(34 + i * 16, 68)
    wGeo.rotateX(-Math.PI / 2)
    const wake = new THREE.Mesh(wGeo, wMat)
    wake.position.set(0, 0.55, 148 + i * 64)
    root.add(wake)
    wakePlanes.push(wake)
  }

  // 6. Escort Guided-Missile Destroyer sailing off the port bow!
  const escort = buildEscortDestroyer(hullMat, darkSteelMat, accentMat)
  escort.position.set(-220, 0, -140)
  root.add(escort)

  return {
    root,
    radarDish,
    wakePlanes,
    update(time: number) {
      radarDish.rotation.y = time * 1.85
      for (let i = 0; i < wakePlanes.length; i++) {
        const w = wakePlanes[i]!
        const pulse = Math.sin(time * 2.2 - i * 1.1) * 0.08
        ;(w.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.36 - i * 0.07 + pulse)
        w.position.z = 148 + i * 62 + ((time * 18) % 28)
      }
    },
  }
}

function buildEscortDestroyer(
  hullMat: THREE.Material,
  darkMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group()
  const hull = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 108), hullMat)
  hull.position.set(0, 4.5, 0)
  g.add(hull)

  const bow = new THREE.Mesh(new THREE.ConeGeometry(8.5, 22, 4), hullMat)
  bow.rotation.y = Math.PI / 4
  bow.rotation.x = -Math.PI / 2
  bow.position.set(0, 4.5, -62)
  g.add(bow)

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(11, 11, 24), darkMat)
  bridge.position.set(0, 14, -8)
  g.add(bridge)

  const mast = new THREE.Mesh(new THREE.ConeGeometry(2.4, 14, 4), hullMat)
  mast.position.set(0, 26, -6)
  g.add(mast)

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.5, 24.4), accentMat)
  stripe.position.set(0, 17, -8)
  g.add(stripe)

  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 72).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.3, depthWrite: false }),
  )
  wake.position.set(0, 0.45, 86)
  g.add(wake)
  return g
}
