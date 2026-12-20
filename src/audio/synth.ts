// Procedural Top-Gun-Style Web Audio Aviation Synthesizer (`src/audio/synth.ts`):
// - Deep jet turbine roar + thunderous afterburner crackle mapped continuously to Mach speed
// - Rapid BRRRRRRT 20mm Vulcan rotary cannon bursts
// - Authentic AIM-9X Sidewinder low growl -> sharp high-pitched continuous LOCK TONE!
// - Missile launch whoosh, frantic cockpit BEEP-BEEP-BEEP missile alert, flare pop-hiss,
//   crisp sonic boom thump, distant/close explosions, UI clicks, and toggleable 80s-heroic synth rock loop!

import type { SimSoundEvent } from '../engine/sim'

export class AviationAudioSynth {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private turbineOsc: OscillatorNode | null = null
  private turbineGain: GainNode | null = null
  private abNoiseGain: GainNode | null = null
  private abFilter: BiquadFilterNode | null = null
  private lockOsc: OscillatorNode | null = null
  private lockGain: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null

  private alertBeepTimer = 0
  private pullUpTimer = 0
  private musicStep = 0
  private musicTimer = 0

  muted = false
  musicEnabled = true

  /** Must be called on first user pointer/key gesture to unlock Web Audio cleanly. */
  unlock(): void {
    if (typeof window === 'undefined') return
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      this.ctx = ctx

      const master = ctx.createGain()
      master.gain.value = this.muted ? 0 : 0.42
      master.connect(ctx.destination)
      this.masterGain = master

      // Reusable 2-second white noise buffer for jet roar, afterburner, flare hiss & explosions
      const len = ctx.sampleRate * 2
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      this.noiseBuffer = buf

      // Continuous turbine hum
      const tOsc = ctx.createOscillator()
      tOsc.type = 'sawtooth'
      tOsc.frequency.value = 82
      const tFilter = ctx.createBiquadFilter()
      tFilter.type = 'lowpass'
      tFilter.frequency.value = 340
      const tGain = ctx.createGain()
      tGain.gain.value = 0
      tOsc.connect(tFilter)
      tFilter.connect(tGain)
      tGain.connect(master)
      tOsc.start()
      this.turbineOsc = tOsc
      this.turbineGain = tGain

      // Continuous jet/afterburner roar noise layer
      const abSrc = ctx.createBufferSource()
      abSrc.buffer = buf
      abSrc.loop = true
      const abFilt = ctx.createBiquadFilter()
      abFilt.type = 'bandpass'
      abFilt.frequency.value = 280
      abFilt.Q.value = 0.7
      const abGain = ctx.createGain()
      abGain.gain.value = 0
      abSrc.connect(abFilt)
      abFilt.connect(abGain)
      abGain.connect(master)
      abSrc.start()
      this.abFilter = abFilt
      this.abNoiseGain = abGain

      // Authentic Sidewinder IR seeker tone (low growl while locking -> sharp 1320 Hz pitch on LOCK!)
      const lOsc = ctx.createOscillator()
      lOsc.type = 'square'
      lOsc.frequency.value = 420
      const lFilter = ctx.createBiquadFilter()
      lFilter.type = 'bandpass'
      lFilter.frequency.value = 1100
      const lGain = ctx.createGain()
      lGain.gain.value = 0
      lOsc.connect(lFilter)
      lFilter.connect(lGain)
      lGain.connect(master)
      lOsc.start()
      this.lockOsc = lOsc
      this.lockGain = lGain
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04)
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled
  }

  /** Updates continuous turbine, afterburner, Sidewinder lock growl/tone, missile alert & synth soundtrack! */
  updateContinuous(params: {
    inFlight: boolean
    speedMach: number
    afterburner: boolean
    lockProgress: number // 0..1
    hasLockTarget: boolean
    incomingMissileDist: number | null
    /** Highest lock an enemy holds on the player (0..1): a slower warning tone before a launch. */
    enemyLock?: number
    /** Ground ahead: the pull-up call. */
    pullUp?: boolean
    dt: number
  }): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime

    if (!params.inFlight || this.muted) {
      this.turbineGain?.gain.setTargetAtTime(0, now, 0.08)
      this.abNoiseGain?.gain.setTargetAtTime(0, now, 0.08)
      this.lockGain?.gain.setTargetAtTime(0, now, 0.05)
      return
    }

    // 1. Turbine pitch & afterburner roar
    const mach = Math.max(0.25, Math.min(1.5, params.speedMach))
    this.turbineOsc?.frequency.setTargetAtTime(68 + mach * 95 + (params.afterburner ? 28 : 0), now, 0.06)
    this.turbineGain?.gain.setTargetAtTime(0.06 + mach * 0.045, now, 0.08)
    this.abFilter?.frequency.setTargetAtTime(params.afterburner ? 520 + mach * 240 : 210 + mach * 140, now, 0.07)
    this.abNoiseGain?.gain.setTargetAtTime(params.afterburner ? 0.24 : 0.045 + mach * 0.04, now, 0.08)

    // 2. Authentic Sidewinder IR growl -> high lock tone!
    if (params.hasLockTarget && params.lockProgress > 0.08) {
      const locked = params.lockProgress >= 0.92
      const targetFreq = locked ? 1320 : 390 + params.lockProgress * 260 + Math.sin(now * 36) * 28
      this.lockOsc?.frequency.setTargetAtTime(targetFreq, now, 0.025)
      this.lockGain?.gain.setTargetAtTime(locked ? 0.075 : 0.036, now, 0.03)
    } else {
      this.lockGain?.gain.setTargetAtTime(0, now, 0.03)
    }

    // 3. Frantic cockpit BEEP-BEEP-BEEP missile warning (faster as missile closes!)
    if (params.incomingMissileDist !== null) {
      this.alertBeepTimer -= params.dt
      if (this.alertBeepTimer <= 0) {
        const urgency = Math.max(0.11, Math.min(0.42, params.incomingMissileDist / 1600))
        this.alertBeepTimer = urgency
        this.playTone(1680, 0.065, 'square', 0.11)
      }
    } else if ((params.enemyLock ?? 0) > 0.15) {
      // Being locked: a slower two-note warning, quickening as the lock completes.
      this.alertBeepTimer -= params.dt
      if (this.alertBeepTimer <= 0) {
        this.alertBeepTimer = 0.7 - (params.enemyLock ?? 0) * 0.35
        this.playTone(880, 0.08, 'triangle', 0.07)
      }
    } else {
      this.alertBeepTimer = 0
    }

    // 3b. Pull-up call: a rising two-tone whoop.
    if (params.pullUp) {
      this.pullUpTimer -= params.dt
      if (this.pullUpTimer <= 0) {
        this.pullUpTimer = 0.75
        this.playTone(520, 0.12, 'sawtooth', 0.06, 1800)
        this.playTone(780, 0.14, 'sawtooth', 0.05, 1800, 0.14)
      }
    } else {
      this.pullUpTimer = 0
    }

    // 4. Driving 80s-Heroic Synth Rock Dogfight Theme (clean toggleable arpeggio + bass pulse!)
    if (this.musicEnabled) {
      this.musicTimer -= params.dt
      if (this.musicTimer <= 0) {
        this.musicTimer = 0.215 // ~139 BPM heroic anthem pulse
        this.playSynthMusicStep(this.musicStep++)
      }
    }
  }

  private playSynthMusicStep(step: number): void {
    if (!this.ctx || !this.masterGain) return
    // Classic 80s heroic progression in D minor / F major (D - Bb - C - A)
    const bassRoots = [73.42, 73.42, 58.27, 58.27, 65.41, 65.41, 55.0, 65.41]
    const bar = Math.floor(step / 8) % bassRoots.length
    const beat = step % 8
    const bassFreq = bassRoots[bar]! * (beat % 2 === 0 ? 1 : 2)
    this.playTone(bassFreq, 0.16, 'sawtooth', 0.048, 380)

    // Heroic synth-brass lead hook on accented beats
    const leadPattern = [293.66, 0, 349.23, 392.0, 440.0, 0, 392.0, 349.23]
    const leadNote = leadPattern[beat]
    if (leadNote && (bar % 2 === 0 || beat < 4)) {
      this.playTone(leadNote, 0.18, 'triangle', 0.038, 1800)
    }
  }

  drainEvents(events: SimSoundEvent[]): void {
    if (!events.length) return
    const copy = events.splice(0, events.length)
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    for (const ev of copy) {
      if (ev.kind === 'cannon') {
        this.playVulcanBurst(ev.own ? 0.13 : 0.04)
      } else if (ev.kind === 'missile_launch') {
        this.playMissileWhoosh(ev.own ? 0.22 : 0.07)
      } else if (ev.kind === 'flare') {
        this.playFlarePop(ev.own ? 0.18 : 0.05)
      } else if (ev.kind === 'sonic_boom') {
        this.playSonicBoom()
      } else if (ev.kind === 'explosion') {
        const atten = Math.max(0.05, Math.min(1, 1 - ev.dist / 1600))
        this.playExplosion(atten * (ev.big ? 0.34 : 0.18))
      } else if (ev.kind === 'hit_confirm') {
        this.playTone(ev.kill ? 1046 : 740, ev.kill ? 0.16 : 0.06, 'triangle', 0.14)
        if (ev.kill) setTimeout(() => this.playTone(1318, 0.18, 'triangle', 0.12), 75)
      } else if (ev.kind === 'ring_pass') {
        this.playTone(587, 0.09, 'sine', 0.12)
        setTimeout(() => this.playTone(880, 0.14, 'sine', 0.12), 65)
      } else if (ev.kind === 'evade_bonus' || ev.kind === 'unlock_chime') {
        this.playTone(523, 0.09, 'triangle', 0.14)
        setTimeout(() => this.playTone(659, 0.09, 'triangle', 0.14), 70)
        setTimeout(() => this.playTone(1046, 0.2, 'triangle', 0.15), 140)
      }
    }
  }

  playUiClick(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    this.playTone(640, 0.04, 'sine', 0.07)
  }

  private playTone(freq: number, dur: number, type: OscillatorType, vol: number, cutoff = 3200, delay = 0): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = cutoff
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + dur)
    osc.connect(filter)
    filter.connect(g)
    g.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + dur + 0.01)
  }

  private playVulcanBurst(vol: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(145, now)
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08)
    osc.connect(g)
    g.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.085)
  }

  private playMissileWhoosh(vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filt = this.ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.setValueAtTime(1400, now)
    filt.frequency.exponentialRampToValueAtTime(320, now + 0.55)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58)
    src.connect(filt)
    filt.connect(g)
    g.connect(this.masterGain)
    src.start(now)
    src.stop(now + 0.6)
  }

  private playFlarePop(vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filt = this.ctx.createBiquadFilter()
    filt.type = 'highpass'
    filt.frequency.value = 1800
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
    src.connect(filt)
    filt.connect(g)
    g.connect(this.masterGain)
    src.start(now)
    src.stop(now + 0.3)
  }

  private playSonicBoom(): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(120, now)
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.38, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
    osc.connect(g)
    g.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.46)
    this.playExplosion(0.16)
  }

  private playExplosion(vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filt = this.ctx.createBiquadFilter()
    filt.type = 'lowpass'
    filt.frequency.setValueAtTime(620, now)
    filt.frequency.exponentialRampToValueAtTime(70, now + 0.72)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.75)
    src.connect(filt)
    filt.connect(g)
    g.connect(this.masterGain)
    src.start(now)
    src.stop(now + 0.78)
  }
}
