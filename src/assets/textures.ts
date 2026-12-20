// Procedurally painted CanvasTextures for Dogfight Simulator (zero external asset URLs!).
// Generates stealth fighter panel camo, carrier asphalt flight deck markings, sparkling ocean ripples,
// soft multi-lobe volumetric cloud puffs, and fiery afterburner/flare glow sprites.

import * as THREE from 'three'
import type { LiveryId } from '../engine/progression'
import { LIVERIES } from '../engine/progression'

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

const liveryCache = new Map<LiveryId, THREE.CanvasTexture>()

/** Stealth radar-absorbent panel seams, sawtooth access hatches, rivets & squadron stripes. */
export function getJetPanelTexture(liveryId: LiveryId): THREE.CanvasTexture {
  const hit = liveryCache.get(liveryId)
  if (hit) return hit

  const liv = LIVERIES[liveryId] ?? LIVERIES.stealth_gray
  const [c, ctx] = makeCanvas(256, 256)
  const baseCol = new THREE.Color(liv.fuselageHex)
  const wingCol = new THREE.Color(liv.wingHex)
  const stripeCol = new THREE.Color(liv.stripeHex)

  ctx.fillStyle = `#${baseCol.getHexString()}`
  ctx.fillRect(0, 0, 256, 256)

  // Stealth angular splinter camo facets
  ctx.fillStyle = `#${wingCol.getHexString()}`
  ctx.globalAlpha = 0.55
  ctx.beginPath()
  ctx.moveTo(0, 40)
  ctx.lineTo(130, 0)
  ctx.lineTo(190, 96)
  ctx.lineTo(54, 152)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(120, 145)
  ctx.lineTo(256, 110)
  ctx.lineTo(256, 230)
  ctx.lineTo(155, 256)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = 1

  // Fine RAM panel seam lines
  ctx.strokeStyle = 'rgba(12, 16, 20, 0.36)'
  ctx.lineWidth = 2
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(256, y)
    ctx.stroke()
  }
  for (let x = 48; x < 256; x += 64) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 256)
    ctx.stroke()
  }

  // Sawtooth stealth inspection hatch
  ctx.strokeStyle = 'rgba(220, 232, 245, 0.22)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(72, 82)
  ctx.lineTo(94, 72)
  ctx.lineTo(116, 82)
  ctx.lineTo(138, 72)
  ctx.lineTo(138, 118)
  ctx.lineTo(116, 128)
  ctx.lineTo(94, 118)
  ctx.lineTo(72, 128)
  ctx.closePath()
  ctx.stroke()

  // Crisp squadron accent stripe
  ctx.fillStyle = `#${stripeCol.getHexString()}`
  ctx.fillRect(0, 208, 256, 10)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(0, 218, 256, 3)

  // Subtle surface grain
  for (let i = 0; i < 650; i++) {
    const gx = (i * 97) % 256
    const gy = (i * 53) % 256
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'
    ctx.fillRect(gx, gy, 2, 2)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  liveryCache.set(liveryId, tex)
  return tex
}

let carrierDeckTex: THREE.CanvasTexture | null = null

/** Non-skid asphalt aircraft carrier flight deck with angled yellow runway stripes & hull #78. */
export function getCarrierDeckTexture(): THREE.CanvasTexture {
  if (carrierDeckTex) return carrierDeckTex
  const [c, ctx] = makeCanvas(512, 1024)

  // Dark weathered carrier non-skid asphalt
  ctx.fillStyle = '#2c3138'
  ctx.fillRect(0, 0, 512, 1024)

  // Tire skid & blast weathering streaks
  for (let i = 0; i < 1200; i++) {
    const x = (i * 193) % 512
    const y = (i * 317) % 1024
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.07)'
    ctx.fillRect(x, y, 4, 18)
  }

  // Outer perimeter yellow deck edge lines
  ctx.strokeStyle = '#e5b83b'
  ctx.lineWidth = 8
  ctx.strokeRect(22, 20, 468, 984)

  // Angled landing runway corridor (classic Nimitz / Ford carrier geometry!)
  ctx.save()
  ctx.translate(215, 540)
  ctx.rotate(-0.14)

  // Runway border stripes (red/white)
  ctx.fillStyle = '#d4d9df'
  ctx.fillRect(-118, -420, 8, 840)
  ctx.fillRect(110, -420, 8, 840)

  // Dashed yellow centerline
  ctx.fillStyle = '#f2c138'
  for (let y = -390; y < 390; y += 64) {
    ctx.fillRect(-5, y, 10, 38)
  }
  // Arrestor wire lines across aft landing zone
  ctx.fillStyle = '#181b20'
  for (let w = 0; w < 4; w++) {
    ctx.fillRect(-110, 180 + w * 42, 220, 6)
  }
  ctx.restore()

  // Twin forward steam catapult tracks
  ctx.fillStyle = '#1b1f24'
  ctx.fillRect(156, 48, 12, 340)
  ctx.fillRect(284, 72, 12, 320)
  ctx.fillStyle = '#e5b83b'
  ctx.fillRect(150, 48, 4, 340)
  ctx.fillRect(170, 48, 4, 340)
  ctx.fillRect(278, 72, 4, 320)
  ctx.fillRect(298, 72, 4, 320)

  // Bold white hull number "78" at bow
  ctx.fillStyle = 'rgba(236, 241, 247, 0.85)'
  ctx.font = 'bold 84px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('78', 225, 130)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  carrierDeckTex = tex
  return tex
}

let oceanTex: THREE.CanvasTexture | null = null

/** Seamless sunlit Pacific ocean swell & sparkling wave-crest tile. */
export function getOceanTexture(): THREE.CanvasTexture {
  if (oceanTex) return oceanTex
  const [c, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#1f7ab8'
  ctx.fillRect(0, 0, 256, 256)

  for (let y = 0; y < 256; y += 6) {
    for (let x = 0; x < 256; x += 14) {
      const wave = Math.sin((x / 256) * Math.PI * 4 + (y / 256) * Math.PI * 6)
      const crest = Math.cos((x / 256) * Math.PI * 6 - (y / 256) * Math.PI * 4)
      if (wave > 0.35 && crest > 0.2) {
        ctx.fillStyle = 'rgba(215, 245, 255, 0.36)'
        ctx.fillRect(x + ((y * 3) % 14), y, 16, 2)
      } else if (wave > 0) {
        ctx.fillStyle = 'rgba(110, 200, 245, 0.22)'
        ctx.fillRect(x + ((y * 5) % 14), y, 18, 3)
      } else {
        ctx.fillStyle = 'rgba(16, 76, 128, 0.24)'
        ctx.fillRect(x, y, 16, 3)
      }
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(34, 34)
  tex.colorSpace = THREE.SRGBColorSpace
  oceanTex = tex
  return tex
}

let cloudSpriteTex: THREE.CanvasTexture | null = null

/** Soft multi-lobe volumetric cloud billboard texture (warm sunlit top, cool blue-slate base). */
export function getCloudTexture(): THREE.CanvasTexture {
  if (cloudSpriteTex) return cloudSpriteTex
  const [c, ctx] = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)

  const puffs: Array<[number, number, number, string]> = [
    [128, 136, 78, 'rgba(215, 228, 242, 0.72)'],
    [82, 144, 62, 'rgba(220, 232, 246, 0.72)'],
    [176, 142, 60, 'rgba(218, 230, 244, 0.72)'],
    [106, 108, 66, 'rgba(248, 252, 255, 0.88)'],
    [152, 108, 64, 'rgba(248, 252, 255, 0.88)'],
    [128, 92, 58, 'rgba(255, 255, 255, 0.94)'],
  ]

  for (const [cx, cy, r, col] of puffs) {
    const g = ctx.createRadialGradient(cx, cy - r * 0.15, r * 0.12, cx, cy, r)
    g.addColorStop(0, col)
    g.addColorStop(0.65, col.replace(/[\d.]+\)$/, '0.35)'))
    g.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  cloudSpriteTex = tex
  return tex
}

let glowSpriteTex: THREE.CanvasTexture | null = null

/** Soft radial glow sprite for countermeasure flares, explosions & afterburner halos. */
export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (glowSpriteTex) return glowSpriteTex
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  g.addColorStop(0, 'rgba(255, 255, 255, 1)')
  g.addColorStop(0.28, 'rgba(255, 235, 180, 0.85)')
  g.addColorStop(0.62, 'rgba(255, 145, 55, 0.32)')
  g.addColorStop(1, 'rgba(255, 90, 20, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  glowSpriteTex = tex
  return tex
}

let softPuffTex: THREE.CanvasTexture | null = null

/** Round, soft-edged white puff for contrail and flare smoke billboards. */
export function getSoftPuffTexture(): THREE.CanvasTexture {
  if (softPuffTex) return softPuffTex
  const [c, ctx] = makeCanvas(64, 64)
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31)
  g.addColorStop(0, 'rgba(255, 255, 255, 0.85)')
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.5)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  softPuffTex = tex
  return tex
}

let fireballTex: THREE.CanvasTexture | null = null

/** Billboard fireball: hot yellow core, orange body, red-brown fringe, soft clear edge. */
export function getFireballTexture(): THREE.CanvasTexture {
  if (fireballTex) return fireballTex
  const [c, ctx] = makeCanvas(128, 128)
  const lobes: Array<[number, number, number]> = [
    [64, 64, 50],
    [46, 56, 30],
    [82, 54, 30],
    [56, 82, 28],
    [80, 80, 26],
  ]
  for (const [x, y, r] of lobes) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r)
    g.addColorStop(0, 'rgba(255, 238, 170, 0.95)')
    g.addColorStop(0.35, 'rgba(255, 168, 58, 0.9)')
    g.addColorStop(0.72, 'rgba(214, 74, 26, 0.55)')
    g.addColorStop(1, 'rgba(120, 40, 20, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  fireballTex = tex
  return tex
}

let smokePuffTex: THREE.CanvasTexture | null = null

/** Billboard of dark, soft battle smoke that lingers after a fireball. */
export function getSmokePuffTexture(): THREE.CanvasTexture {
  if (smokePuffTex) return smokePuffTex
  const [c, ctx] = makeCanvas(128, 128)
  const lobes: Array<[number, number, number]> = [
    [64, 66, 48],
    [44, 60, 30],
    [86, 58, 30],
    [64, 44, 30],
  ]
  for (const [x, y, r] of lobes) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r)
    g.addColorStop(0, 'rgba(70, 70, 74, 0.8)')
    g.addColorStop(0.6, 'rgba(84, 86, 92, 0.45)')
    g.addColorStop(1, 'rgba(96, 98, 104, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  smokePuffTex = tex
  return tex
}
