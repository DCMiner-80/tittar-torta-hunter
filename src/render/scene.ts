// Three.js WebGL Flight Renderer (`src/render/scene.ts`):
// - Smooth spring-damped Chase Cam (default) + Green Holographic Cockpit View (`C`) + Cinematic Title Cam
// - Dynamic speed-reactive FOV (widens subtly past Mach 1.0!) + crisp hit/explosion/afterburner shake
// - Fast 3D-to-screen projections for enemy target diamonds, lead gun pipper, incoming missiles & sky rings!

import * as THREE from 'three'
import { buildFighterJetRig } from '../assets/f22'
import { buildBomberRig, buildFortressRig, type FortressRig, type JetRigLike } from '../assets/heavy'
import { MunitionsAndFxPool } from '../assets/munitions'
import { buildAirspaceEnvironment, type AirspaceEnvironment } from '../assets/terrain'
import { MACH_1_SPEED, quatFromHeadingPitchBank } from '../engine/flight'
import { AIRSPACE_MAPS, type AirspaceMapId } from '../engine/maps'
import { clamp, computeLeadPoint, qForward, qUp } from '../engine/math'
import type { SkyRaptorSim } from '../engine/sim'
import { WEAPONS } from '../engine/weapons'

export interface ProjectedMarker {
  id: string
  label: string
  x: number
  y: number
  inFront: boolean
  dist: number
  kind: 'enemy' | 'ally' | 'boss' | 'ground' | 'ring' | 'missile' | 'awacs' | 'objective'
  locked: boolean
  /** This marker is the mission's current objective (the HUD brackets it). */
  objective?: boolean
  hpRatio: number
  leadX?: number
  leadY?: number
  leadVisible?: boolean
}

export class SkyRaptorRenderer {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera

  private dirLight: THREE.DirectionalLight
  private hemiLight: THREE.HemisphereLight
  private env: AirspaceEnvironment | null = null
  private fxPool: MunitionsAndFxPool
  private jetRigs = new Map<string, JetRigLike>()
  private fortressRig: FortressRig
  private nightKey = ''

  private camPos = new THREE.Vector3(0, 120, 1400)
  private camLook = new THREE.Vector3(0, 100, 1200)
  private camHeading = 0
  private camPitch = 0
  private camDist = 26
  private camInitialized = false
  private desiredPos = new THREE.Vector3()
  private desiredLook = new THREE.Vector3()
  private projVec = new THREE.Vector3()

  cockpitMode = false

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(
      64,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.8,
      9000,
    )

    this.hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x3b5875, 0.95)
    this.scene.add(this.hemiLight)

    this.dirLight = new THREE.DirectionalLight(0xfff5dc, 1.85)
    this.dirLight.position.set(800, 1100, -600)
    this.scene.add(this.dirLight)

    this.fxPool = new MunitionsAndFxPool()
    this.scene.add(this.fxPool.root)
    this.fortressRig = buildFortressRig()
    this.scene.add(this.fortressRig.root)
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width)
    const h = Math.max(1, height)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  ensureMap(mapId: AirspaceMapId): void {
    if (this.env && this.env.mapId === mapId) return
    if (this.env) {
      this.scene.remove(this.env.root)
      this.env.dispose()
    }
    this.fxPool.resetMapTargets()
    this.env = buildAirspaceEnvironment(mapId)
    this.scene.add(this.env.root)

    this.nightKey = ''
  }

  /** Day lighting from the map, or moonlight, dark fog and a dimmed sky for a night mission. */
  private applyLighting(mapId: AirspaceMapId, night: boolean): void {
    const key = `${mapId}:${night}`
    if (key === this.nightKey) return
    this.nightKey = key
    const def = AIRSPACE_MAPS[mapId]
    if (night) {
      this.scene.fog = new THREE.Fog(0x10141f, 420, 2900)
      this.dirLight.color.setHex(0x9fb4ff)
      this.dirLight.intensity = 0.7
      this.dirLight.position.set(-900, 1400, 600)
      this.hemiLight.color.setHex(0x3a4766)
      this.hemiLight.groundColor.setHex(0x161a24)
      this.renderer.toneMappingExposure = 0.82
    } else {
      this.scene.fog = new THREE.Fog(def.fogHex, def.fogNear, def.fogFar)
      this.dirLight.color.setHex(def.sunColorHex)
      this.dirLight.intensity = 1.85
      this.dirLight.position.set(def.sunDir[0] * 1800, def.sunDir[1] * 1800, def.sunDir[2] * 1800)
      this.hemiLight.color.setHex(def.skyHorizonHex)
      this.hemiLight.groundColor.setHex(def.ambientHex)
      this.renderer.toneMappingExposure = 1.08
    }
    const sky = this.env?.skyDome.material as THREE.MeshBasicMaterial | undefined
    sky?.color.setHex(night ? 0x232a3d : 0xffffff)
  }

  private syncJets(sim: SkyRaptorSim, time: number): void {
    const liveIds = new Set<string>()
    for (const jet of sim.jets) {
      liveIds.add(jet.id)
      let rig = this.jetRigs.get(jet.id)
      if (!rig || rig.airframe !== jet.airframe || rig.livery !== jet.livery) {
        if (rig) this.scene.remove(rig.root)
        rig = jet.role === 'bomber' ? buildBomberRig(jet.airframe, jet.livery) : buildFighterJetRig(jet.airframe, jet.livery)
        this.scene.add(rig.root)
        this.jetRigs.set(jet.id, rig)
      }
      rig.update(jet, time)
      // Hide own jet fuselage in first-person Cockpit HUD view so view is crystal clear!
      if (jet.isPlayer && this.cockpitMode && !sim.isDemoBackdrop) {
        rig.root.visible = false
      }
    }
    for (const [id, rig] of this.jetRigs) {
      if (!liveIds.has(id)) {
        this.scene.remove(rig.root)
        this.jetRigs.delete(id)
      }
    }
  }

  render(sim: SkyRaptorSim, dt: number): ProjectedMarker[] {
    this.ensureMap(sim.mapId)
    const night = sim.night && !sim.isDemoBackdrop
    this.applyLighting(sim.mapId, night)
    const time = sim.time
    this.syncJets(sim, time)
    this.fortressRig.update(sim, time)
    this.env?.update(time, sim.lightningFlash)
    this.fxPool.update(sim, dt, time, this.camera)

    // Lighting flash boost in Sunset Storm Archipelago (and the only bright moments of a night mission)
    if (AIRSPACE_MAPS[sim.mapId].hasLightning) {
      this.hemiLight.intensity = (night ? 0.5 : 0.85) + sim.lightningFlash * (night ? 2.2 : 1.4)
    } else {
      this.hemiLight.intensity = 0.98
    }

    // Update Camera
    const player = sim.getPlayer()
    if (sim.isDemoBackdrop || !player) {
      // Sweeping cinematic orbital camera watching AI jets dogfight over the carrier & islands!
      const angle = time * 0.12
      const focusJet = sim.jets.find((j) => j.alive)
      if (focusJet) {
        this.desiredLook.set(focusJet.flight.pos[0], focusJet.flight.pos[1], focusJet.flight.pos[2])
        this.desiredPos.set(
          focusJet.flight.pos[0] + Math.cos(angle) * 78,
          focusJet.flight.pos[1] + 24,
          focusJet.flight.pos[2] + Math.sin(angle) * 78,
        )
      } else {
        this.desiredLook.set(0, 110, 1280)
        this.desiredPos.set(Math.cos(angle) * 320, 185, 1380 + Math.sin(angle) * 320)
      }
      this.camInitialized = false
      this.camPos.lerp(this.desiredPos, Math.min(1, dt * 3.5))
      this.camLook.lerp(this.desiredLook, Math.min(1, dt * 4.5))
      this.camera.position.copy(this.camPos)
      this.camera.up.set(0, 1, 0)
      this.camera.lookAt(this.camLook)
      this.camera.fov += (62 - this.camera.fov) * Math.min(1, dt * 4)
      this.camera.updateProjectionMatrix()
    } else {
      const fwd = qForward(player.flight.quat)
      const up = qUp(player.flight.quat)
      const p = player.flight.pos

      // Dynamic FOV widens smoothly when igniting afterburner / breaking Mach 1!
      const mach = player.flight.speed / MACH_1_SPEED
      const targetFov = this.cockpitMode
        ? clamp(62 + (mach - 0.6) * 14, 60, 76)
        : clamp(64 + (player.flight.afterburnerActive ? 9 : 0) + (mach - 0.6) * 10, 62, 82)
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6)
      this.camera.updateProjectionMatrix()

      if (this.cockpitMode && player.alive) {
        this.camera.position.set(p[0] + up[0] * 1.3 + fwd[0] * 2.2, p[1] + up[1] * 1.3 + fwd[1] * 2.2, p[2] + up[2] * 1.3 + fwd[2] * 2.2)
        this.camera.up.set(up[0], up[1], up[2])
        this.camera.lookAt(p[0] + fwd[0] * 180, p[1] + fwd[1] * 180, p[2] + fwd[2] * 180)
      } else {
        // AAA Jet Chase Camera: smoothly damp camera heading/pitch/distance relative to jet.pos!
        // Locks the jet cleanly in frame with ZERO forward/backward or side-to-side stutter at 60/120/144 Hz!
        // Narrow (portrait) screens pull the camera back and up so the jet does not fill the frame.
        const portrait = this.camera.aspect < 0.8
        const targetDist = (player.flight.afterburnerActive ? 29.5 : 25.5) * (portrait ? 1.45 : 1)
        if (!this.camInitialized || player.flight.catapultTimer > 0) {
          this.camHeading = player.flight.heading
          this.camPitch = player.flight.pitch * 0.68
          this.camDist = targetDist
          this.camInitialized = true
        } else {
          let hDiff = player.flight.heading - this.camHeading
          while (hDiff > Math.PI) hDiff -= Math.PI * 2
          while (hDiff < -Math.PI) hDiff += Math.PI * 2
          const angSmooth = 1 - Math.exp(-8.5 * dt)
          this.camHeading += hDiff * angSmooth
          this.camPitch += (player.flight.pitch * 0.68 - this.camPitch) * angSmooth
          this.camDist += (targetDist - this.camDist) * (1 - Math.exp(-5.0 * dt))
        }

        const camQuat = quatFromHeadingPitchBank(this.camHeading, this.camPitch, 0)
        const camFwd = qForward(camQuat)
        const camUpVec = qUp(camQuat)
        const followUp = portrait ? 9.5 : 6.8

        this.camPos.set(
          p[0] - camFwd[0] * this.camDist + camUpVec[0] * followUp,
          p[1] - camFwd[1] * this.camDist + camUpVec[1] * followUp,
          p[2] - camFwd[2] * this.camDist + camUpVec[2] * followUp,
        )
        this.camLook.set(p[0] + fwd[0] * 120, p[1] + fwd[1] * 120, p[2] + fwd[2] * 120)

        // Zero random jitter during normal flight; brief smooth impulse only on real impacts!
        const shake = sim.cameraShake * 0.65
        if (shake > 0.01) {
          this.camera.position.set(
            this.camPos.x + Math.sin(time * 54) * shake,
            this.camPos.y + Math.cos(time * 48) * shake * 0.7,
            this.camPos.z,
          )
        } else {
          this.camera.position.copy(this.camPos)
        }
        this.camera.up.set(0, 1, 0)
        this.camera.lookAt(this.camLook)
      }
    }

    // Keep sky dome centered on camera so horizon stays infinite
    if (this.env) {
      this.env.skyDome.position.copy(this.camera.position)
    }

    this.renderer.render(this.scene, this.camera)
    return this.projectHudMarkers(sim)
  }

  private projectPoint(wx: number, wy: number, wz: number, width: number, height: number): { x: number; y: number; inFront: boolean } {
    this.projVec.set(wx, wy, wz)
    this.projVec.project(this.camera)
    const inFront = this.projVec.z < 1 && this.projVec.z > -1
    let sx = (this.projVec.x * 0.5 + 0.5) * width
    let sy = (-this.projVec.y * 0.5 + 0.5) * height
    if (!inFront) {
      // Flip edge clamp for off-screen directional indicator chevron!
      sx = width - sx
      sy = height - sy
    }
    return { x: sx, y: sy, inFront }
  }

  private projectHudMarkers(sim: SkyRaptorSim): ProjectedMarker[] {
    if (sim.isDemoBackdrop) return []
    const player = sim.getPlayer()
    if (!player) return []

    const w = this.renderer.domElement.clientWidth || window.innerWidth
    const h = this.renderer.domElement.clientHeight || window.innerHeight
    const markers: ProjectedMarker[] = []
    const isFfa = sim.mode === 'opensky'
    const objectiveTarget = sim.getObjectiveTarget()
    const objectiveId = objectiveTarget?.id

    // 1. Jets (enemies, bosses, allies)
    for (const j of sim.jets) {
      if (!j.alive || j.isPlayer) continue
      const dist = Math.hypot(
        j.flight.pos[0] - player.flight.pos[0],
        j.flight.pos[1] - player.flight.pos[1],
        j.flight.pos[2] - player.flight.pos[2],
      )
      if (dist > player.stats.radarRange * 1.4) continue
      const pt = this.projectPoint(j.flight.pos[0], j.flight.pos[1], j.flight.pos[2], w, h)
      const isEnemy = isFfa || j.team !== player.team
      const isLocked = player.lockTargetId === j.id && !player.lockTargetIsGround

      let leadX: number | undefined
      let leadY: number | undefined
      let leadVisible = false
      // Assisted flight shows the gun's lead circle on every enemy in range; Standard and Pro on the locked one.
      if (isEnemy && dist < 1150 && (isLocked || dist < (sim.playerAssisted ? 950 : 680))) {
        const lead = computeLeadPoint(
          player.flight.pos,
          player.flight.vel,
          j.flight.pos,
          j.flight.vel,
          WEAPONS.vulcan.speed,
        )
        const lp = this.projectPoint(lead.point[0], lead.point[1], lead.point[2], w, h)
        if (lp.inFront) {
          leadX = lp.x
          leadY = lp.y
          leadVisible = true
        }
      }

      markers.push({
        id: j.id,
        label: j.role === 'bomber' ? 'Bomber' : j.handle,
        x: pt.x,
        y: pt.y,
        inFront: pt.inFront,
        dist,
        objective: objectiveId === j.id,
        kind: j.isBoss ? 'boss' : isEnemy ? 'enemy' : 'ally',
        locked: isLocked,
        hpRatio: clamp(j.hp / j.maxHp, 0, 1),
        leadX,
        leadY,
        leadVisible,
      })
    }

    // 2. Active Next Sky Ring (only show next unpassed ring so sky stays super clean!)
    const nextRing = sim.rings.find((r) => !r.passed)
    if (nextRing) {
      const dist = Math.hypot(
        nextRing.pos[0] - player.flight.pos[0],
        nextRing.pos[1] - player.flight.pos[1],
        nextRing.pos[2] - player.flight.pos[2],
      )
      const pt = this.projectPoint(nextRing.pos[0], nextRing.pos[1], nextRing.pos[2], w, h)
      markers.push({
        id: `ring-${nextRing.id}`,
        label: nextRing.isAfterburnerGate ? 'Gold gate' : nextRing.isCanyonGate ? 'Gate' : 'Ring',
        objective: objectiveId === `ring-${nextRing.id}`,
        x: pt.x,
        y: pt.y,
        inFront: pt.inFront,
        dist,
        kind: 'ring',
        locked: false,
        hpRatio: 1,
      })
    }

    // 3. Enemy Ground / Naval Targets (Bunker, Oil Rigs, Rival Carrier)
    for (const gt of sim.groundTargets) {
      if (!gt.alive || gt.team === player.team || gt.shielded) continue
      const dist = Math.hypot(
        gt.pos[0] - player.flight.pos[0],
        gt.pos[1] - player.flight.pos[1],
        gt.pos[2] - player.flight.pos[2],
      )
      const pt = this.projectPoint(gt.pos[0], gt.pos[1] + gt.radius * 0.4, gt.pos[2], w, h)
      markers.push({
        id: gt.id,
        label: gt.label,
        x: pt.x,
        y: pt.y,
        inFront: pt.inFront,
        dist,
        kind: 'ground',
        objective: objectiveId === gt.id,
        locked: player.lockTargetId === gt.id && player.lockTargetIsGround,
        hpRatio: clamp(gt.hp / gt.maxHp, 0, 1),
      })
    }

    // 4. Allied AWACS
    if (sim.awacs.active && sim.awacs.hp > 0) {
      const dist = Math.hypot(
        sim.awacs.pos[0] - player.flight.pos[0],
        sim.awacs.pos[1] - player.flight.pos[1],
        sim.awacs.pos[2] - player.flight.pos[2],
      )
      const pt = this.projectPoint(sim.awacs.pos[0], sim.awacs.pos[1], sim.awacs.pos[2], w, h)
      markers.push({
        id: 'awacs',
        label: sim.awacs.label,
        x: pt.x,
        y: pt.y,
        inFront: pt.inFront,
        dist,
        kind: 'awacs',
        locked: false,
        hpRatio: clamp(sim.awacs.hp / sim.awacs.maxHp, 0, 1),
      })
    }

    // 4b. The carrier the player defends (missions 7 and 9)
    const home = sim.groundTargets.find((g) => g.id === 'carrier-home' && g.alive)
    if (home) {
      const dist = Math.hypot(home.pos[0] - player.flight.pos[0], home.pos[1] - player.flight.pos[1], home.pos[2] - player.flight.pos[2])
      const pt = this.projectPoint(home.pos[0], home.pos[1] + 20, home.pos[2], w, h)
      markers.push({ id: home.id, label: `Carrier ${Math.round(home.hp)}%`, x: pt.x, y: pt.y, inFront: pt.inFront, dist, kind: 'awacs', locked: false, hpRatio: home.hp / home.maxHp })
    }

    // 4c. The objective arrow's target (rings and climb points included)
    if (objectiveTarget && player.alive) {
      const o = objectiveTarget.pos
      const dist = Math.hypot(o[0] - player.flight.pos[0], o[1] - player.flight.pos[1], o[2] - player.flight.pos[2])
      const pt = this.projectPoint(o[0], o[1], o[2], w, h)
      markers.push({ id: 'objective', label: objectiveTarget.label, x: pt.x, y: pt.y, inFront: pt.inFront, dist, kind: 'objective', locked: false, hpRatio: 1 })
    }

    // 5. Incoming enemy missiles tracking player
    for (const m of sim.missiles) {
      if (m.targetId !== player.id || m.divertedByFlare) continue
      const dist = Math.hypot(
        m.pos[0] - player.flight.pos[0],
        m.pos[1] - player.flight.pos[1],
        m.pos[2] - player.flight.pos[2],
      )
      const pt = this.projectPoint(m.pos[0], m.pos[1], m.pos[2], w, h)
      markers.push({
        id: `msl-${m.id}`,
        label: 'MSL',
        x: pt.x,
        y: pt.y,
        inFront: pt.inFront,
        dist,
        kind: 'missile',
        locked: true,
        hpRatio: 1,
      })
    }

    return markers
  }

  dispose(): void {
    this.env?.dispose()
    this.renderer.dispose()
  }
}
