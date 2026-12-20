// Dogfight Simulator — title screen with leaderboards, in-flight HUD, on-screen key/mouse outlines and cockpit HUD canvas.
// Design priorities:
// - Flat passive labels (.fb-label) — never button-like
// - Zero side cards during flight; live on-screen outlined keycaps & mouse schematics directly over the sky
// - Calm minimal modals with zero nested ledges and progressive disclosure

import { ONLINE_PILOT_ROSTER } from '../engine/ai'
import { MACH_1_SPEED, METERS_TO_FEET, SPEED_TO_KNOTS } from '../engine/flight'
import {
  BOARD_GROUPS,
  boardsInGroup,
  checkRun,
  formatBoardValue,
  getBoard,
  type BoardDef,
  type BoardGroup,
} from '../engine/leaderboards'
import { DIFFICULTIES, DIFFICULTY_IDS, type DifficultyId } from '../engine/difficulty'
import { AIRSPACE_MAPS, type AirspaceMapId } from '../engine/maps'
import { CAMPAIGN_MISSIONS, CAMPAIGN_MISSION_COUNT, getMissionDef, type GameModeId } from '../engine/missions'
import { extractFlightAngles } from '../engine/math'
import {
  AIRFRAMES,
  DAILY_SORTIE_GOAL,
  FLIGHT_MODEL_LABELS,
  flightModelOf,
  getPilotRankLabel,
  highestCompletedMission,
  isHangarUnlocked,
  isMapUnlocked,
  isMissionUnlocked,
  isOpenSkyUnlocked,
  isSquadronUnlocked,
  isTutorialComplete,
  LIVERIES,
  UPGRADE_TRACKS,
  type AirframeId,
  type FlightModelId,
  type LiveryId,
  type PilotProfile,
  type UpgradeTrackId,
  type WeaponId,
} from '../engine/progression'
import type { MatchSummary, RadioMessage, SkyRaptorSim } from '../engine/sim'
import { WEAPONS } from '../engine/weapons'
import type { ProjectedMarker } from '../render/scene'
import { icon } from './icons'

export type ModalId = null | 'hangar' | 'pilots' | 'debrief'

/** One page of a board from GET /api/leaderboard. */
export interface BoardPage {
  board: string
  entries: Array<{ rank: number; handle: string; value: number; isSelf: boolean }>
  self: { rank: number; value: number } | null
}

/** Where a finished run landed on each board it counts for. */
export interface RunBoardResult {
  board: string
  value: number
  best: number
  improved: boolean
  rank: number
}

interface BoardCacheEntry {
  page: BoardPage | null
  failed: boolean
  loadedAt: number
}

export interface LiveInputHudState {
  aimX: number
  aimY: number
  w: boolean
  a: boolean
  s: boolean
  d: boolean
  q: boolean
  e: boolean
  shift: boolean
  space: boolean
  mouseLeft: boolean
  mouseRight: boolean
  fKey: boolean
  xKey: boolean
}

export interface UiCallbacks {
  onStartSortie(opts: { mode: GameModeId; missionNum: number; mapId: AirspaceMapId; room?: string }): void
  onReturnToMenu(): void
  onSelectWeapon(w: WeaponId): void
  onDeployFlares(): void
  onToggleCockpit(): void
  onCycleFlightModel(): void
  onSetDifficulty(id: DifficultyId): void
  onToggleMute(): void
  onToggleMusic(): void
  onToggleTheme(): void
  onFullscreen(): void
  onCopyInvite(): Promise<{ ok: boolean; url: string }>
  onJoinRoom(code: string, friendsWithBots: boolean): void
  onSendChat(text: string): void
  onBuyUpgrade(track: UpgradeTrackId): void
  onSelectAirframe(id: AirframeId): void
  onSelectLivery(id: LiveryId): void
  onSubmitFeedback(vote: 'up' | 'down', tags: string[], note: string): Promise<void>
  onSubscribe(): void
  onLoadLeaderboard(board: string): Promise<BoardPage | null>
}

type GuideMode =
  | 'none'
  | 'steer_arcade'
  | 'steer_pro'
  | 'afterburner'
  | 'vulcan'
  | 'sidewinder'
  | 'flares_alert'
  | 'agm88'

/** Squadron chat: what people typed and what the mission says; bot callouts stay on the radio line. */
function chatLines(log: readonly RadioMessage[]): RadioMessage[] {
  return log.filter((r) => r.human || r.team === 'sys').slice(-12)
}

export class SkyRaptorUI {
  private root: HTMLElement
  private hudCanvas: HTMLCanvasElement
  private hudCtx: CanvasRenderingContext2D
  private damageRim: HTMLElement
  private uiLayer: HTMLElement

  private modal: ModalId = null
  private selectedMode: GameModeId = 'campaign'
  private selectedMission = 1
  private selectedMap: AirspaceMapId = 'pacific'
  private activeRoom: string | null = null
  private friendsWithBots = true
  private showRoomJoinRow = false
  private menuPopoverOpen = false
  private chatOpen = false
  private unreadChat = false
  private lastRadioId = 0
  private radioSubtitleUntil = 0
  private inviteCopiedFeedback = false
  // Home-screen leaderboards
  private boardGroup: BoardGroup = 'missions'
  private boardByGroup: Record<BoardGroup, string> = { missions: 'mission-1', opensky: 'opensky', squadron: 'squadron' }
  private boardCache = new Map<string, BoardCacheEntry>()
  private boardLoading = new Set<string>()
  private runResults: RunBoardResult[] | null = null
  private runResultsFailed = false
  private feedbackVote: 'up' | 'down' | null = null
  private feedbackTags = new Set<string>()
  private feedbackNote = ''
  private feedbackSent = false
  private theme: 'dark' | 'light' = 'dark'
  private muted = false
  private musicOn = true
  private cockpitOn = false
  private proControls = false
  private flightModel: FlightModelId = 'assisted'
  private onlineHumanCount = 1
  private handle = 'pilot'
  private needsFsGesture = false

  // Lightweight live HUD element refs to avoid DOM rebuilds every frame
  private hudBuilt = false
  private lastHudSignature = ''
  private lastGuideMode: GuideMode = 'none'
  private elSpeed: HTMLElement | null = null
  private elMach: HTMLElement | null = null
  private elAlt: HTMLElement | null = null
  private elHullFill: HTMLElement | null = null
  private elAbWrap: HTMLElement | null = null
  private elAbFill: HTMLElement | null = null
  private elLives: HTMLElement | null = null
  private lastLivesText = ''
  private elObjTitle: HTMLElement | null = null
  private elObjProg: HTMLElement | null = null
  private elAlertBox: HTMLElement | null = null
  private elShield: HTMLElement | null = null
  private elBannerBox: HTMLElement | null = null
  private elWeaponDock: HTMLElement | null = null
  private elGuideHost: HTMLElement | null = null
  private elRadioSubtitle: HTMLElement | null = null
  private elChatList: HTMLElement | null = null
  private elUnreadDot: HTMLElement | null = null

  constructor(
    container: HTMLElement,
    private cb: UiCallbacks,
  ) {
    this.root = container
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
      this.theme = 'light'
      document.documentElement.dataset.theme = 'light'
    }

    this.root.innerHTML = `
      <div id="canvas-host"></div>
      <canvas id="hud-canvas"></canvas>
      <div id="damage-rim"></div>
      <div id="ui-layer"></div>
    `
    this.hudCanvas = this.root.querySelector('#hud-canvas')!
    this.hudCtx = this.hudCanvas.getContext('2d')!
    this.damageRim = this.root.querySelector('#damage-rim')!
    this.uiLayer = this.root.querySelector('#ui-layer')!
  }

  getCanvasHost(): HTMLElement {
    return this.root.querySelector('#canvas-host')!
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.hudCanvas.width = Math.max(1, Math.round(width * dpr))
    this.hudCanvas.height = Math.max(1, Math.round(height * dpr))
    this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  syncState(opts: {
    profile: PilotProfile
    handle: string
    muted: boolean
    musicOn: boolean
    cockpitOn: boolean
    proControls: boolean
    flightModel: FlightModelId
    activeRoom: string | null
    onlineHumanCount: number
    subscribed: boolean
    needsFsGesture: boolean
  }): void {
    this.handle = opts.handle
    this.muted = opts.muted
    this.musicOn = opts.musicOn
    this.cockpitOn = opts.cockpitOn
    this.proControls = opts.proControls
    this.flightModel = opts.flightModel
    this.activeRoom = opts.activeRoom
    this.onlineHumanCount = Math.max(1, opts.onlineHumanCount)
    this.needsFsGesture = opts.needsFsGesture

    const highest = highestCompletedMission(opts.profile)
    if (this.selectedMission < Math.min(CAMPAIGN_MISSION_COUNT, highest + 1)) {
      this.selectedMission = Math.min(CAMPAIGN_MISSION_COUNT, highest + 1)
      if (this.selectedMode === 'campaign') this.followSelection()
    }
  }

  flightModelLabel(profile: PilotProfile): string {
    return FLIGHT_MODEL_LABELS[flightModelOf(profile)]
  }

  toggleTheme(): void {
    this.setTheme(this.theme === 'dark' ? 'light' : 'dark')
  }

  getTheme(): 'dark' | 'light' {
    return this.theme
  }

  setTheme(theme: 'dark' | 'light'): void {
    this.theme = theme
    if (theme === 'light') document.documentElement.dataset.theme = 'light'
    else delete document.documentElement.dataset.theme
  }

  openModal(modal: ModalId, profile: PilotProfile, sim: SkyRaptorSim): void {
    this.modal = modal
    this.menuPopoverOpen = false
    if (modal === 'debrief') {
      this.feedbackVote = null
      this.feedbackTags.clear()
      this.feedbackNote = ''
      this.feedbackSent = false
    }
    this.renderDom(sim, profile)
  }

  /** Called when a run's boards come back (or with null while it is being sent). */
  setRunResults(results: RunBoardResult[] | null, failed: boolean): void {
    this.runResults = results
    this.runResultsFailed = failed
    // Every board may have moved.
    if (results || failed) this.boardCache.clear()
  }

  private currentBoard(): BoardDef {
    return getBoard(this.boardByGroup[this.boardGroup]) ?? getBoard('mission-1')!
  }

  /** Points the home-screen board at what the play card has selected. */
  private followSelection(): void {
    if (this.selectedMode === 'campaign') {
      this.boardGroup = 'missions'
      this.boardByGroup.missions = `mission-${this.selectedMission}`
    } else if (this.selectedMode === 'opensky' || this.selectedMode === 'squadron') {
      this.boardGroup = this.selectedMode
    }
  }

  private loadBoard(id: string, sim: SkyRaptorSim, profile: PilotProfile): void {
    const cached = this.boardCache.get(id)
    if (this.boardLoading.has(id) || (cached && Date.now() - cached.loadedAt < 20_000)) return
    this.boardLoading.add(id)
    void this.cb.onLoadLeaderboard(id).then((page) => {
      this.boardLoading.delete(id)
      this.boardCache.set(id, { page, failed: page === null, loadedAt: Date.now() })
      if (sim.isDemoBackdrop && this.boardByGroup[this.boardGroup] === id) this.renderDom(sim, profile)
    })
  }

  closeModal(profile: PilotProfile, sim: SkyRaptorSim): void {
    this.modal = null
    this.menuPopoverOpen = false
    this.renderDom(sim, profile)
  }

  isChatFocused(): boolean {
    const active = document.activeElement
    return Boolean(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA'))
  }

  openChat(sim: SkyRaptorSim, profile: PilotProfile): void {
    if (sim.mode === 'campaign' && !this.activeRoom) return
    this.chatOpen = true
    this.unreadChat = false
    this.renderDom(sim, profile)
    // Mark the HUD as built for this state, or the next frame rebuilds it and
    // drops the focus, and what is typed steers the jet instead.
    this.lastHudSignature = this.hudSignature(sim)
    const inp = this.uiLayer.querySelector<HTMLInputElement>('#radio-chat-input')
    inp?.focus()
  }

  /** What the in-flight HUD's markup depends on: when it changes, the HUD is rebuilt. */
  private hudSignature(sim: SkyRaptorSim): string {
    const availWeapons = sim.getAvailableWeaponsForPlayer()
    const isMp = sim.mode !== 'campaign' || Boolean(this.activeRoom)
    return `${availWeapons.join(',')}|${sim.isFlaresVisibleForPlayer()}|${sim.isAfterburnerVisibleForPlayer()}|${this.modal ?? ''}|${this.menuPopoverOpen}|${this.chatOpen}|${this.cockpitOn}|${this.flightModel}|${sim.ended}|${isMp}|${sim.livesLeft !== null}`
  }

  /** Renders either the Title Screen or the minimal In-Flight HUD + any active Modal. */
  renderDom(sim: SkyRaptorSim, profile: PilotProfile): void {
    if (sim.ended && sim.summary && this.modal !== 'debrief' && this.modal !== 'hangar') {
      this.modal = 'debrief'
      this.menuPopoverOpen = false
      this.feedbackVote = null
      this.feedbackTags.clear()
      this.feedbackNote = ''
      this.feedbackSent = false
    }

    if (sim.isDemoBackdrop) {
      this.hudBuilt = false
      this.lastHudSignature = ''
      this.lastGuideMode = 'none'
      this.menuPopoverOpen = false
      this.renderTitleScreen(sim, profile)
      return
    }

    this.renderInFlightHud(sim, profile)
  }

  /** Fast per-frame HUD update (patches text/bars + live on-screen key/mouse outlines + 2D Canvas HUD). */
  updateFrame(
    sim: SkyRaptorSim,
    profile: PilotProfile,
    markers: ProjectedMarker[],
    input: LiveInputHudState,
  ): void {
    this.damageRim.style.opacity = sim.isDemoBackdrop ? '0' : String(Math.min(0.9, sim.damageFlash))

    this.drawHudCanvas(sim, markers, input.aimX, input.aimY)
    if (sim.isDemoBackdrop) return

    const availWeapons = sim.getAvailableWeaponsForPlayer()
    const sig = this.hudSignature(sim)
    if (!this.hudBuilt || sig !== this.lastHudSignature) {
      this.lastHudSignature = sig
      this.renderDom(sim, profile)
    }

    const p = sim.getPlayer()
    if (!p) return

    // Telemetry strip
    if (this.elSpeed) this.elSpeed.textContent = `${Math.round(p.flight.speed * SPEED_TO_KNOTS)} kt`
    if (this.elMach) this.elMach.textContent = `M ${(p.flight.speed / MACH_1_SPEED).toFixed(2)}`
    if (this.elAlt) this.elAlt.textContent = `${Math.max(0, Math.round(p.flight.pos[1] * METERS_TO_FEET))} ft`
    if (this.elHullFill) {
      const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))
      this.elHullFill.style.width = `${pct.toFixed(0)}%`
      this.elHullFill.className = `bar-fill${pct < 32 ? ' danger' : pct < 60 ? ' warn' : ''}`
    }
    if (this.elAbWrap && this.elAbFill) {
      this.elAbWrap.style.display = sim.isAfterburnerVisibleForPlayer() ? 'flex' : 'none'
      this.elAbFill.style.width = `${Math.round(p.flight.afterburnerFuel * 100)}%`
      this.elAbFill.className = `bar-fill${p.flight.afterburnerActive ? ' warn' : ''}`
    }

    // Minimal top-center objective pill (title + mono counter only!)
    const obj = sim.getCurrentObjectiveText()
    if (this.elObjTitle) this.elObjTitle.textContent = obj.title
    if (this.elObjProg) {
      this.elObjProg.textContent = obj.progress ?? ''
      this.elObjProg.style.display = obj.progress ? 'inline' : 'none'
    }

    if (this.elLives && sim.livesLeft !== null) {
      const text = String(sim.livesLeft)
      if (text !== this.lastLivesText) {
        this.lastLivesText = text
        this.elLives.innerHTML = `${icon('heart', 12)}<span>${text}</span>`
      }
    }

    // Warnings, most urgent first: a missile in the air, a lock on the player, SAM radar.
    const incoming = sim.getIncomingMissileForPlayer()
    if (this.elAlertBox) {
      let alert = ''
      if (incoming) alert = `Missile ${Math.round(incoming.distance)} m · flares`
      else if (sim.enemyLockOnPlayer > 0.15) alert = sim.enemyLockOnPlayer > 0.7 ? 'Locked on · flare when it fires' : 'Enemy locking on'
      else if (sim.samWarningTimer > 0) alert = 'SAM radar · dive lower'
      if (alert) {
        this.elAlertBox.style.display = 'inline-flex'
        if (this.elAlertBox.dataset.text !== alert) {
          this.elAlertBox.dataset.text = alert
          this.elAlertBox.innerHTML = `${icon('alertTriangle', 14)}<span>${esc(alert)}</span>`
        }
      } else {
        this.elAlertBox.style.display = 'none'
      }
    }

    if (this.elShield) {
      const shield = p.alive ? (p.spawnShield ?? 0) : 0
      if (shield > 0) {
        this.elShield.style.display = 'inline-flex'
        this.elShield.textContent =
          sim.mode === 'campaign' ? `Shield ${Math.ceil(shield)}s` : `Spawn shield ${Math.ceil(shield)}s · firing ends it`
      } else {
        this.elShield.style.display = 'none'
      }
    }

    if (this.elBannerBox) {
      if (sim.bannerTimer > 0 && sim.bannerMessage) {
        this.elBannerBox.style.display = 'block'
        this.elBannerBox.textContent = sim.bannerMessage
      } else {
        this.elBannerBox.style.display = 'none'
      }
    }

    // Live on-screen outlined keycap / mouse instruction overlay!
    this.updateOnScreenGuide(sim, p.lockProgress >= 0.92, Boolean(incoming), input)

    // Compact bottom weapon strip
    if (this.elWeaponDock) {
      for (const w of availWeapons) {
        const btn = this.elWeaponDock.querySelector<HTMLButtonElement>(`[data-weapon="${w}"]`)
        if (!btn) continue
        btn.dataset.active = String(p.selectedWeapon === w)
        const ammoEl = btn.querySelector('.weapon-ammo')
        if (ammoEl) {
          ammoEl.textContent =
            w === 'vulcan'
              ? p.cannonOverheated
                ? 'Hot'
                : `${Math.round((1 - p.cannonHeat) * 100)}%`
              : String(p.ammo[w])
        }
      }
      const flareBtn = this.elWeaponDock.querySelector<HTMLButtonElement>('[data-action="flares"]')
      if (flareBtn) {
        const ammoEl = flareBtn.querySelector('.weapon-ammo')
        if (ammoEl) ammoEl.textContent = String(p.flareCharges)
      }
    }

    // Ephemeral floating voice subtitle (NO side card!)
    const latestRadio = sim.radioLog[sim.radioLog.length - 1]
    if (latestRadio && latestRadio.id !== this.lastRadioId) {
      this.lastRadioId = latestRadio.id
      this.radioSubtitleUntil = sim.time + 4.4
      if (!this.chatOpen && latestRadio.human) this.unreadChat = true
      if (this.elUnreadDot) this.elUnreadDot.style.display = this.unreadChat ? 'inline-block' : 'none'
      if (this.elRadioSubtitle) {
        this.elRadioSubtitle.innerHTML = `<span class="radio-speaker${latestRadio.team === 'red' ? ' red' : ''}">${esc(latestRadio.speaker)}</span>${esc(latestRadio.text)}`
        this.elRadioSubtitle.style.opacity = '1'
      }
      if (this.elChatList) {
        this.elChatList.innerHTML = chatLines(sim.radioLog)
          .map(
            (r) =>
              `<div><span class="radio-speaker${r.team === 'red' ? ' red' : ''}">${esc(r.speaker)}</span> <span>${esc(r.text)}</span></div>`,
          )
          .join('')
        this.elChatList.scrollTop = this.elChatList.scrollHeight
      }
    } else if (this.elRadioSubtitle && sim.time > this.radioSubtitleUntil) {
      this.elRadioSubtitle.style.opacity = '0'
    }
  }

  /** Renders & updates live outlined mouse/key instructions directly on screen (zero side cards!). */
  private updateOnScreenGuide(
    sim: SkyRaptorSim,
    isLocked: boolean,
    hasIncomingMissile: boolean,
    input: LiveInputHudState,
  ): void {
    const host = this.elGuideHost
    if (!host) return

    if (sim.ended || this.modal) {
      host.style.display = 'none'
      return
    }

    const showBottomDock = sim.getAvailableWeaponsForPlayer().length > 0 || sim.isFlaresVisibleForPlayer()
    host.classList.toggle('no-dock', !showBottomDock)

    let mode: GuideMode = 'none'
    if (hasIncomingMissile && sim.isFlaresVisibleForPlayer()) {
      mode = 'flares_alert'
    } else if (sim.mode === 'campaign' && sim.missionNum === 1) {
      mode = this.proControls ? 'steer_pro' : 'steer_arcade'
    } else if (sim.mode === 'campaign' && sim.missionNum === 2) {
      mode = sim.tutorialStep === 'afterburner' ? 'afterburner' : 'vulcan'
    } else if (sim.mode === 'campaign' && sim.missionNum === 3) {
      mode = sim.tutorialStep === 'flares' && (sim.getPlayer()?.missilesEvaded ?? 0) < 1 ? 'flares_alert' : 'sidewinder'
    } else if (sim.mode === 'campaign' && sim.missionNum === 4) {
      if (sim.getObjectiveTarget()?.id === 'canyon-bunker' && sim.getPlayer()?.selectedWeapon === 'agm88') mode = 'agm88'
    }

    if (mode === 'none') {
      host.style.display = 'none'
      this.lastGuideMode = 'none'
      return
    }

    host.style.display = 'flex'

    // Soften M1 steering overlay gently once player has already passed 3 rings cleanly
    const ringsPassed = sim.rings.filter((r) => r.passed).length
    host.classList.toggle('soft', mode === 'steer_arcade' && ringsPassed >= 3)

    if (mode !== this.lastGuideMode) {
      this.lastGuideMode = mode
      host.innerHTML = this.buildGuideMarkup(mode)
    }

    // Live interactive glow on every outlined keycap & mouse indicator!
    const setActive = (sel: string, active: boolean) => {
      const el = host.querySelector(sel)
      if (el) el.classList.toggle('active', active)
    }

    if (mode === 'steer_arcade') {
      setActive('[data-k="w"]', input.w)
      setActive('[data-k="a"]', input.a)
      setActive('[data-k="s"]', input.s)
      setActive('[data-k="d"]', input.d)
      const dot = host.querySelector<SVGCircleElement>('#guide-mouse-dot')
      if (dot) {
        dot.setAttribute('cx', String(22 + input.aimX * 6))
        dot.setAttribute('cy', String(29 - input.aimY * 7))
        const moved = Math.hypot(input.aimX, input.aimY) > 0.14
        dot.setAttribute('fill', moved ? '#ffb45e' : 'rgba(255,255,255,0.85)')
      }
    } else if (mode === 'steer_pro') {
      setActive('[data-k="q"]', input.q)
      setActive('[data-k="w"]', input.w)
      setActive('[data-k="e"]', input.e)
      setActive('[data-k="a"]', input.a)
      setActive('[data-k="s"]', input.s)
      setActive('[data-k="d"]', input.d)
    } else if (mode === 'afterburner') {
      setActive('[data-k="shift"]', input.shift)
    } else if (mode === 'vulcan') {
      setActive('[data-k="space"]', input.space)
      const lmb = host.querySelector<SVGPathElement>('#guide-mouse-lmb')
      if (lmb) lmb.setAttribute('fill', input.mouseLeft ? 'rgba(247, 148, 29, 0.78)' : 'rgba(247, 148, 29, 0.32)')
    } else if (mode === 'sidewinder' || mode === 'agm88') {
      setActive('[data-k="f"]', input.fKey)
      const fKey = host.querySelector('[data-k="f"]')
      if (fKey) fKey.classList.toggle('lock-ready', isLocked)
      const rmb = host.querySelector<SVGPathElement>('#guide-mouse-rmb')
      if (rmb) {
        rmb.setAttribute(
          'fill',
          input.mouseRight || isLocked ? 'rgba(247, 148, 29, 0.78)' : 'rgba(255, 255, 255, 0.22)',
        )
      }
      const cap = host.querySelector('.guide-caption')
      if (cap) {
        cap.textContent =
          mode === 'agm88'
            ? isLocked
              ? isTouch()
                ? 'Locked · tap Missile'
                : 'Locked · fire'
              : 'Hold the bunker in the ring to lock'
            : isLocked
              ? isTouch()
                ? 'Locked · tap Missile'
                : 'Locked · fire'
              : 'Hold the target in the ring to lock'
      }
    } else if (mode === 'flares_alert') {
      setActive('[data-k="x"]', input.xKey)
    }
  }

  private buildGuideMarkup(mode: GuideMode): string {
    if (mode === 'steer_arcade') {
      return `
        <div class="guide-row">
          <div class="guide-group">
            ${svgMouseOutline('move')}
          </div>
          <span class="guide-or">or</span>
          <div class="guide-group">
            <div class="wasd-cluster">
              <div class="wasd-row"><span class="key-outline" data-k="w">W</span></div>
              <div class="wasd-row">
                <span class="key-outline" data-k="a">A</span>
                <span class="key-outline" data-k="s">S</span>
                <span class="key-outline" data-k="d">D</span>
              </div>
            </div>
          </div>
        </div>
        <span class="guide-caption">${isTouch() ? 'Drag the stick to steer · let go to level out' : 'Move the mouse or press WASD to steer'}</span>
      `
    }

    if (mode === 'steer_pro') {
      return `
        <div class="guide-row">
          <div class="wasd-cluster">
            <div class="wasd-row">
              <span class="key-outline" data-k="q">Q</span>
              <span class="key-outline" data-k="w">W</span>
              <span class="key-outline" data-k="e">E</span>
            </div>
            <div class="wasd-row">
              <span class="key-outline" data-k="a">A</span>
              <span class="key-outline" data-k="s">S</span>
              <span class="key-outline" data-k="d">D</span>
            </div>
          </div>
        </div>
        <span class="guide-caption">W/S Pitch, A/D Roll, Q/E Yaw</span>
      `
    }

    if (mode === 'afterburner') {
      return `
        <div class="guide-row">
          <span class="key-outline wide lock-ready" data-k="shift">Shift</span>
        </div>
        <span class="guide-caption">${isTouch() ? 'Hold Boost through the gold gates' : 'Hold Shift for afterburner boost'}</span>
      `
    }

    if (mode === 'vulcan') {
      return `
        <div class="guide-row">
          ${svgMouseOutline('left')}
          <span class="guide-or">or</span>
          <span class="key-outline space" data-k="space">Space</span>
        </div>
        <span class="guide-caption">${isTouch() ? 'Hold Gun with the yellow circle on a drone' : 'Hold to fire at the yellow lead circle'}</span>
      `
    }

    if (mode === 'sidewinder') {
      return `
        <div class="guide-row">
          ${svgMouseOutline('right')}
          <span class="guide-or">or</span>
          <span class="key-outline" data-k="f">F</span>
        </div>
        <span class="guide-caption">Hold enemy inside ring to lock</span>
      `
    }

    if (mode === 'agm88') {
      return `
        <div class="guide-row">
          <span class="key-outline" data-k="4">4</span>
          <span class="guide-or">then</span>
          ${svgMouseOutline('right')}
          <span class="guide-or">or</span>
          <span class="key-outline" data-k="f">F</span>
        </div>
        <span class="guide-caption">Hold the bunker in the ring to lock</span>
      `
    }

    if (mode === 'flares_alert') {
      return `
        <div class="guide-row">
          <span class="key-outline pulse" data-k="x">X</span>
        </div>
        <span class="guide-caption alert">${isTouch() ? 'Tap Flares' : 'Press X to deploy flares'}</span>
      `
    }

    return ''
  }

  private renderTitleScreen(sim: SkyRaptorSim, profile: PilotProfile): void {
    const tutDone = isTutorialComplete(profile)
    const hangarReady = isHangarUnlocked(profile)
    const openSkyReady = isOpenSkyUnlocked(profile)
    const squadronReady = isSquadronUnlocked(profile)
    const nextMission = Math.min(CAMPAIGN_MISSION_COUNT, highestCompletedMission(profile) + 1)

    if (!tutDone) {
      this.selectedMode = 'campaign'
      this.selectedMission = 1
    }

    // Online is people only; the AI pilots are listed, marked AI.
    const totalOnline = this.onlineHumanCount

    const topRightTools = [
      hangarReady
        ? `<button class="fb-dock-tool" data-modal="hangar" title="Hangar">${icon('wrench', 15)}<span>Hangar</span></button><div class="fb-dock-sep"></div>`
        : '',
      tutDone
        ? `<button class="fb-dock-tool" data-modal="pilots" title="Online pilots">${icon('users', 15)}<span>Online (${totalOnline})</span></button><div class="fb-dock-sep"></div>`
        : '',
      `<button class="fb-dock-tool icon-only" data-action="mute" title="Toggle sound">${icon(this.muted ? 'volumeX' : 'volume2', 15)}</button>`,
      `<button class="fb-dock-tool icon-only" data-action="theme" title="Toggle theme">${icon(this.theme === 'dark' ? 'sun' : 'moon', 15)}</button>`,
    ].join('')

    const modeSwitcher =
      tutDone && (openSkyReady || squadronReady)
        ? `<div class="fb-segmented" role="tablist">
            <button class="fb-seg-btn" data-mode="campaign" data-active="${this.selectedMode === 'campaign'}">Campaign</button>
            ${openSkyReady ? `<button class="fb-seg-btn" data-mode="opensky" data-active="${this.selectedMode === 'opensky'}">Open Sky</button>` : ''}
            ${squadronReady ? `<button class="fb-seg-btn" data-mode="squadron" data-active="${this.selectedMode === 'squadron'}">Squadron 6v6</button>` : ''}
          </div>`
        : ''

    let modeBody = ''
    const difficultyRow = `<div class="fb-segmented difficulty-seg" role="radiogroup" aria-label="Difficulty">
        ${DIFFICULTY_IDS.map(
          (id) =>
            `<button class="fb-seg-btn" role="radio" data-difficulty="${id}" data-active="${profile.difficulty === id}" aria-checked="${profile.difficulty === id}">${esc(DIFFICULTIES[id].label)}</button>`,
        ).join('')}
      </div>`
    if (!tutDone) {
      const m1 = getMissionDef(1)
      modeBody = `
        <div class="title-mission-box">
          <div class="row-title">1 · ${esc(m1.title)}</div>
          <div class="row-sub">${esc(m1.briefing[0]!.text)}</div>
        </div>
        ${difficultyRow}
      `
    } else if (this.selectedMode === 'campaign') {
      const mDef = CAMPAIGN_MISSIONS.find((m) => m.num === this.selectedMission) ?? CAMPAIGN_MISSIONS[0]!
      const chips = CAMPAIGN_MISSIONS.map((m) => {
        const unlocked = isMissionUnlocked(profile, m.num)
        const cleared = profile.completedMissions.includes(m.num)
        const stars = profile.missionStars[String(m.num)] ?? 0
        const mark = stars
          ? `<span class="mission-stars" aria-label="${stars} of 3 stars">${[0, 1, 2].map((i) => `<i data-on="${i < stars}"></i>`).join('')}</span>`
          : cleared
            ? `<span class="fb-check">${icon('check', 9)}</span>`
            : unlocked
              ? ''
              : icon('lock', 10)
        return `<button class="mission-chip tile" data-mission="${m.num}" data-selected="${this.selectedMission === m.num}" ${unlocked ? '' : 'disabled'} aria-label="Mission ${m.num}: ${esc(m.title)}">
          <span class="mission-num">${m.num}</span>${mark}
        </button>`
      }).join('')
      const key = String(mDef.num)
      const best = profile.bestMissionTimeSec[key]
      const board = getBoard(`mission-${mDef.num}`)!
      const bestLine =
        best !== undefined
          ? `<div class="title-best">${icon('trophy', 12)}<span>Best <b class="mono">${formatBoardValue(board, best)}</b> · par <b class="mono">${formatBoardValue(board, mDef.parSec)}</b></span></div>`
          : `<div class="title-best muted">${icon('trophy', 12)}<span>Par <b class="mono">${formatBoardValue(board, mDef.parSec)}</b></span></div>`
      modeBody = `
        <div class="mission-strip grid">${chips}</div>
        <div class="title-mission-box">
          <div class="title-mission-head">
            <div class="row-title">${mDef.num} · ${esc(mDef.title)}</div>
            <span class="fb-label">${esc(AIRSPACE_MAPS[mDef.mapId].name.split(' ')[0]!)}${mDef.night ? ' · night' : ''}</span>
          </div>
          <div class="row-sub">${esc(mDef.briefing[0]!.text)}</div>
          <ol class="mission-objectives">${mDef.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ol>
          ${bestLine}
        </div>
        ${difficultyRow}
      `
    } else {
      const mapIds: AirspaceMapId[] = ['pacific', 'canyon', 'storm', 'glacier']
      const mapChips = mapIds
        .map((id) => {
          const unlocked = isMapUnlocked(profile, id)
          return `<button class="mission-chip" data-map="${id}" data-selected="${this.selectedMap === id}" ${unlocked ? '' : 'disabled'}>
            ${unlocked ? '' : icon('lock', 11)}
            <span>${esc(AIRSPACE_MAPS[id].name.split(' ')[0]!)}</span>
          </button>`
        })
        .join('')
      const best =
        this.selectedMode === 'opensky'
          ? profile.bestOpenSkyScore > 0
            ? `Your best ${profile.bestOpenSkyScore.toLocaleString('en-US')} pts · ${profile.bestOpenSkyKills} kills`
            : ''
          : profile.bestSquadronScore > 0
            ? `Your best ${profile.bestSquadronScore.toLocaleString('en-US')} pts`
            : ''
      modeBody = `
        <div class="mission-strip">${mapChips}</div>
        <div class="title-mission-box">
          <div class="title-mission-head">
            <div class="row-title">${esc(AIRSPACE_MAPS[this.selectedMap].name)}</div>
            <span class="fb-label accent">12 jets</span>
          </div>
          <div class="row-sub">${this.selectedMode === 'opensky' ? 'Free-for-all dogfight with ace bounties' : '6v6 Blue Eagles vs Red Vipers'}</div>
          ${best ? `<div class="title-best">${icon('trophy', 12)}<span>${esc(best)}</span></div>` : ''}
        </div>
      `
    }

    const playLabel = !tutDone
      ? 'Start first flight'
      : this.selectedMode === 'campaign'
        ? this.selectedMission === nextMission && nextMission > 1
          ? `Continue Mission ${this.selectedMission}`
          : `Launch Mission ${this.selectedMission}`
        : this.selectedMode === 'opensky'
          ? 'Launch Open Sky'
          : 'Launch Squadron 6v6'

    const showFriendsInput = this.showRoomJoinRow || Boolean(this.activeRoom)

    this.uiLayer.innerHTML = `
      ${
        this.needsFsGesture
          ? `<div class="fs-gesture-banner interactive" id="fs-gesture-btn">
              <div class="fb-dialog" style="padding:20px 24px;text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center;">
                <div class="modal-title">Click anywhere for fullscreen & sound</div>
                <button class="btn btn-primary btn-lg">${icon('maximize', 16)}<span>Enter cockpit</span></button>
              </div>
            </div>`
          : ''
      }
      <div class="title-top-bar">
        <div class="callsign-pill">
          ${icon('plane', 14)}
          <span class="callsign-name">${esc(this.handle)}</span>
          ${tutDone ? `<span class="callsign-credits mono">${profile.credits.toLocaleString('en-US')} cr</span>` : ''}
        </div>
        <div class="fb-dock interactive">${topRightTools}</div>
      </div>

      <div class="title-overlay interactive">
        <header class="title-brand">
          <h1 class="title-logo" aria-label="Dogfight Simulator">${titleLogoSvg()}</h1>
          <div class="title-tagline">Jet combat · Flight school · 12-jet arena</div>
        </header>

        <div class="title-panels">
          <section class="fb-card title-card">
            <div class="title-header">
              <div>
                <div class="title-rank">${tutDone ? esc(getPilotRankLabel(profile.xp)) : 'Cadet pilot'}</div>
                <p class="title-sub">${esc(AIRFRAMES[profile.selectedAirframe].name)}</p>
              </div>
              ${tutDone ? `<span class="fb-label">${profile.completedMissions.length}/${CAMPAIGN_MISSION_COUNT} cleared</span>` : ''}
            </div>

            ${modeSwitcher}
            ${modeBody}

            <button class="btn btn-primary btn-lg" id="btn-launch-primary">
              ${icon('play', 16)}
              <span>${esc(playLabel)}</span>
            </button>

            ${
              showFriendsInput
                ? `<div class="friend-row">
                    <input class="fb-input mono" id="input-room-code" maxlength="10" placeholder="Room code (e.g. K7M2)" value="${this.activeRoom ? esc(this.activeRoom.replace(/^room-/i, '')) : ''}" />
                    <button class="btn" id="btn-join-friends">Join</button>
                  </div>`
                : `<button class="btn-ghost title-friends-toggle" id="btn-toggle-friends">${icon('users', 14)}<span>Play with friends</span></button>`
            }
          </section>

          ${this.renderBoardCard(sim, profile)}
        </div>
      </div>

      ${this.renderModalMarkup(sim, profile)}
    `

    this.bindTitleEvents(sim, profile)
  }

  /** The home-screen leaderboard: every board, switchable in place. */
  private renderBoardCard(sim: SkyRaptorSim, profile: PilotProfile): string {
    const board = this.currentBoard()
    this.loadBoard(board.id, sim, profile)
    const cached = this.boardCache.get(board.id)
    const page = cached?.page ?? null
    const subBoards = boardsInGroup(this.boardGroup)

    const groups = BOARD_GROUPS.map(
      (g) => `<button class="fb-seg-btn" data-board-group="${g.id}" data-active="${this.boardGroup === g.id}">${esc(g.label)}</button>`,
    ).join('')
    const subs =
      subBoards.length > 1
        ? `<div class="mission-strip board-subs${subBoards.length > 6 ? ' grid' : ''}">${subBoards
            .map(
              (b) =>
                `<button class="mission-chip${subBoards.length > 6 ? ' tile' : ''}" data-board="${b.id}" data-selected="${b.id === board.id}">${esc(subBoards.length > 6 ? b.label.replace(/^M/, '') : b.label)}</button>`,
            )
            .join('')}</div>`
        : ''

    const noun = board.metric === 'time' ? 'times' : board.metric === 'kills' ? 'kills' : 'scores'
    let list: string
    if (!cached) {
      list = `<div class="board-empty">Loading ${noun}…</div>`
    } else if (!page) {
      list = `<div class="board-empty">Leaderboard is offline right now.</div>`
    } else if (page.entries.length === 0) {
      list = `<div class="board-empty">No ${noun} yet. Be the first.</div>`
    } else {
      list = `<ol class="board-list">${page.entries
        .map(
          (e) => `<li class="board-row${e.isSelf ? ' self' : ''}">
            <span class="board-rank mono">${e.rank}</span>
            <span class="board-handle">${esc(e.handle)}${e.isSelf ? ' <span class="board-you">you</span>' : ''}</span>
            <span class="board-value mono">${esc(formatBoardValue(board, e.value))}</span>
          </li>`,
        )
        .join('')}</ol>`
    }

    let foot = ''
    if (page?.self) {
      foot = `<span>Your rank</span><b class="mono">#${page.self.rank} · ${esc(formatBoardValue(board, page.self.value))}</b>`
    } else if (cached) {
      const missionNum = board.id.startsWith('mission-') ? Number(board.id.slice(8)) : 0
      foot =
        board.metric === 'time'
          ? `<span>Clear Mission ${missionNum} to post a time</span>`
          : board.group === 'opensky'
            ? `<span>${isOpenSkyUnlocked(profile) ? 'Fly Open Sky to get on the board' : 'Clear Mission 3 to unlock Open Sky'}</span>`
            : `<span>${isSquadronUnlocked(profile) ? 'Fly Squadron 6v6 to get on the board' : 'Clear Mission 4 to unlock Squadron'}</span>`
    }

    return `<section class="fb-card board-card" aria-label="Leaderboards">
      <div class="board-head">
        <h2 class="board-title">${icon('trophy', 15)}<span>Leaderboards</span></h2>
        <span class="fb-label">${esc(board.title.split(' · ')[1] ?? '')}</span>
      </div>
      <div class="fb-segmented board-groups" role="tablist">${groups}</div>
      ${subs}
      ${list}
      ${foot ? `<div class="board-foot">${foot}</div>` : ''}
    </section>`
  }

  private renderInFlightHud(sim: SkyRaptorSim, profile: PilotProfile): void {
    const availWeapons = sim.getAvailableWeaponsForPlayer()
    const showFlares = sim.isFlaresVisibleForPlayer()
    const showAb = sim.isAfterburnerVisibleForPlayer()
    const isMp = sim.mode !== 'campaign' || Boolean(this.activeRoom)
    const p = sim.getPlayer()

    const weaponTools = availWeapons
      .map((w) => {
        const spec = WEAPONS[w]
        return `<button class="weapon-slot" data-weapon="${w}" data-active="${p?.selectedWeapon === w}">
          <span class="slot-key">${spec.keyHint}</span>
          <span>${spec.shortName}</span>
          <span class="weapon-ammo">${w === 'vulcan' ? '100%' : p?.ammo[w] ?? 0}</span>
        </button>`
      })
      .join('')

    const flareTool = showFlares
      ? `<button class="weapon-slot" data-action="flares">
          <span class="slot-key">X</span>
          <span>Flares</span>
          <span class="weapon-ammo">${p?.flareCharges ?? 6}</span>
        </button>`
      : ''

    const showBottomDock = availWeapons.length > 0 || showFlares

    this.uiLayer.innerHTML = `
      <div class="hud-top-bar">
        <div class="hud-top-left">
          <div class="tele-metric">
            <span class="tele-label" id="hud-mach">M 0.00</span>
            <span class="tele-val" id="hud-speed">0 kt</span>
          </div>
          <div class="tele-metric">
            <span class="tele-label">Alt</span>
            <span class="tele-val" id="hud-alt">0 ft</span>
          </div>
          <div class="tele-metric">
            <span class="tele-label">Hull</span>
            <div class="bar-track"><div class="bar-fill" id="hud-hull" style="width:100%"></div></div>
          </div>
          <div class="tele-metric" id="hud-ab-wrap" style="display:${showAb ? 'flex' : 'none'}">
            <span class="tele-label">Burner</span>
            <div class="bar-track"><div class="bar-fill" id="hud-ab" style="width:100%"></div></div>
          </div>
          ${
            sim.livesLeft !== null
              ? `<div class="tele-metric">
                  <span class="tele-label">Lives</span>
                  <span class="tele-val lives-val" id="hud-lives"></span>
                </div>`
              : ''
          }
        </div>

        <div class="hud-top-center">
          <div class="hud-objective-pill">
            <span class="hud-objective-title" id="hud-obj-title"></span>
            <span class="hud-objective-prog" id="hud-obj-prog"></span>
          </div>
          <div class="alert-banner" id="hud-alert" style="display:none"></div>
          <div class="shield-chip" id="hud-shield" style="display:none"></div>
          <div class="event-banner" id="hud-banner" style="display:none"></div>
          <div class="radio-subtitle" id="hud-radio-subtitle" style="opacity:0"></div>
        </div>

        <div class="hud-top-right">
          <div class="hud-icon-cluster interactive">
            ${
              this.activeRoom
                ? `<button class="hud-icon-btn" data-action="copy-invite" title="Copy room invite">
                    ${icon(this.inviteCopiedFeedback ? 'check' : 'copy', 14)}
                    <span>${this.inviteCopiedFeedback ? 'Copied' : this.activeRoom.replace('room-', '')}</span>
                  </button>`
                : ''
            }
            <button class="hud-icon-btn icon-only" data-action="mute" title="Toggle sound">${icon(this.muted ? 'volumeX' : 'volume2', 15)}</button>
            <button class="hud-icon-btn icon-only" data-action="toggle-menu" title="Flight options">${icon('menu', 15)}</button>
          </div>
          ${
            this.menuPopoverOpen
              ? `<div class="fb-surface hud-menu-popover interactive">
                  <button class="hud-menu-item" data-action="cockpit">
                    <span class="hud-menu-item-left">${icon('eye', 14)}<span>${this.cockpitOn ? 'Chase view' : 'Cockpit view'}</span></span>
                    <span class="fb-label mono">C</span>
                  </button>
                  <button class="hud-menu-item" data-action="controls">
                    <span class="hud-menu-item-left">${icon('sliders', 14)}<span>Flight</span></span>
                    <span class="hud-menu-item-right"><span class="fb-label ${this.flightModel === 'assisted' ? 'accent' : ''}">${esc(FLIGHT_MODEL_LABELS[this.flightModel])}</span><span class="fb-label mono">V</span></span>
                  </button>
                  <button class="hud-menu-item" data-action="music">
                    <span class="hud-menu-item-left">${icon('music', 14)}<span>Soundtrack</span></span>
                    <span class="fb-label ${this.musicOn ? 'accent' : ''}">${this.musicOn ? 'On' : 'Off'}</span>
                  </button>
                  <button class="hud-menu-item" data-action="theme">
                    <span class="hud-menu-item-left">${icon(this.theme === 'dark' ? 'sun' : 'moon', 14)}<span>${this.theme === 'dark' ? 'Light theme' : 'Dark theme'}</span></span>
                  </button>
                  <button class="hud-menu-item" data-action="fullscreen">
                    <span class="hud-menu-item-left">${icon('maximize', 14)}<span>Fullscreen</span></span>
                  </button>
                  <div class="hud-menu-sep"></div>
                  <button class="hud-menu-item" data-action="menu">
                    <span class="hud-menu-item-left">${icon('x', 14)}<span>Exit to menu</span></span>
                  </button>
                </div>`
              : ''
          }
        </div>
      </div>

      <div class="onscreen-guide${showBottomDock ? '' : ' no-dock'}" id="hud-onscreen-guide" style="display:none"></div>

      ${
        isMp
          ? `<div class="hud-mp-chat">
              ${
                this.chatOpen
                  ? `<div class="fb-surface chat-drawer interactive">
                      <div style="display:flex;align-items:center;justify-content:space-between;">
                        <span style="font-size:12px;font-weight:500;">Squadron chat</span>
                        <button class="btn-quiet" style="width:24px;height:24px" data-action="toggle-chat">${icon('x', 14)}</button>
                      </div>
                      <div class="chat-messages" id="hud-chat-list">
                        ${chatLines(sim.radioLog)
                          .map(
                            (r) =>
                              `<div><span class="radio-speaker${r.team === 'red' ? ' red' : ''}">${esc(r.speaker)}</span> <span>${esc(r.text)}</span></div>`,
                          )
                          .join('')}
                      </div>
                      <form id="radio-chat-form" style="display:flex;gap:6px;">
                        <input class="fb-input" id="radio-chat-input" style="flex:1;height:28px;" maxlength="120" placeholder="Message..." />
                        <button class="btn btn-primary btn-sm" type="submit">${icon('send', 13)}</button>
                      </form>
                    </div>`
                  : `<div class="hud-icon-cluster interactive">
                      <button class="hud-icon-btn" data-action="toggle-chat" title="Squadron chat (T)">
                        ${icon('messageSquare', 14)}
                        <span class="unread-dot" id="hud-unread-dot" style="display:${this.unreadChat ? 'inline-block' : 'none'}"></span>
                      </button>
                    </div>`
              }
            </div>`
          : ''
      }

      ${
        showBottomDock
          ? `<div class="hud-bottom-center interactive" id="hud-weapon-dock">
              ${weaponTools}${flareTool}
            </div>`
          : ''
      }

      <div class="touch-controls active" id="touch-controls">
        <div class="touch-stick-zone" id="touch-stick-zone"><div class="touch-stick-knob" id="touch-stick-knob"></div></div>
        <div class="touch-action-pad">
          <button class="touch-btn primary" data-touch="cannon">Gun</button>
          <button class="touch-btn" data-touch="missile">Missile</button>
          <button class="touch-btn" data-touch="burner">Boost</button>
          <button class="touch-btn" data-touch="flare">Flares</button>
        </div>
      </div>

      ${this.renderModalMarkup(sim, profile)}
    `

    this.hudBuilt = true
    this.lastGuideMode = 'none'
    this.elSpeed = this.uiLayer.querySelector('#hud-speed')
    this.elMach = this.uiLayer.querySelector('#hud-mach')
    this.elAlt = this.uiLayer.querySelector('#hud-alt')
    this.elHullFill = this.uiLayer.querySelector('#hud-hull')
    this.elAbWrap = this.uiLayer.querySelector('#hud-ab-wrap')
    this.elAbFill = this.uiLayer.querySelector('#hud-ab')
    this.elLives = this.uiLayer.querySelector('#hud-lives')
    this.elObjTitle = this.uiLayer.querySelector('#hud-obj-title')
    this.elObjProg = this.uiLayer.querySelector('#hud-obj-prog')
    this.elAlertBox = this.uiLayer.querySelector('#hud-alert')
    this.elShield = this.uiLayer.querySelector('#hud-shield')
    this.elBannerBox = this.uiLayer.querySelector('#hud-banner')
    this.elWeaponDock = this.uiLayer.querySelector('#hud-weapon-dock')
    this.elGuideHost = this.uiLayer.querySelector('#hud-onscreen-guide')
    this.elRadioSubtitle = this.uiLayer.querySelector('#hud-radio-subtitle')
    this.elChatList = this.uiLayer.querySelector('#hud-chat-list')
    this.elUnreadDot = this.uiLayer.querySelector('#hud-unread-dot')

    this.bindInFlightEvents(sim, profile)
  }

  private renderModalMarkup(sim: SkyRaptorSim, profile: PilotProfile): string {
    if (!this.modal) return ''

    if (this.modal === 'hangar') {
      const upgradesHtml = UPGRADE_TRACKS.map((t) => {
        const lv = profile.upgrades[t.id] ?? 0
        const maxed = lv >= t.maxLevel
        const cost = maxed ? 0 : t.costs[lv]!
        const pips = Array.from({ length: t.maxLevel }, (_, i) => `<span class="level-pip${i < lv ? ' filled' : ''}"></span>`).join('')
        return `<div class="row-card">
          <div>
            <div class="row-title">${esc(t.name)}</div>
            <div class="row-sub">${esc(t.detail)}</div>
            <div class="level-pips">${pips}</div>
          </div>
          ${
            maxed
              ? `<span class="fb-label accent">Maxed</span>`
              : `<button class="btn btn-sm ${profile.credits >= cost ? 'btn-primary' : ''}" data-upgrade="${t.id}" ${profile.credits >= cost ? '' : 'disabled'}>${cost} cr</button>`
          }
        </div>`
      }).join('')

      const framesHtml = (Object.keys(AIRFRAMES) as AirframeId[])
        .map((id) => {
          const f = AIRFRAMES[id]
          const owned = profile.unlockedAirframes.includes(id)
          const selected = profile.selectedAirframe === id
          const reqMet = f.unlockMission === 0 || profile.completedMissions.includes(f.unlockMission)
          const right = selected
            ? `<span class="fb-label accent">Equipped</span>`
            : owned
              ? `<button class="btn btn-sm" data-airframe="${id}">Equip</button>`
              : reqMet
                ? `<button class="btn btn-sm ${profile.credits >= f.cost ? 'btn-primary' : ''}" data-airframe="${id}" ${profile.credits >= f.cost ? '' : 'disabled'}>${f.cost} cr</button>`
                : `<span class="fb-label">Clear M${f.unlockMission}</span>`
          return `<div class="row-card">
            <div>
              <div class="row-title">${esc(f.name)}</div>
              <div class="row-sub">${esc(f.role)}</div>
            </div>
            ${right}
          </div>`
        })
        .join('')

      const liveryHtml = (Object.keys(LIVERIES) as LiveryId[])
        .map((id) => {
          const liv = LIVERIES[id]
          const reqMet = liv.unlockMission === 0 || profile.completedMissions.includes(liv.unlockMission)
          const active = profile.selectedLivery === id
          return `<button class="fb-chip" data-livery="${id}" data-selected="${active}" ${reqMet ? '' : 'disabled'}>
            ${reqMet ? '' : icon('lock', 11)}
            <span>${esc(liv.name)}</span>
          </button>`
        })
        .join('')

      return `<div class="modal-scrim interactive" data-close-scrim="true">
        <div class="fb-dialog modal-box wide">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <h2 class="modal-title">Jet hangar</h2>
              <span class="fb-label accent mono">${profile.credits} cr</span>
            </div>
            <button class="btn-quiet" data-close-modal="true" aria-label="Close">${icon('x', 16)}</button>
          </div>
          <div class="modal-body">
            <div class="section-label">Airframe systems</div>
            ${upgradesHtml}
            <div class="section-label">Jets</div>
            <div class="grid-2">${framesHtml}</div>
            <div class="section-label">Liveries</div>
            <div class="chip-wrap">${liveryHtml}</div>
          </div>
        </div>
      </div>`
    }

    if (this.modal === 'pilots') {
      const totalOnline = this.onlineHumanCount
      const rosterHtml = ONLINE_PILOT_ROSTER.slice(0, 10)
        .map(
          (p) => `<div class="row-card">
            <div>
              <div class="row-title">${esc(p.displayName)}</div>
              <div class="row-sub">${esc(p.rank)}</div>
            </div>
            <span class="fb-label">AI</span>
          </div>`,
        )
        .join('')

      return `<div class="modal-scrim interactive" data-close-scrim="true">
        <div class="fb-dialog modal-box wide">
          <div class="modal-header">
            <h2 class="modal-title">Online pilots (${totalOnline})</h2>
            <button class="btn-quiet" data-close-modal="true" aria-label="Close">${icon('x', 16)}</button>
          </div>
          <div class="modal-body">
            <div class="row-card">
              <div>
                <div class="row-title">Fill private rooms with AI pilots</div>
                <div class="row-sub">Adds wingmen and rivals alongside friends</div>
              </div>
              <button class="fb-switch" id="switch-friends-bots" data-on="${this.friendsWithBots}" aria-label="Fill private rooms with AI pilots">
                <span class="fb-switch-knob"></span>
              </button>
            </div>
            <div class="friend-row">
              <input class="fb-input mono" id="modal-room-code" maxlength="10" placeholder="4-char code" value="${this.activeRoom ? esc(this.activeRoom.replace('room-', '')) : ''}" />
              <button class="btn btn-primary" id="btn-modal-join">Join room</button>
              <button class="btn-ghost" id="btn-modal-copy">${icon('copy', 14)}<span>${this.inviteCopiedFeedback ? 'Copied' : 'Copy invite'}</span></button>
            </div>
            <div class="grid-2">${rosterHtml}</div>
          </div>
        </div>
      </div>`
    }

    if (this.modal === 'debrief' && sim.summary) {
      return this.renderDebriefModal(sim.summary, profile)
    }

    return ''
  }

  private renderDebriefModal(s: MatchSummary, profile: PilotProfile): string {
    const quickTags = ['Controls', 'Too hard', 'Too easy', 'Performance']
    const nextMissionNum = s.mode === 'campaign' && s.victory && s.missionNum < CAMPAIGN_MISSION_COUNT ? s.missionNum + 1 : null
    const showDaily = isTutorialComplete(profile) || profile.dailyKills > 0
    const dailyPct = Math.min(100, Math.round((profile.dailyKills / DAILY_SORTIE_GOAL) * 100))

    return `<div class="modal-scrim interactive">
      <div class="fb-dialog modal-box">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">${
              s.mode === 'campaign'
                ? `${esc(getMissionDef(s.missionNum).title)} · ${s.victory ? 'cleared' : 'failed'}`
                : s.victory
                  ? 'Sortie complete'
                  : 'Sortie ended'
            }</h2>
            <div class="row-sub">${esc(s.reason)}</div>
          </div>
          <button class="btn-quiet" data-action="debrief-menu" aria-label="Menu">${icon('x', 16)}</button>
        </div>
        <div class="modal-body">
          ${this.renderStars(s)}

          <div class="stat-strip">
            ${
              s.mode === 'campaign'
                ? `<div class="stat-cell"><span class="stat-label">Time</span><span class="stat-num">${formatBoardValue(getBoard('mission-1')!, s.durationSec)}</span></div>`
                : ''
            }
            <div class="stat-cell"><span class="stat-label">Kills</span><span class="stat-num">${s.kills}</span></div>
            <div class="stat-cell"><span class="stat-label">Evaded</span><span class="stat-num">${s.missilesEvaded}</span></div>
            ${s.mode === 'campaign' ? '' : `<div class="stat-cell"><span class="stat-label">Top Mach</span><span class="stat-num">${s.topMach.toFixed(2)}</span></div>`}
            <div class="stat-cell"><span class="stat-label">Credits</span><span class="stat-num">+${s.creditsEarned}</span></div>
          </div>

          ${this.renderRunBoards(s)}

          ${
            s.newlyUnlocked.length
              ? `<div class="row-card">
                  <div>
                    <div class="row-title">Unlocked</div>
                    <div class="row-sub">${esc(s.newlyUnlocked.join(', '))}</div>
                  </div>
                  <span class="fb-label accent">New</span>
                </div>`
              : ''
          }

          ${
            showDaily
              ? `<div class="row-card">
                  <div style="flex:1;min-width:0;">
                    <div class="row-title">Daily contract (${Math.min(DAILY_SORTIE_GOAL, profile.dailyKills)}/${DAILY_SORTIE_GOAL} kills)</div>
                    <div class="bar-track-modal"><div class="bar-fill" style="width:${dailyPct}%"></div></div>
                  </div>
                  <span class="fb-label ${profile.dailyClaimed ? 'accent' : ''}">${profile.dailyClaimed ? 'Claimed' : '+350 cr'}</span>
                </div>`
              : ''
          }

          <div class="feedback-strip">
            <div class="feedback-top">
              <span class="row-sub">${this.feedbackSent ? 'Thanks for the feedback.' : 'How did this sortie feel?'}</span>
              ${
                this.feedbackSent
                  ? ''
                  : `<div style="display:flex;gap:4px;">
                      <button class="btn-ghost" data-fb-vote="up" data-selected="${this.feedbackVote === 'up'}">${icon('thumbsUp', 14)}<span>Good</span></button>
                      <button class="btn-ghost" data-fb-vote="down" data-selected="${this.feedbackVote === 'down' ? 'danger' : 'false'}">${icon('thumbsDown', 14)}<span>Rough</span></button>
                    </div>`
              }
            </div>
            ${
              !this.feedbackSent && this.feedbackVote
                ? `<div class="chip-wrap">
                    ${quickTags
                      .map(
                        (t) =>
                          `<button class="fb-chip" data-fb-tag="${esc(t)}" data-selected="${this.feedbackTags.has(t)}">${esc(t)}</button>`,
                      )
                      .join('')}
                  </div>
                  <div style="display:flex;gap:6px;">
                    <input class="fb-input" id="fb-note-input" style="flex:1;height:30px;" maxlength="180" placeholder="Optional note..." value="${esc(this.feedbackNote)}" />
                    <button class="btn btn-sm" id="btn-fb-send">Send</button>
                  </div>`
                : ''
            }
          </div>
        </div>
        <div class="modal-footer">
          ${isHangarUnlocked(profile) ? `<button class="btn-ghost" data-modal="hangar">${icon('wrench', 14)}<span>Hangar</span></button>` : '<span></span>'}
          <div class="modal-footer-right">
            ${
              s.mode === 'campaign' && !s.victory && s.difficulty && s.difficulty !== 'easy'
                ? `<button class="btn-ghost" id="btn-debrief-easy">Retry on Easy</button>`
                : ''
            }
            <button class="btn" id="btn-debrief-retry">${icon('rotateCw', 14)}<span>Fly again</span></button>
            ${
              nextMissionNum
                ? `<button class="btn btn-primary" id="btn-debrief-next" data-next="${nextMissionNum}"><span>Mission ${nextMissionNum}</span>${icon('arrowRight', 15)}</button>`
                : `<button class="btn btn-primary" data-action="debrief-menu"><span>Continue</span></button>`
            }
          </div>
        </div>
      </div>
    </div>`
  }

  /** A cleared mission's three stars: par time, little damage, accuracy. */
  private renderStars(s: MatchSummary): string {
    if (s.mode !== 'campaign' || !s.victory || !s.stars) return ''
    const board = getBoard('mission-1')!
    const rows: Array<[boolean, string]> = [
      [s.stars.time, `Par ${formatBoardValue(board, s.parSec ?? 0)}`],
      [s.stars.damage, s.deaths > 0 ? `${s.deaths} ${s.deaths === 1 ? 'life' : 'lives'} lost` : `Hull ${Math.max(0, Math.round((1 - (s.hullLost ?? 0)) * 100))}% kept`],
      [s.stars.accuracy, `Accuracy ${Math.round((s.accuracy ?? 1) * 100)}%`],
    ]
    return `<div class="star-row" aria-label="${s.starCount ?? 0} of 3 stars">
      ${rows
        .map(
          ([on, label]) => `<div class="star-cell" data-on="${on}">
            ${icon('star', 18, on ? 'star-filled' : '')}
            <span>${esc(label)}</span>
          </div>`,
        )
        .join('')}
    </div>`
  }

  /** Where this sortie landed on the leaderboards, in the debrief. */
  private renderRunBoards(s: MatchSummary): string {
    const check = checkRun({
      mode: s.mode,
      missionNum: s.missionNum,
      score: s.score,
      kills: s.kills,
      timeSec: s.durationSec,
      victory: s.victory,
    })
    if (!check.ok || check.entries.length === 0) return ''
    if (this.runResultsFailed) {
      return `<div class="row-card"><div class="row-sub">Leaderboard is offline; this run was not posted.</div></div>`
    }
    if (!this.runResults) {
      return `<div class="row-card"><div class="row-sub">Posting to the leaderboard…</div></div>`
    }
    return this.runResults
      .map((r) => {
        const board = getBoard(r.board)
        if (!board) return ''
        return `<div class="row-card run-board${r.improved ? ' improved' : ''}">
          <div>
            <div class="row-title">${esc(board.title)}</div>
            <div class="row-sub">${r.improved ? 'New personal best' : `Your best ${esc(formatBoardValue(board, r.best))}`}</div>
          </div>
          <span class="run-board-rank mono">#${r.rank}</span>
        </div>`
      })
      .join('')
  }

  private bindTitleEvents(sim: SkyRaptorSim, profile: PilotProfile): void {
    this.uiLayer.querySelector('#fs-gesture-btn')?.addEventListener('click', () => {
      this.needsFsGesture = false
      this.cb.onFullscreen()
      this.renderDom(sim, profile)
    })

    this.uiLayer.querySelector('#btn-launch-primary')?.addEventListener('click', () => {
      this.cb.onStartSortie({
        mode: this.selectedMode,
        missionNum: this.selectedMission,
        mapId: this.selectedMap,
      })
    })

    this.uiLayer.querySelector('#btn-toggle-friends')?.addEventListener('click', () => {
      this.showRoomJoinRow = true
      this.renderDom(sim, profile)
      this.uiLayer.querySelector<HTMLInputElement>('#input-room-code')?.focus()
    })

    this.uiLayer.querySelector('#btn-join-friends')?.addEventListener('click', () => {
      const code = this.uiLayer.querySelector<HTMLInputElement>('#input-room-code')?.value.trim() ?? ''
      this.cb.onJoinRoom(code, this.friendsWithBots)
    })

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode as GameModeId
        this.followSelection()
        this.renderDom(sim, profile)
      })
    })

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMission = Number(btn.dataset.mission)
        this.followSelection()
        this.renderDom(sim, profile)
      })
    })

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSetDifficulty(btn.dataset.difficulty as DifficultyId))
    })

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMap = btn.dataset.map as AirspaceMapId
        this.renderDom(sim, profile)
      })
    })

    this.bindSharedChromeAndModalEvents(sim, profile)
  }

  private bindInFlightEvents(sim: SkyRaptorSim, profile: PilotProfile): void {
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectWeapon(btn.dataset.weapon as WeaponId)
      })
    })

    this.uiLayer.querySelector('[data-action="flares"]')?.addEventListener('click', () => this.cb.onDeployFlares())
    this.uiLayer.querySelector('[data-action="toggle-menu"]')?.addEventListener('click', () => {
      this.menuPopoverOpen = !this.menuPopoverOpen
      this.renderDom(sim, profile)
    })
    this.uiLayer.querySelector('[data-action="cockpit"]')?.addEventListener('click', () => {
      this.menuPopoverOpen = false
      this.cb.onToggleCockpit()
    })
    this.uiLayer.querySelector('[data-action="controls"]')?.addEventListener('click', () => {
      this.cb.onCycleFlightModel()
    })
    this.uiLayer.querySelector('[data-action="music"]')?.addEventListener('click', () => this.cb.onToggleMusic())
    this.uiLayer.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.menuPopoverOpen = false
      this.cb.onReturnToMenu()
    })
    this.uiLayer.querySelector('[data-action="copy-invite"]')?.addEventListener('click', async () => {
      await this.cb.onCopyInvite()
      this.inviteCopiedFeedback = true
      this.renderDom(sim, profile)
      setTimeout(() => {
        this.inviteCopiedFeedback = false
        this.renderDom(sim, profile)
      }, 1800)
    })

    this.uiLayer.querySelectorAll('[data-action="toggle-chat"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.chatOpen = !this.chatOpen
        if (this.chatOpen) this.unreadChat = false
        this.renderDom(sim, profile)
      })
    })

    this.uiLayer.querySelector('#radio-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault()
      const inp = this.uiLayer.querySelector<HTMLInputElement>('#radio-chat-input')
      if (inp && inp.value.trim()) {
        this.cb.onSendChat(inp.value.trim())
        inp.value = ''
      }
    })

    this.bindSharedChromeAndModalEvents(sim, profile)
  }

  private bindSharedChromeAndModalEvents(sim: SkyRaptorSim, profile: PilotProfile): void {
    this.uiLayer.querySelector('[data-action="mute"]')?.addEventListener('click', () => this.cb.onToggleMute())
    this.uiLayer.querySelector('[data-action="theme"]')?.addEventListener('click', () => {
      this.toggleTheme()
      this.cb.onToggleTheme()
      this.renderDom(sim, profile)
    })
    this.uiLayer.querySelector('[data-action="fullscreen"]')?.addEventListener('click', () => {
      this.menuPopoverOpen = false
      this.cb.onFullscreen()
    })

    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openModal(btn.dataset.modal as ModalId, profile, sim)
      })
    })

    this.uiLayer.querySelectorAll('[data-close-modal="true"]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal(profile, sim))
    })
    this.uiLayer.querySelector('[data-close-scrim="true"]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeModal(profile, sim)
    })

    // Hangar
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onBuyUpgrade(btn.dataset.upgrade as UpgradeTrackId)
        this.renderDom(sim, profile)
      })
    })
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-airframe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectAirframe(btn.dataset.airframe as AirframeId)
        this.renderDom(sim, profile)
      })
    })
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-livery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectLivery(btn.dataset.livery as LiveryId)
        this.renderDom(sim, profile)
      })
    })

    // Home-screen leaderboards
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-board-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.boardGroup = btn.dataset.boardGroup as BoardGroup
        this.renderDom(sim, profile)
      })
    })
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-board]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = getBoard(btn.dataset.board ?? '')
        if (!b) return
        this.boardGroup = b.group
        this.boardByGroup[b.group] = b.id
        this.renderDom(sim, profile)
      })
    })

    // Pilots modal
    this.uiLayer.querySelector('#switch-friends-bots')?.addEventListener('click', () => {
      this.friendsWithBots = !this.friendsWithBots
      this.renderDom(sim, profile)
    })
    this.uiLayer.querySelector('#btn-modal-join')?.addEventListener('click', () => {
      const code = this.uiLayer.querySelector<HTMLInputElement>('#modal-room-code')?.value.trim() ?? ''
      this.modal = null
      this.cb.onJoinRoom(code, this.friendsWithBots)
    })
    this.uiLayer.querySelector('#btn-modal-copy')?.addEventListener('click', async () => {
      await this.cb.onCopyInvite()
      this.inviteCopiedFeedback = true
      this.renderDom(sim, profile)
    })

    // Debrief actions & quiet feedback
    this.uiLayer.querySelectorAll('[data-action="debrief-menu"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.modal = null
        this.cb.onReturnToMenu()
      })
    })
    this.uiLayer.querySelector('#btn-debrief-easy')?.addEventListener('click', () => {
      this.modal = null
      this.cb.onSetDifficulty('easy')
      this.cb.onStartSortie({ mode: sim.mode, missionNum: sim.missionNum, mapId: sim.mapId })
    })
    this.uiLayer.querySelector('#btn-debrief-retry')?.addEventListener('click', () => {
      this.modal = null
      this.cb.onStartSortie({ mode: sim.mode, missionNum: sim.missionNum, mapId: sim.mapId })
    })
    this.uiLayer.querySelector<HTMLButtonElement>('#btn-debrief-next')?.addEventListener('click', (e) => {
      const next = Number((e.currentTarget as HTMLButtonElement).dataset.next)
      this.modal = null
      this.selectedMission = next
      this.followSelection()
      this.cb.onStartSortie({ mode: 'campaign', missionNum: next, mapId: this.selectedMap })
    })
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-fb-vote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.feedbackVote = btn.dataset.fbVote as 'up' | 'down'
        this.renderDom(sim, profile)
      })
    })
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-fb-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.fbTag ?? ''
        if (this.feedbackTags.has(tag)) this.feedbackTags.delete(tag)
        else this.feedbackTags.add(tag)
        this.renderDom(sim, profile)
      })
    })
    this.uiLayer.querySelector('#fb-note-input')?.addEventListener('input', (e) => {
      this.feedbackNote = (e.target as HTMLInputElement).value
    })
    this.uiLayer.querySelector('#btn-fb-send')?.addEventListener('click', async () => {
      if (!this.feedbackVote) return
      await this.cb.onSubmitFeedback(this.feedbackVote, [...this.feedbackTags], this.feedbackNote)
      this.feedbackSent = true
      this.renderDom(sim, profile)
    })
  }

  private drawObjective(
    ctx: CanvasRenderingContext2D,
    obj: ProjectedMarker,
    markers: ProjectedMarker[],
    cx: number,
    cy: number,
    w: number,
    h: number,
  ): void {
    drawObjectiveImpl(ctx, obj, markers, cx, cy, w, h)
  }

  /** 60+ FPS 2D Canvas Flight & Tactical HUD (reticle, lock ring, cockpit pitch ladder, radar, markers). */
  private drawHudCanvas(
    sim: SkyRaptorSim,
    markers: ProjectedMarker[],
    aimX: number,
    aimY: number,
  ): void {
    const w = this.hudCanvas.clientWidth || window.innerWidth
    const h = this.hudCanvas.clientHeight || window.innerHeight
    const ctx = this.hudCtx
    ctx.clearRect(0, 0, w, h)

    if (sim.isDemoBackdrop || sim.ended) return
    const p = sim.getPlayer()
    if (!p || !p.alive) return

    const cx = w * 0.5
    const cy = h * 0.5
    const hudGreen = '#5ef289'
    const hudRed = '#ff4b4b'
    const hudAmber = '#f4b952'
    const hudBlue = '#6eb4ff'

    ctx.save()
    ctx.strokeStyle = this.cockpitOn ? hudGreen : 'rgba(235, 236, 234, 0.72)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(cx - 12, cy)
    ctx.lineTo(cx - 4, cy)
    ctx.moveTo(cx + 4, cy)
    ctx.lineTo(cx + 12, cy)
    ctx.moveTo(cx, cy - 10)
    ctx.lineTo(cx, cy - 4)
    ctx.stroke()

    if (sim.hitMarkerTimer > 0) {
      ctx.strokeStyle = hudRed
      ctx.lineWidth = 2.2
      const s = 9
      ctx.beginPath()
      ctx.moveTo(cx - s, cy - s)
      ctx.lineTo(cx - 3, cy - 3)
      ctx.moveTo(cx + s, cy - s)
      ctx.lineTo(cx + 3, cy - 3)
      ctx.moveTo(cx - s, cy + s)
      ctx.lineTo(cx - 3, cy + 3)
      ctx.moveTo(cx + s, cy + s)
      ctx.lineTo(cx + 3, cy + 3)
      ctx.stroke()
    }

    if (!this.proControls) {
      const mx = cx + aimX * Math.min(w, h) * 0.46
      const my = cy - aimY * Math.min(w, h) * 0.46
      ctx.strokeStyle = 'rgba(235, 236, 234, 0.55)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(mx, my, 12, 0, Math.PI * 2)
      ctx.stroke()
      if (Math.hypot(mx - cx, my - cy) > 18) {
        ctx.strokeStyle = 'rgba(235, 236, 234, 0.22)'
        ctx.setLineDash([4, 5])
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(mx, my)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }

    const avail = sim.getAvailableWeaponsForPlayer()
    const hasMissile = avail.some((k) => k !== 'vulcan')
    if (hasMissile && p.lockProgress > 0.04) {
      const locked = p.lockProgress >= 0.92
      const r = Math.min(w, h) * 0.13
      ctx.strokeStyle = locked ? hudRed : hudGreen
      ctx.lineWidth = locked ? 2.4 : 1.6
      ctx.beginPath()
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.lockProgress)
      ctx.stroke()
      if (locked) {
        // Above the ring: below it sits on the jet in the chase view.
        ctx.font = '600 12px "DM Mono", monospace'
        ctx.fillStyle = hudRed
        ctx.textAlign = 'center'
        ctx.fillText('LOCK', cx, cy - r - 8)
      }
    }

    if (this.cockpitOn) {
      const { headingDeg, pitchRad, rollRad } = extractFlightAngles(p.flight.quat)
      ctx.save()
      ctx.shadowColor = 'rgba(0, 14, 6, 0.92)'
      ctx.shadowBlur = 4
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(-rollRad)

      ctx.strokeStyle = 'rgba(94, 242, 137, 0.92)'
      ctx.fillStyle = '#7aff9e'
      ctx.font = '600 11px "DM Mono", monospace'
      const pxPerDeg = 5.2
      const pitchDeg = (pitchRad * 180) / Math.PI

      const hy = pitchDeg * pxPerDeg
      if (Math.abs(hy) < h * 0.42) {
        ctx.lineWidth = 2.0
        ctx.beginPath()
        ctx.moveTo(-120, hy)
        ctx.lineTo(-36, hy)
        ctx.moveTo(36, hy)
        ctx.lineTo(120, hy)
        ctx.stroke()
      }

      for (let deg = -40; deg <= 40; deg += 10) {
        if (deg === 0) continue
        const ly = (pitchDeg - deg) * pxPerDeg
        if (Math.abs(ly) > h * 0.34) continue
        ctx.lineWidth = 1.5
        if (deg < 0) ctx.setLineDash([6, 4])
        else ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(-72, ly)
        ctx.lineTo(-32, ly)
        ctx.moveTo(32, ly)
        ctx.lineTo(72, ly)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.textAlign = 'right'
        ctx.fillText(String(deg), -78, ly + 4)
        ctx.textAlign = 'left'
        ctx.fillText(String(deg), 78, ly + 4)
      }
      ctx.restore()

      ctx.fillStyle = '#7aff9e'
      ctx.font = '600 12px "DM Mono", monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°   ${p.flight.gForce.toFixed(1)}G`, cx, cy - h * 0.28)
      ctx.restore()
    }

    // Circular radar mini-scope (only once combat/M2+ starts or Cockpit is active)
    if (this.cockpitOn || sim.missionNum >= 2 || sim.mode !== 'campaign') {
      // Narrow screens keep the bottom corners for the touch stick and action pad.
      const narrow = w < 720
      const rRad = narrow ? 40 : 54
      const rcx = w - rRad - (narrow ? 12 : 18)
      const rcy = narrow ? 172 + rRad : h - rRad - 18
      ctx.save()
      ctx.fillStyle = this.cockpitOn ? 'rgba(10, 26, 16, 0.72)' : 'rgba(16, 19, 17, 0.62)'
      ctx.strokeStyle = this.cockpitOn ? 'rgba(94, 242, 137, 0.6)' : 'rgba(255, 255, 255, 0.24)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(rcx, rcy, rRad, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
      ctx.beginPath()
      ctx.arc(rcx, rcy, rRad * 0.5, 0, Math.PI * 2)
      ctx.stroke()

      const { headingDeg } = extractFlightAngles(p.flight.quat)
      const hRad = (headingDeg * Math.PI) / 180
      const cosH = Math.cos(hRad)
      const sinH = Math.sin(hRad)
      const maxR = p.stats.radarRange

      ctx.fillStyle = hudGreen
      ctx.beginPath()
      ctx.moveTo(rcx, rcy - 5)
      ctx.lineTo(rcx - 4, rcy + 4)
      ctx.lineTo(rcx + 4, rcy + 4)
      ctx.closePath()
      ctx.fill()

      const plotBlip = (wx: number, wz: number, color: string, size: number) => {
        const dx = wx - p.flight.pos[0]
        const dz = wz - p.flight.pos[2]
        const rx = dx * cosH + dz * sinH
        const rz = -dx * sinH + dz * cosH
        const sx = (rx / maxR) * (rRad - 6)
        const sy = (rz / maxR) * (rRad - 6)
        const len = Math.hypot(sx, sy)
        const cl = len > rRad - 6 ? (rRad - 6) / len : 1
        ctx.fillStyle = color
        ctx.fillRect(rcx + sx * cl - size * 0.5, rcy + sy * cl - size * 0.5, size, size)
      }

      const isFfa = sim.mode === 'opensky'
      for (const j of sim.jets) {
        if (!j.alive || j.isPlayer) continue
        const enemy = isFfa || j.team !== p.team
        plotBlip(j.flight.pos[0], j.flight.pos[2], j.isBoss ? hudAmber : enemy ? hudRed : hudBlue, j.isBoss ? 6 : 4.5)
      }
      for (const m of sim.missiles) {
        if (m.targetId === p.id && !m.divertedByFlare) {
          plotBlip(m.pos[0], m.pos[2], '#ffffff', 4)
        }
      }
      const objective = sim.getObjectiveTarget()
      if (objective) plotBlip(objective.pos[0], objective.pos[2], '#ffb347', 6)
      ctx.restore()
    }

    // The objective: brackets when it is in view, an arrow around the reticle when it is not.
    const obj = markers.find((m) => m.kind === 'objective')
    if (obj) this.drawObjective(ctx, obj, markers, cx, cy, w, h)

    // Ground ahead: "Pull up" (or the assist doing it).
    if (p.flight.pullUpWarning || p.flight.autoGcasActive) {
      const blink = p.flight.autoGcasActive || Math.sin(performance.now() / 110) > -0.2
      if (blink) {
        ctx.font = '700 18px "Google Sans Flex", system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = p.flight.autoGcasActive ? hudAmber : hudRed
        ctx.fillText(p.flight.autoGcasActive ? 'Pull-up assist' : 'PULL UP', cx, cy + Math.min(w, h) * 0.19)
      }
    }

    // Projected 3D Markers (Enemy Diamonds, Lead-Aim Gun Pipper, Sky Rings & Missile Chevrons)
    ctx.font = '500 11px "DM Mono", monospace'
    for (const m of markers) {
      if (m.kind === 'objective') continue
      const margin = 34
      const clampedX = Math.max(margin, Math.min(w - margin, m.x))
      const clampedY = Math.max(margin, Math.min(h - margin, m.y))
      const onScreen = m.inFront && m.x >= margin && m.x <= w - margin && m.y >= margin && m.y <= h - margin

      const color =
        m.kind === 'boss'
          ? hudAmber
          : m.kind === 'enemy' || m.kind === 'ground' || m.kind === 'missile'
            ? hudRed
            : m.kind === 'ring'
              ? '#8fd16a'
              : hudBlue

      if (!onScreen) {
        if (m.kind === 'ally') continue
        const ang = Math.atan2(clampedY - cy, clampedX - cx)
        ctx.save()
        ctx.translate(clampedX, clampedY)
        ctx.rotate(ang)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(8, 0)
        ctx.lineTo(-6, -5)
        ctx.lineTo(-6, 5)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
        continue
      }

      ctx.strokeStyle = color
      ctx.lineWidth = m.locked ? 2.2 : 1.5
      const sz = m.kind === 'ring' ? 14 : m.locked ? 15 : 11
      if (m.kind === 'ring') {
        ctx.beginPath()
        ctx.arc(m.x, m.y, sz, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.moveTo(m.x, m.y - sz)
        ctx.lineTo(m.x + sz, m.y)
        ctx.lineTo(m.x, m.y + sz)
        ctx.lineTo(m.x - sz, m.y)
        ctx.closePath()
        ctx.stroke()
      }

      // Names only where they help: the objective, the locked target, bosses, jets inside 1.2 km.
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      const named = m.objective || m.locked || m.kind === 'boss' || m.kind === 'ring' || m.kind === 'awacs' || (m.kind !== 'ground' && m.dist < 1200)
      ctx.fillText(named ? `${m.label} ${Math.round(m.dist)}m` : `${Math.round(m.dist)}m`, m.x, m.y - sz - 6)

      if (m.leadVisible && m.leadX !== undefined && m.leadY !== undefined) {
        ctx.strokeStyle = 'rgba(255, 228, 138, 0.88)'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(m.leadX, m.leadY, 9, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(m.leadX, m.leadY, 2, 0, Math.PI * 2)
        ctx.fillStyle = '#ffe48a'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255, 228, 138, 0.35)'
        ctx.beginPath()
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(m.leadX, m.leadY)
        ctx.stroke()
      }
    }

    ctx.restore()
  }
}

/** Brackets on the objective when it is near the middle of the view; otherwise an arrow toward it. */
function drawObjectiveImpl(
  ctx: CanvasRenderingContext2D,
  obj: ProjectedMarker,
  markers: ProjectedMarker[],
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  const orange = '#ffb347'
  const margin = 40
  const visible = obj.inFront && obj.x > margin && obj.x < w - margin && obj.y > margin && obj.y < h - margin
  const dist = obj.dist >= 1000 ? `${(obj.dist / 1000).toFixed(1)} km` : `${Math.round(obj.dist)} m`
  ctx.save()
  ctx.strokeStyle = orange
  ctx.fillStyle = orange
  ctx.lineWidth = 2
  if (visible) {
    const s = 17
    const k = 6
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as Array<[number, number]>) {
      ctx.beginPath()
      ctx.moveTo(obj.x + sx * s, obj.y + sy * (s - k))
      ctx.lineTo(obj.x + sx * s, obj.y + sy * s)
      ctx.lineTo(obj.x + sx * (s - k), obj.y + sy * s)
      ctx.stroke()
    }
    // A target without a marker of its own (a climb point, a gate) gets its label here.
    const covered = markers.some((m) => m !== obj && m.kind !== 'objective' && m.inFront && Math.hypot(m.x - obj.x, m.y - obj.y) < 8)
    if (!covered) {
      ctx.font = '500 11px "DM Mono", monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`${obj.label} ${dist}`, obj.x, obj.y - s - 6)
    }
    ctx.restore()
    return
  }
  // Off screen (or behind): an arrow on a ring around the reticle, pointing the shortest way to turn.
  let dx = obj.x - cx
  let dy = obj.y - cy
  if (!obj.inFront && Math.hypot(dx, dy) < 1) dy = 1
  const len = Math.hypot(dx, dy) || 1
  dx /= len
  dy /= len
  const r = Math.min(w, h) * 0.2
  const ax = cx + dx * r
  const ay = cy + dy * r
  const ang = Math.atan2(dy, dx)
  ctx.translate(ax, ay)
  ctx.rotate(ang)
  ctx.beginPath()
  ctx.moveTo(14, 0)
  ctx.lineTo(-7, -10)
  ctx.lineTo(-3, 0)
  ctx.lineTo(-7, 10)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.fillStyle = orange
  ctx.font = '500 11px "DM Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(`${obj.label} ${dist}`, cx + dx * (r + 26), cy + dy * (r + 26) + 4)
  ctx.restore()
}

/** The cover's lockup: chunky white letters with a navy outline and a dropped navy block shadow. */
function titleLogoSvg(): string {
  const line = (text: string, y: number, size: number, len: number) => `
    <text class="logo-shadow" x="300" y="${y + 9}" font-size="${size}" textLength="${len}" lengthAdjust="spacingAndGlyphs">${text}</text>
    <text class="logo-ink" x="300" y="${y}" font-size="${size}" textLength="${len}" lengthAdjust="spacingAndGlyphs">${text}</text>`
  return `<svg viewBox="0 0 600 236" role="img" aria-hidden="true" focusable="false">
    <g transform="rotate(-4 300 118)">
      ${line('DOGFIGHT', 104, 112, 540)}
      ${line('SIMULATOR', 204, 86, 440)}
    </g>
  </svg>`
}

/** Crisp outlined vector mouse icon (shows 4-way movement arrows, Left Click, or Right Click). */
function svgMouseOutline(variant: 'move' | 'left' | 'right'): string {
  if (variant === 'move') {
    return `<svg class="mouse-guide-svg" width="44" height="54" viewBox="0 0 44 54" fill="none" aria-hidden="true">
      <rect x="10" y="9" width="24" height="36" rx="12" fill="rgba(12,16,14,0.30)" stroke="rgba(255,255,255,0.78)" stroke-width="1.6"/>
      <line x1="22" y1="9" x2="22" y2="22" stroke="rgba(255,255,255,0.55)" stroke-width="1.3"/>
      <line x1="10" y1="22" x2="34" y2="22" stroke="rgba(255,255,255,0.42)" stroke-width="1.2"/>
      <circle id="guide-mouse-dot" cx="22" cy="29" r="3" fill="rgba(255,255,255,0.88)"/>
      <path d="M22 2 L19 5.5 M22 2 L25 5.5" stroke="rgba(255,255,255,0.72)" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M22 52 L19 48.5 M22 52 L25 48.5" stroke="rgba(255,255,255,0.72)" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M2 27 L5.5 24 M2 27 L5.5 30" stroke="rgba(255,255,255,0.72)" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M42 27 L38.5 24 M42 27 L38.5 30" stroke="rgba(255,255,255,0.72)" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`
  }

  const isLeft = variant === 'left'
  return `<svg class="mouse-guide-svg" width="32" height="44" viewBox="0 0 32 44" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="24" height="36" rx="12" fill="rgba(12,16,14,0.30)" stroke="rgba(255,255,255,0.78)" stroke-width="1.6"/>
    ${
      isLeft
        ? `<path id="guide-mouse-lmb" d="M4.8 16 C4.8 9.5 9.5 4.8 16 4.8 L16 19 L4.8 19 Z" fill="rgba(247,148,29,0.35)"/>`
        : `<path id="guide-mouse-rmb" d="M16 4.8 C22.5 4.8 27.2 9.5 27.2 16 L27.2 19 L16 19 Z" fill="rgba(247,148,29,0.35)"/>`
    }
    <line x1="16" y1="4" x2="16" y2="19" stroke="rgba(255,255,255,0.72)" stroke-width="1.4"/>
    <line x1="4" y1="19" x2="28" y2="19" stroke="rgba(255,255,255,0.55)" stroke-width="1.3"/>
  </svg>`
}

/** Phones and tablets: guidance names the on-screen buttons instead of keys. */
function isTouch(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
