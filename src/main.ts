import './game.css'

// TIT-TAR THE TORTA HUNTER — a top-down taco shooter.
// Hunt two hidden Tortas in the barrio, shoot Flamin' Hot Cheetos and
// Micheladas with tacos to collect them, then hit each Torta with a taco.

const TAU = Math.PI * 2
const WORLD_W = 2600
const WORLD_H = 2000
const ROAD = 150
const ROAD_RECTS = [
  { x: 0, y: WORLD_H / 2 - ROAD / 2, w: WORLD_W, h: ROAD },
  { x: WORLD_W / 2 - ROAD / 2, y: 0, w: ROAD, h: WORLD_H },
]
const PLAZA_R = 172
const PLAYER_SPEED = 255
const TACO_SPEED = 880
const TACO_LIFE = 1.05
const FIRE_COOLDOWN = 0.2
const ITEMS_PER_KIND = 12
const DISCOVER_RANGE = 560
const HUNT_LIMIT = 14 // seconds without a snack before TIT-TAR strokes out
const BARN_HUNT_LIMIT = 30 // safe-space timer at THE CL@W OF DE@TH B@RN
const STROKE_TIME = 5 // how long the attack lasts
const KING_STROKE_TIME = 10 // King Torta's massive heart attack lasts twice as long
const KING_RANGE = 132 // TIT-TAR gets this close to the King Torta and she gives him a heart attack
const KING_LINE = "Leave Me Alone I'm Starving"
const ECG_LEN = 150 // samples in the heart monitor trace
const BACON_COUNT = 10 // moving bacon slices that cause a stroke on touch
const BACON_SPEED_MIN = 65
const BACON_SPEED_MAX = 125
const LOW_WARN_TIME = 5 // last seconds before a stroke: heartbeat and flashing warning
const SPICY_TIME = 8 // Cheetos power-up: a spicy taco splits into three shots
const BOOST_TIME = 5 // Michelada power-up: TIT-TAR runs faster
const BOOST_MUL = 1.35
const SHIELD_TIME = 6 // catching a Torta gives a short shield that blocks one bad event
const RADAR_TIME = 4 // snack radar ping: shows where the hidden Tortas are
const COMBO_WINDOW = 7 // seconds between catches to keep a combo going
const COMBO_MAX = 5 // highest combo multiplier
const KING_BONUS = 300 // extra points for catching the King Torta
const POUNDER_BONUS = 200 // extra points for catching the Torta Pounder
const NO_STROKE_BONUS = 1000 // extra points for a run with zero strokes
const CHANCLA_SPEED = 330 // classic Tortas throw a chancla at TIT-TAR
const CHANCLA_LIFE = 1.6
const CHANCLA_SLOW_TIME = 2.2 // TIT-TAR is slowed after a chancla hit
const POUNDER_CHARGE_SPEED = 430 // the Torta Pounder charges straight at TIT-TAR
const POUNDER_CHARGE_TIME = 0.7
const POUNDER_RANGE = 380
const POUNDER_STROKE_TIME = 3 // TIT-TAR is pounded for a short time
const METAL_DUCK = 0.34 // hunt band volume while a voice is talking
const INTRO_TIME = 2.7 // seconds of the announcer intro when a hunt starts
const INTRO_LINE = 'The Great TIT-TAR Torta Hunter!'
const BARN_LINE = 'AHHHH, my safe space! I am the Great TIT-TAR Torta Hunter!'
let introUtterance: SpeechSynthesisUtterance | null = null // kept alive so the voice is not cut off

const IMG_SRC = {
  titTar: '/images/tit-tar.jpg',
  cheetos: '/images/cheetos.png',
  michelada: '/images/michelada.png',
  torta1: '/images/torta-1.webp',
  torta2: '/images/torta-2.png',
  king: '/images/king-torta.webp',
  pounder: '/images/torta-pounder.webp',
  bacon: '/images/bacon.png',
} as const
type ImgKey = keyof typeof IMG_SRC
const images = {} as Record<ImgKey, HTMLImageElement>

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

type Obstacle = Rect & { kind: 'tower' | 'car' | 'tree' | 'barn' | 'wall'; tone: number }
interface Barn extends Rect {
  cool: number // pause before this barn can trigger again
}

type ItemKind = 'cheetos' | 'michelada'
interface Item {
  kind: ItemKind
  x: number
  y: number
  taken: boolean
  phase: number
}

interface Torta {
  id: number
  name: string
  img: ImgKey
  color: string // her own frame, bow, name and edge-marker color
  king: boolean
  pounder: boolean
  voiceKey: string // prefix of her recorded voice clips, e.g. torta1, king, pounder
  x: number
  y: number
  tx: number
  ty: number
  caught: boolean
  discovered: boolean
  wanderT: number
  bubble: string
  bubbleT: number
  tauntT: number
  lastLine: number
  bob: number
  voicePitch: number
  voiceRate: number
  excitedT: number // time left of the excited mating-call state
  specialT: number // classic Torta: time until she throws her next chancla
  chargeT: number // Torta Pounder: time until her next charge
  chargeTime: number // Torta Pounder: time left in the current charge
  chargeVx: number
  chargeVy: number
}

interface Bacon {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  base: number // resting tilt; the slice rocks gently around it
  phase: number
}

interface Taco {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  life: number
}

interface Chancla {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  life: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
  heart?: boolean
}

interface FloatText {
  x: number
  y: number
  text: string
  color: string
  life: number
  max: number
}

type Phase = 'title' | 'playing' | 'won'
type Difficulty = 'relaxed' | 'normal' | 'hard' | 'nightmare'
type Stage = 'festival' | 'backstage'
type EpisodeCause = 'hunt' | 'bacon' | 'king' | 'pounder'
type MedalKey = 'gold' | 'silver' | 'bronze'
interface Medal {
  key: MedalKey
  name: string
  emoji: string
  max: number
}
interface ScoreRow {
  name: string
  score: number
  time: number
  mode: string
  date: string
}
interface DailyRecord {
  time: number
  score: number
  medal: MedalKey | ''
  diff: Difficulty
}
interface Settings {
  music: number
  voice: number
  sfx: number
  reduceMotion: boolean
}

// The difficulty levels. Each one sets the hunt timer, stroke lengths,
// King Torta reach, bacon count, Torta speed and safe-space timer for a run.
// NIGHTMARE opens after the first win on Hard.
const DIFFICULTY: Record<
  Difficulty,
  { label: string; huntLimit: number; strokeTime: number; kingStroke: number; kingRange: number; baconCount: number; tortaSpeed: number; barnLimit: number }
> = {
  relaxed: { label: 'RELAXED', huntLimit: 20, strokeTime: 4, kingStroke: 7, kingRange: 112, baconCount: 6, tortaSpeed: 0.85, barnLimit: 40 },
  normal: { label: 'NORMAL', huntLimit: 14, strokeTime: 5, kingStroke: 10, kingRange: 132, baconCount: 10, tortaSpeed: 1, barnLimit: 30 },
  hard: { label: 'HARD', huntLimit: 10, strokeTime: 5, kingStroke: 12, kingRange: 150, baconCount: 14, tortaSpeed: 1.15, barnLimit: 24 },
  nightmare: { label: 'NIGHTMARE', huntLimit: 8, strokeTime: 6, kingStroke: 14, kingRange: 160, baconCount: 18, tortaSpeed: 1.25, barnLimit: 20 },
}

// TIT-TAR outfits: they change the color and glow of his photo frame.
// The first one is free; the others unlock by best score or by winning on Hard.
const OUTFITS: { id: string; name: string; frame: string; edge: string; glow: string; need: number; hard?: boolean }[] = [
  { id: 'classic', name: 'CLASSIC', frame: '#ffe9a8', edge: '#2a1c12', glow: '#ffd34d', need: 0 },
  { id: 'neon', name: 'NEON', frame: '#5fe0e0', edge: '#0b3a44', glow: '#5fe0e0', need: 2500 },
  { id: 'fiesta', name: 'FIESTA', frame: '#ff8cc6', edge: '#4a1030', glow: '#ff8cc6', need: 5000 },
  { id: 'metal', name: 'HEAVY METAL', frame: '#ff4d4d', edge: '#160608', glow: '#ff2d3d', need: 0, hard: true },
]
const UNLOCK_LABELS: Record<string, string> = {
  neon: 'NEON OUTFIT',
  fiesta: 'FIESTA OUTFIT',
  metal: 'HEAVY METAL OUTFIT',
  nightmare: 'NIGHTMARE MODE',
}

// Daily Hunt medals: finish today's map under the time to earn one.
const DAILY_MEDALS: Medal[] = [
  { key: 'gold', name: 'GOLD', emoji: '🥇', max: 80 },
  { key: 'silver', name: 'SILVER', emoji: '🥈', max: 115 },
  { key: 'bronze', name: 'BRONZE', emoji: '🥉', max: 160 },
]
function medalFor(time: number): Medal | null {
  return DAILY_MEDALS.find((m) => time <= m.max) ?? null
}
const MEDAL_EMOJI: Record<string, string> = { gold: '🥇', silver: '🥈', bronze: '🥉' }

// Each classic Torta has her own name and color, so the five look different
// even when they share a photo. The King Torta is gold and the Torta Pounder is blue.
const TORTA_DEFS: { name: string; img: ImgKey; color: string; king?: boolean; pounder?: boolean; voice?: string }[] = [
  { name: 'ROSITA', img: 'torta1', color: '#ff8cc6' },
  { name: 'VERÓNICA', img: 'torta2', color: '#7fe08a' },
  { name: 'DORITA', img: 'torta1', color: '#ffb648' },
  { name: 'VIOLETA', img: 'torta2', color: '#b48cff' },
  { name: 'CELESTE', img: 'torta1', color: '#5fe0e0' },
  { name: 'KING TORTA', img: 'king', color: '#ffd34d', king: true, voice: 'king' },
  { name: 'TORTA POUNDER', img: 'pounder', color: '#5fb0ff', pounder: true, voice: 'pounder' },
]

// Each classic Torta gets her own voice: a pitch and a speed.
const TORTA_VOICES: { pitch: number; rate: number }[] = [
  { pitch: 1.28, rate: 1.04 }, // Rosita: bright and lively
  { pitch: 1.08, rate: 0.96 }, // Verónica: warm and smooth
  { pitch: 1.42, rate: 1.08 }, // Dorita: high and bubbly
  { pitch: 0.95, rate: 0.92 }, // Violeta: low and slow
  { pitch: 1.18, rate: 1.0 }, // Celeste: sweet and steady
]

// The King Torta: a deep Latina voice. She only says one line.
const KING_VOICE = { pitch: 0.5, rate: 0.85 }

// The Torta Pounder: a full, flirty Latina voice. She has her own sayings.
const POUNDER_VOICE = { pitch: 0.8, rate: 0.95 }

// What the Tortas tease TIT-TAR with when he gets close.
const TAUNTS = [
  'You Know You Want To Lick My Flaming Hot Cheetos Fingers',
  'Come Get A Taste Of This Torta, TIT-TAR',
  'My Michelada Is Hotter Than Your Tacos',
  'No Cheetos, No Torta, Mi Amor',
  'Catch Me If You Can, Gordito',
  'I Like My Men Like My Cheetos: Flaming Hot',
  'Ay Papi, You Could Never Handle This Torta',
  'Bring Me Snacks And I Will Think About It',
  'These Red Fingers Are Extra Spicy',
  'You Need More Than Tacos For This Torta',
]

// What the TORTA POUNDER teases TIT-TAR with instead of the shared TAUNTS.
const POUNDER_LINES = [
  'If You Stopped To See This, You Are A Torta Pounder',
  'Come Here TIT-TAR, I Will Pound You Good',
  'You Want This Torta? Come And Pound It',
  'Hey Torta Pounder, My Eyes Are Up Here',
  'I Pound Harder Than A Michelada Hangover',
  'No Snacks, No Pound Cake, Mi Amor',
  'These Jeans Are Tight, But My Tacos Are Tighter',
  'Keep Staring, Torta Pounder, I Know You Want It',
]

// What the Tortas squeal when TIT-TAR shoots a bacon slice.
const MATING_CALLS = [
  '¡Oink! ¡Oink! ¡Burp! ¡Ay, papi, qué rico tocino!',
  '¡Oink oink! ¡Buuurp! ¡Ven a mí, tocinito!',
  '¡Burp! ¡Oink! ¡Ese tocino me pone loca!',
  '¡Oink! ¡Qué rico! ¡Burp! ¡Dame más bacon!',
]

// The TORTA POUNDER's own mating calls.
const POUNDER_MATING_CALLS = [
  '¡Oink! ¡Oink! ¡Torta Pounder! ¡Ven a mí, tocinito!',
  '¡Oink oink! ¡Burp! ¡Ay, papi, qué rico tocino!',
  '¡Burp! ¡Oye, Torta Pounder! ¡Ese tocino me pone loca!',
  '¡Oink! ¡Qué rico! ¡Burp! ¡Dame más bacon!',
]

const TOWER_ACCENTS = ['#ff2d3d', '#ff9d2e', '#ffd34d', '#b44dff']
const CAR_TONES = ['#c8402f', '#2f8f8a', '#e3b23c', '#3e5fa8', '#d6d6d6', '#7b4a9e']
const ITEM_COLORS: Record<ItemKind, string[]> = {
  cheetos: ['#ff9d2e', '#e33b2e', '#ffd84d', '#ff6a1e'],
  michelada: ['#3a7bd5', '#ff6b2c', '#ffd84d', '#e8f1ff'],
}

// ---------- state ----------

let phase: Phase = 'title'
let obstacles: Obstacle[] = []
let items: Item[] = []
let tortas: Torta[] = []
let bacons: Bacon[] = []
let baconSafeT = 0 // short grace period after touching bacon
// THE CL@W OF DE@TH B@RN: one death metal barn in each quadrant, TIT-TAR's safe space
let barns: Barn[] = []
let kingAttack = false // true while TIT-TAR has the King Torta's massive heart attack
let kingSafeT = 0 // short grace after her heart attack so TIT-TAR can get away
let barnJoyT = 0 // how long TIT-TAR still spins around happily
let barnSpin = 0
let barnSoloHold = 0 // safety cap on the safe-space sound solo (seconds)
let tacos: Taco[] = []
let chanclas: Chancla[] = [] // chanclas thrown by the classic Tortas
let particles: Particle[] = []
let texts: FloatText[] = []
const inv: Record<ItemKind, number> = { cheetos: 0, michelada: 0 }
let totalCheetos = 0
let totalMichelada = 0
let score = 0
let lastBonus = 0
let elapsed = 0
let caughtCount = 0
let winIn = 0
let huntT = HUNT_LIMIT
let huntLimit = HUNT_LIMIT // set by the chosen difficulty at the start of a run
let barnLimit = BARN_HUNT_LIMIT
let strokeTime = STROKE_TIME
let kingStrokeTime = KING_STROKE_TIME
let kingRange = KING_RANGE
let baconCount = BACON_COUNT
let tortaSpeedMul = 1
let strokes = 0 // how many times TIT-TAR stroked out this run
let episodeCause: EpisodeCause = 'hunt'
let chanclaSlowT = 0 // TIT-TAR is slowed after a chancla hit
let lowWarnT = 0
let lowWarned = false
let difficulty: Difficulty = 'normal'
let dailyHunt = false // play today's shared map
let runDaily = false // true if the current run is a Daily Hunt
let introT = 0
let bubblesMuted = false // speech bubbles pause while TIT-TAR strokes out
let episodeT = 0
let alarmT = 0
let bubbleUtterance: SpeechSynthesisUtterance | null = null // kept alive so voices are not cut off
let bubbleSpeak: (text: string, pitch: number, rate: number) => void = () => {}
let ecgTime = 0
let ecgSamples: number[] = new Array(ECG_LEN).fill(0)
const player = { x: WORLD_W / 2, y: WORLD_H / 2 + 30, r: 22, aim: 0, cool: 0, walk: 0, moving: false }
const cam = { x: player.x, y: player.y }
const view = { w: 1, h: 1, dpr: 1, zoom: 1 }
const keys = new Set<string>()
const mouse = { x: 0, y: 0, down: false }
const touch = { id: -1, sx: 0, sy: 0, dx: 0, dy: 0 }
let animTime = 0
let muted = false
let speechQueue = 0 // lines waiting to be spoken; nobody gets cut off
let best = 0
let bestTime = 0
let lastTimeRecord = false
let hardWin = false // true after a win on Hard: unlocks NIGHTMARE mode and the HEAVY METAL outfit
let paused = false
let rushMode = false // Torta Rush: every Torta starts awake and the snack timer is short
let stage: Stage = 'festival'
let outfitId = 'classic'
let combo = 0
let comboT = 0
let bestCombo = 0
let spicyT = 0
let boostT = 0
let shieldT = 0
let radarT = 0
let kingBonus = false
let pounderBonus = false
let noStrokeBonus = false
let lastBonusTotal = 0
let justUnlocked: string[] = []
let lastMedal: Medal | null = null
let lastMedalNew = false
let scores: ScoreRow[] = []
let pendingScore: Omit<ScoreRow, 'name'> | null = null
let lastName = 'TIT'
let lastSavedName = ''
let dailyMedals: Record<string, DailyRecord> = {}
let fireHeld = false
const settings: Settings = { music: 1, voice: 1, sfx: 1, reduceMotion: false }
try {
  best = Number(localStorage.getItem('tittar-best') ?? 0) || 0
  bestTime = Number(localStorage.getItem('tittar-best-time') ?? 0) || 0
  hardWin = localStorage.getItem('tittar-hardwin') === '1'
  const savedDiff = localStorage.getItem('tittar-diff')
  if (savedDiff === 'relaxed' || savedDiff === 'normal' || savedDiff === 'hard') difficulty = savedDiff
  else if (savedDiff === 'nightmare' && hardWin) difficulty = 'nightmare'
  const savedStage = localStorage.getItem('tittar-stage')
  if (savedStage === 'festival' || savedStage === 'backstage') stage = savedStage
  rushMode = localStorage.getItem('tittar-rush') === '1'
  const savedOutfit = localStorage.getItem('tittar-outfit')
  if (savedOutfit && OUTFITS.some((o) => o.id === savedOutfit)) outfitId = savedOutfit
  lastName = (localStorage.getItem('tittar-name') || 'TIT').slice(0, 3).toUpperCase()
  const rawScores: unknown = JSON.parse(localStorage.getItem('tittar-scores') || '[]')
  if (Array.isArray(rawScores)) scores = rawScores.filter((r) => r && typeof (r as ScoreRow).score === 'number').slice(0, 10)
  const rawDaily: unknown = JSON.parse(localStorage.getItem('tittar-daily') || '{}')
  if (rawDaily && typeof rawDaily === 'object' && !Array.isArray(rawDaily)) dailyMedals = rawDaily as Record<string, DailyRecord>
  const rawOpts = JSON.parse(localStorage.getItem('tittar-opts') || '{}') as Partial<Settings>
  if (typeof rawOpts.music === 'number') settings.music = Math.min(1, Math.max(0, rawOpts.music))
  if (typeof rawOpts.voice === 'number') settings.voice = Math.min(1, Math.max(0, rawOpts.voice))
  if (typeof rawOpts.sfx === 'number') settings.sfx = Math.min(1, Math.max(0, rawOpts.sfx))
  if (typeof rawOpts.reduceMotion === 'boolean') settings.reduceMotion = rawOpts.reduceMotion
} catch {
  best = 0
}
if (!outfitUnlocked(outfitId)) outfitId = 'classic'

// Is this outfit unlocked by the current best score or a Hard win?
function outfitUnlocked(id: string, scoreBest = best, wonHard = hardWin): boolean {
  const o = OUTFITS.find((x) => x.id === id)
  if (!o) return false
  return o.hard ? wonHard : scoreBest >= o.need
}

// All unlock keys for a given best score and Hard-win flag.
function unlockedKeys(scoreBest = best, wonHard = hardWin): string[] {
  const keys = OUTFITS.filter((o) => (o.hard ? wonHard : scoreBest >= o.need)).map((o) => o.id)
  if (wonHard) keys.push('nightmare')
  return keys
}

function activeOutfit() {
  return OUTFITS.find((o) => o.id === outfitId) ?? OUTFITS[0]
}

// ---------- helpers ----------

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function rectsOverlap(a: Rect, b: Rect, pad = 0) {
  return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y
}

function hitsObstacle(x: number, y: number, r: number) {
  for (const o of obstacles) {
    const cx = clamp(x, o.x, o.x + o.w)
    const cy = clamp(y, o.y, o.y + o.h)
    const dx = x - cx
    const dy = y - cy
    if (dx * dx + dy * dy < r * r) return true
  }
  return false
}

function resolveObstacles(body: { x: number; y: number }, r: number) {
  for (const o of obstacles) {
    const cx = clamp(body.x, o.x, o.x + o.w)
    const cy = clamp(body.y, o.y, o.y + o.h)
    const dx = body.x - cx
    const dy = body.y - cy
    const d2 = dx * dx + dy * dy
    if (d2 >= r * r) continue
    if (d2 > 0.0001) {
      const d = Math.sqrt(d2)
      body.x += (dx / d) * (r - d)
      body.y += (dy / d) * (r - d)
    } else {
      // Center is inside the rect: push out through the nearest side.
      const left = body.x - o.x
      const right = o.x + o.w - body.x
      const top = body.y - o.y
      const bottom = o.y + o.h - body.y
      const m = Math.min(left, right, top, bottom)
      if (m === left) body.x = o.x - r
      else if (m === right) body.x = o.x + o.w + r
      else if (m === top) body.y = o.y - r
      else body.y = o.y + o.h + r
    }
  }
  body.x = clamp(body.x, 40, WORLD_W - 40)
  body.y = clamp(body.y, 40, WORLD_H - 40)
}

function formatTime(t: number) {
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

// One heartbeat shape: small P wave, sharp QRS spike, rounded T wave.
function ecgValue(phase: number) {
  const g = (c: number, w: number, a: number) => {
    const d = (phase - c) / w
    return a * Math.exp(-d * d)
  }
  return g(0.16, 0.04, 0.16) - g(0.27, 0.018, 0.2) + g(0.31, 0.016, 1) - g(0.36, 0.02, 0.3) + g(0.6, 0.07, 0.24)
}

// ---------- sound ----------

let ac: AudioContext | null = null

// Sound buses. The hunt band and the rest of the world have their own gain
// nodes, so when TIT-TAR touches a barn his safe space can silence every other
// sound at once and leave only his sounds on the speakers.
let metalBus: GainNode | null = null
let worldBus: GainNode | null = null
let musicGain: GainNode | null = null // music volume (hunt band and title tune)
let sfxGain: GainNode | null = null // sound effects volume
let voiceTitGain: GainNode | null = null // TIT-TAR's own voice clips
let voiceWorldGain: GainNode | null = null // Tortas' voice clips (muted at the barn)
let outBus: AudioNode | null = null // bus for the sounds made right now; null = sound effect bus
let barnSolo = false // true while only TIT-TAR's sounds are heard at the barn

function audioOut(): AudioNode {
  return outBus ?? sfxGain ?? ac!.destination
}

function withBus<T>(bus: AudioNode | null, fn: () => T): T {
  const prev = outBus
  outBus = bus
  try {
    return fn()
  } finally {
    outBus = prev
  }
}

function ensureBuses() {
  if (!ac || metalBus) return
  sfxGain = ac.createGain()
  sfxGain.gain.value = settings.sfx
  sfxGain.connect(ac.destination)
  musicGain = ac.createGain()
  musicGain.gain.value = settings.music
  musicGain.connect(ac.destination)
  metalBus = ac.createGain()
  metalBus.connect(musicGain)
  worldBus = ac.createGain()
  worldBus.connect(sfxGain)
  voiceTitGain = ac.createGain()
  voiceTitGain.gain.value = settings.voice
  voiceTitGain.connect(ac.destination)
  voiceWorldGain = ac.createGain()
  voiceWorldGain.gain.value = barnSolo ? 0 : settings.voice
  voiceWorldGain.connect(ac.destination)
  musicTarget = -1
}

// Push the volume and motion options to the audio nodes and the page.
function applyVolumes() {
  if (musicGain) musicGain.gain.value = settings.music
  if (sfxGain) sfxGain.gain.value = settings.sfx
  if (voiceTitGain) voiceTitGain.gain.value = settings.voice
  if (voiceWorldGain) voiceWorldGain.gain.value = barnSolo ? 0 : settings.voice
  app.classList.toggle('reduce-motion', settings.reduceMotion)
}

let musicTarget = -1 // last hunt band volume target that was scheduled

// Set the hunt band volume: 1 = normal, METAL_DUCK while a voice talks, 0 at the barn.
function setMusicTarget(target: number) {
  if (!ac || !metalBus) return
  if (musicTarget === target) return
  musicTarget = target
  const t = ac.currentTime
  metalBus.gain.cancelScheduledValues(t)
  metalBus.gain.setTargetAtTime(target, t, 0.045)
}

function voiceTalking(): boolean {
  return voiceBusy || speechQueue > 0
}

// TIT-TAR touched a barn: block the band and every other sound (barnSolo = true),
// or let them come back when the safe space ends.
function setBarnSolo(on: boolean) {
  barnSolo = on
  if (!ac || !metalBus || !worldBus) return
  const t = ac.currentTime
  worldBus.gain.cancelScheduledValues(t)
  worldBus.gain.setTargetAtTime(on ? 0 : 1, t, 0.025)
  if (voiceWorldGain) {
    voiceWorldGain.gain.cancelScheduledValues(t)
    voiceWorldGain.gain.setTargetAtTime(on ? 0 : settings.voice, t, 0.025)
  }
  setMusicTarget(on ? 0 : voiceTalking() ? METAL_DUCK : 1)
}

function ensureAudio() {
  if (!ac) {
    try {
      ac = new AudioContext()
    } catch {
      ac = null
    }
  }
  if (ac && ac.state === 'suspended' && !paused) void ac.resume()
  ensureBuses()
  decodeSamples()
  decodeVoiceClips()
}

// Real recordings for the Tortas' pig oinks and burps (CC0, see README).
const samples: { oink: AudioBuffer | null; burp: AudioBuffer | null } = { oink: null, burp: null }
const rawSamples: { oink: ArrayBuffer | null; burp: ArrayBuffer | null } = { oink: null, burp: null }

async function preloadSamples() {
  const grab = async (url: string) => {
    try {
      const res = await fetch(url)
      if (!res.ok) return null
      return await res.arrayBuffer()
    } catch {
      return null
    }
  }
  ;[rawSamples.oink, rawSamples.burp] = await Promise.all([grab('/audio/pig-oink.mp3'), grab('/audio/burp.mp3')])
  decodeSamples()
}

function decodeSamples() {
  if (!ac) return
  const dec = (data: ArrayBuffer | null, key: 'oink' | 'burp') => {
    if (!data || samples[key]) return
    try {
      const copy = data.slice(0)
      ac!.decodeAudioData(copy, (buf) => {
        samples[key] = buf
      }, () => {
        // keep the synth fallback
      })
    } catch {
      // keep the synth fallback
    }
  }
  dec(rawSamples.oink, 'oink')
  dec(rawSamples.burp, 'burp')
}

// Recorded character voices: speech saved as audio files, recorded from Google
// Chrome on Windows 11 (Google UK English Male for TIT-TAR and the announcer,
// Google US English for the Tortas). Every browser plays the same sound now.
const VOICE_CLIP_IDS: string[] = (() => {
  const ids = ['intro', 'tit-cheetos', 'tit-michelada', 'tit-safe', 'tit-low', 'tit-catch', 'tit-stroke', 'tit-win', 'king-starving']
  for (let n = 1; n <= TORTA_VOICES.length; n++) {
    for (let j = 0; j < TAUNTS.length; j++) ids.push(`torta${n}-taunt-${j}`)
    for (let j = 0; j < MATING_CALLS.length; j++) ids.push(`torta${n}-mating-${j}`)
    ids.push(`torta${n}-aypapi`, `torta${n}-want-both`, `torta${n}-want-cheetos`, `torta${n}-want-michelada`)
  }
  for (let j = 0; j < POUNDER_LINES.length; j++) ids.push(`pounder-taunt-${j}`)
  for (let j = 0; j < POUNDER_MATING_CALLS.length; j++) ids.push(`pounder-mating-${j}`)
  ids.push('pounder-aypapi', 'pounder-want-both', 'pounder-want-cheetos', 'pounder-want-michelada')
  return ids
})()
const voiceClips: Record<string, AudioBuffer> = {}
const rawVoiceClips: Record<string, ArrayBuffer> = {}

async function preloadVoiceClips() {
  await Promise.all(
    VOICE_CLIP_IDS.map(async (id) => {
      try {
        const res = await fetch(`/audio/voice/${id}.mp3`)
        if (res.ok) rawVoiceClips[id] = await res.arrayBuffer()
      } catch {
        // the speech built into the browser is the fallback
      }
    }),
  )
  decodeVoiceClips()
}

function decodeVoiceClips() {
  if (!ac) return
  for (const id of VOICE_CLIP_IDS) {
    const raw = rawVoiceClips[id]
    if (!raw || voiceClips[id]) continue
    try {
      ac.decodeAudioData(
        raw.slice(0),
        (buf) => {
          voiceClips[id] = buf
        },
        () => {
          // keep the speech built into the browser as the fallback
        },
      )
    } catch {
      // keep the speech built into the browser as the fallback
    }
  }
}

function decodeVoiceClip(id: string): Promise<AudioBuffer | null> {
  if (voiceClips[id]) return Promise.resolve(voiceClips[id])
  const raw = rawVoiceClips[id]
  if (!raw || !ac) return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      ac!.decodeAudioData(
        raw.slice(0),
        (buf) => {
          voiceClips[id] = buf
          resolve(buf)
        },
        () => resolve(null),
      )
    } catch {
      resolve(null)
    }
  })
}

// Play a slice of a recorded sample.
function playSample(buf: AudioBuffer, offset: number, dur: number, gain: number, rate = 1, delay = 0) {
  if (!ac || muted) return
  const t0 = ac.currentTime + Math.max(0, delay)
  const wall = dur / rate
  const src = ac.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = rate
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.015)
  g.gain.setValueAtTime(Math.max(0.0002, gain), t0 + Math.max(0.02, wall - 0.07))
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + wall)
  src.connect(g)
  g.connect(audioOut())
  src.start(t0, offset, dur)
}

function tone(freq: number, freq2: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t0)
  o.frequency.exponentialRampToValueAtTime(Math.max(30, freq2), t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g)
  g.connect(audioOut())
  o.start(t0)
  o.stop(t0 + dur + 0.03)
}

// Low, wobbly growl for pig grunts and burps.
function growl(freq: number, freq2: number, dur: number, vol: number, delay = 0, wobble = 0) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const o = ac.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(freq, t0)
  o.frequency.exponentialRampToValueAtTime(Math.max(25, freq2), t0 + dur)
  const f = ac.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.setValueAtTime(900, t0)
  f.frequency.exponentialRampToValueAtTime(300, t0 + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(f)
  f.connect(g)
  g.connect(audioOut())
  o.start(t0)
  o.stop(t0 + dur + 0.05)
  if (wobble > 0) {
    const lfo = ac.createOscillator()
    const lg = ac.createGain()
    lfo.type = 'sine'
    lfo.frequency.setValueAtTime(wobble, t0)
    lg.gain.setValueAtTime(freq * 0.13, t0)
    lfo.connect(lg)
    lg.connect(o.frequency)
    lfo.start(t0)
    lfo.stop(t0 + dur + 0.05)
  }
}

// Short band-passed noise burst for the snort in a grunt.
function noiseBurst(dur: number, vol: number, delay = 0, freq = 800, q = 0.9) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const len = Math.max(1, Math.floor(ac.sampleRate * dur))
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ac.createBufferSource()
  src.buffer = buf
  const f = ac.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.setValueAtTime(freq, t0)
  f.Q.setValueAtTime(q, t0)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(f)
  f.connect(g)
  g.connect(audioOut())
  src.start(t0)
  src.stop(t0 + dur + 0.03)
}

// ---------- heavy metal festival band: blast beat, cymbals, guitar ----------

const METAL_BPM = 192
const METAL_STEP = 60 / METAL_BPM / 4 // one 16th note
const METAL_GAIN = 0.14 // hunt music volume: twice the old 0.07, so the band is louder
let metalOn = false
let metalStepIdx = 0
let metalAcc = 0

function metalKick(vol: number, delay = 0) {
  tone(160, 44, 0.09, 'sine', vol, delay)
  noiseBurst(0.02, vol * 0.45, delay, 2400, 0.7)
}

function metalSnare(vol: number, delay = 0) {
  noiseBurst(0.085, vol, delay, 1900, 0.55)
  tone(210, 130, 0.07, 'triangle', vol * 0.6, delay)
}

function metalHat(vol: number, dur: number, delay = 0) {
  noiseBurst(dur, vol, delay, 8200, 0.8)
}

function metalCrash(vol: number, delay = 0) {
  noiseBurst(0.9, vol, delay, 5200, 0.35)
  noiseBurst(0.45, vol * 0.6, delay, 9000, 0.5)
}

// Distorted metal guitar power chord.
function metalChord(freqs: number[], dur: number, vol: number, chug = false, delay = 0) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const mix = ac.createGain()
  mix.gain.value = 0.3
  for (const f of freqs) {
    const o = ac.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f, t0)
    o.frequency.setValueAtTime(f, t0 + dur)
    o.connect(mix)
    o.start(t0)
    o.stop(t0 + dur + 0.05)
  }
  const shaper = ac.createWaveShaper()
  const curve = new Float32Array(1024)
  for (let i = 0; i < 1024; i++) {
    const x = i / 511.5 - 1
    curve[i] = Math.tanh(x * 7)
  }
  shaper.curve = curve
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(chug ? 850 : 2500, t0)
  lp.Q.setValueAtTime(1.1, t0)
  const hp = ac.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.setValueAtTime(115, t0)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006)
  g.gain.exponentialRampToValueAtTime(vol * 0.55, t0 + dur * 0.75)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  mix.connect(shaper)
  shaper.connect(lp)
  lp.connect(hp)
  hp.connect(g)
  g.connect(audioOut())
}

type MetalNote = 'E' | 'F' | 'G' | 'A' | 'C' | 'D'
const GTR_CHORDS: Record<MetalNote, number[]> = {
  E: [82.41, 123.47, 164.81],
  F: [87.31, 130.81, 174.61],
  G: [98.0, 146.83, 196.0],
  A: [110.0, 164.81, 220.0],
  C: [65.41, 98.0, 130.81],
  D: [73.42, 110.0, 146.83],
}
// Two-bar riff loop on 16th-note steps: [step, chord, length in steps, accent]
const METAL_RIFF: [number, MetalNote, number, boolean][] = [
  [0, 'E', 1, false], [1, 'E', 1, false], [2, 'E', 1, false], [3, 'E', 1, false],
  [4, 'E', 2, true], [6, 'G', 2, true],
  [8, 'E', 1, false], [9, 'E', 1, false], [10, 'E', 1, false], [11, 'E', 1, false],
  [12, 'A', 2, true], [14, 'G', 2, true],
  [16, 'E', 1, false], [17, 'E', 1, false], [18, 'E', 1, false], [19, 'E', 1, false],
  [20, 'E', 2, true], [22, 'F', 2, true],
  [24, 'G', 2, true], [26, 'A', 2, true], [28, 'C', 2, true], [30, 'D', 2, true],
]
const METAL_RIFF_BY_STEP = new Map<number, [MetalNote, number, boolean]>()
for (const [step, chord, len, accent] of METAL_RIFF) METAL_RIFF_BY_STEP.set(step, [chord, len, accent])

function metalTick() {
  const s = metalStepIdx
  // Blast beat: alternate kick and snare on every 16th note.
  if (s % 2 === 0) metalKick(0.2 * METAL_GAIN)
  else metalSnare(0.16 * METAL_GAIN)
  // Ride cymbal on every 8th note, crash cymbal at the top of each bar.
  if (s % 2 === 0) metalHat((s % 4 === 0 ? 0.055 : 0.04) * METAL_GAIN, 0.05)
  if (s === 0 || s === 16) metalCrash(0.14 * METAL_GAIN)
  // Guitar riff.
  const n = METAL_RIFF_BY_STEP.get(s)
  if (n) {
    const dur = n[1] * METAL_STEP * (n[2] ? 0.92 : 0.62)
    metalChord(GTR_CHORDS[n[0]], Math.max(0.07, dur), (n[2] ? 0.16 : 0.1) * METAL_GAIN, !n[2])
  }
  metalStepIdx = (metalStepIdx + 1) % 32
}

function updateMetal(dt: number) {
  if (!metalOn || phase !== 'playing' || introT > 0) return
  if (!ac || muted || barnSolo) {
    metalAcc = 0
    return
  }
  metalAcc += dt
  let guard = 0
  withBus(metalBus, () => {
    while (metalAcc >= METAL_STEP && guard < 6) {
      metalAcc -= METAL_STEP
      metalTick()
      guard++
    }
  })
}

// ---------- title screen band: NES-style chiptune (Mega Man 2 sound) ----------

// While the title screen is up, a looping NES-style tune plays: two pulse-wave
// channels (lead and fast arpeggio), a triangle bass and noise drums. It plays
// at the same loudness as the hunt music (see CHIP_GAIN).
const CHIP_BPM = 168
const CHIP_STEP = 60 / CHIP_BPM / 4 // one 16th note
const CHIP_STEPS = 8 * 16 // eight bars of 16 steps
// Title music volume: kept at the old matched level (0.45 times the old 0.07 hunt gain),
// so only the hunt band got louder.
const CHIP_GAIN = 0.0315
let chipStepIdx = 0
let chipAcc = 0

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

// Pulse wave with a chosen duty cycle: 0.125 and 0.25 give the classic NES pulse sound.
const pulseWaves = new Map<number, PeriodicWave>()
function pulseWave(duty: number): PeriodicWave | null {
  if (!ac) return null
  const hit = pulseWaves.get(duty)
  if (hit) return hit
  const n = 48
  const real = new Float32Array(n + 1)
  const imag = new Float32Array(n + 1)
  for (let i = 1; i <= n; i++) {
    real[i] = Math.sin(TAU * i * duty) / (i * Math.PI)
    imag[i] = (1 - Math.cos(TAU * i * duty)) / (i * Math.PI)
  }
  try {
    const wave = ac.createPeriodicWave(real, imag)
    pulseWaves.set(duty, wave)
    return wave
  } catch {
    return null
  }
}

function chipPulse(freq: number, dur: number, vol: number, duty: number, delay = 0) {
  if (!ac || muted) return
  const t0 = ac.currentTime + delay
  const o = ac.createOscillator()
  const wave = pulseWave(duty)
  if (wave) o.setPeriodicWave(wave)
  else o.type = 'square'
  o.frequency.setValueAtTime(freq, t0)
  const peak = Math.max(0.0002, vol)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.004)
  g.gain.setValueAtTime(peak, t0 + Math.max(0.012, dur * 0.72))
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g)
  g.connect(audioOut())
  o.start(t0)
  o.stop(t0 + dur + 0.02)
}

// Chords: Em, C and D. Each has a triangle bass note and an arpeggio.
const CHIP_CHORDS = [
  { bass: 40, arp: [64, 67, 71, 76] }, // Em
  { bass: 36, arp: [60, 64, 67, 72] }, // C
  { bass: 38, arp: [62, 66, 69, 74] }, // D
]
// One chord per half bar (8 steps): Em Em C D, four times.
const CHIP_PROGRESSION = [0, 0, 1, 2, 0, 0, 1, 2, 0, 0, 1, 2, 0, 0, 1, 2]

// Lead melody on the 25% pulse channel: [step, midi note, length in 16th steps].
const CHIP_LEAD: [number, number, number][] = [
  // bar 1
  [0, 76, 2], [2, 76, 1], [3, 79, 1], [4, 83, 2], [6, 81, 1], [7, 79, 1],
  [8, 76, 2], [10, 74, 1], [11, 76, 1], [12, 79, 2], [14, 78, 1], [15, 76, 1],
  // bar 2
  [16, 72, 2], [18, 76, 1], [19, 79, 1], [20, 84, 2], [22, 83, 1], [23, 79, 1],
  [24, 74, 2], [26, 78, 1], [27, 81, 1], [28, 86, 2], [30, 81, 1], [31, 78, 1],
  // bar 3
  [32, 79, 1], [33, 76, 1], [34, 71, 1], [35, 76, 1], [36, 79, 1], [37, 83, 1], [38, 88, 2],
  [40, 86, 1], [41, 83, 1], [42, 79, 1], [43, 81, 1], [44, 83, 2], [46, 81, 1], [47, 79, 1],
  // bar 4
  [48, 76, 2], [50, 79, 1], [51, 76, 1], [52, 72, 2], [54, 76, 1], [55, 79, 1],
  [56, 78, 2], [58, 81, 1], [59, 78, 1], [60, 74, 2], [62, 76, 1], [63, 78, 1],
  // bar 5
  [64, 76, 2], [66, 76, 1], [67, 79, 1], [68, 83, 2], [70, 81, 1], [71, 79, 1],
  [72, 76, 2], [74, 74, 1], [75, 76, 1], [76, 79, 2], [78, 83, 1], [79, 86, 1],
  // bar 6
  [80, 84, 2], [82, 83, 1], [83, 79, 1], [84, 76, 2], [86, 79, 1], [87, 84, 1],
  [88, 86, 2], [90, 81, 1], [91, 78, 1], [92, 74, 1], [93, 76, 1], [94, 78, 1], [95, 81, 1],
  // bar 7
  [96, 83, 2], [98, 79, 1], [99, 76, 1], [100, 79, 1], [101, 83, 1], [102, 88, 2],
  [104, 86, 1], [105, 83, 1], [106, 79, 1], [107, 81, 1], [108, 83, 2], [110, 81, 1], [111, 79, 1],
  // bar 8
  [112, 76, 2], [114, 79, 1], [115, 76, 1], [116, 84, 2], [118, 83, 1], [119, 79, 1],
  [120, 78, 2], [122, 81, 1], [123, 78, 1], [124, 74, 2], [126, 78, 1], [127, 81, 1],
]
const CHIP_LEAD_BY_STEP = new Map<number, [number, number]>()
for (const [step, note, len] of CHIP_LEAD) CHIP_LEAD_BY_STEP.set(step, [note, len])

function chipTick() {
  const s = chipStepIdx
  const bar = Math.floor(s / 16)
  const inBar = s % 16
  const half = Math.floor(s / 8) % CHIP_PROGRESSION.length
  const chord = CHIP_CHORDS[CHIP_PROGRESSION[half]]
  // Drums: low kick on 1 and 3, noise snare on 2 and 4, noise hats on the 8ths, crash at the top.
  if (inBar === 0 || inBar === 8) tone(150, 45, 0.08, 'sine', 0.2 * CHIP_GAIN)
  if (inBar === 4 || inBar === 12) noiseBurst(0.075, 0.14 * CHIP_GAIN, 0, 1900, 0.6)
  if (inBar % 2 === 0) noiseBurst(0.03, (inBar % 4 === 0 ? 0.04 : 0.028) * CHIP_GAIN, 0, 8200, 0.8)
  if ((bar === 0 || bar === 4) && inBar === 0) noiseBurst(0.5, 0.1 * CHIP_GAIN, 0, 5200, 0.35)
  // Triangle bass: root, root, octave, fifth on every 8th note.
  const posInHalf = s % 8
  if (posInHalf % 2 === 0) {
    const offs = [0, 0, 12, 7][posInHalf / 2]
    tone(midiHz(chord.bass + offs), midiHz(chord.bass + offs), CHIP_STEP * 1.7, 'triangle', 0.24 * CHIP_GAIN)
  }
  // 12.5% pulse arpeggio on every 16th note.
  chipPulse(midiHz(chord.arp[inBar % 4]), CHIP_STEP * 0.9, 0.05 * CHIP_GAIN, 0.125)
  // 25% pulse lead melody.
  const n = CHIP_LEAD_BY_STEP.get(s)
  if (n) chipPulse(midiHz(n[0]), Math.max(0.06, n[1] * CHIP_STEP * 0.86), 0.15 * CHIP_GAIN, 0.25)
  chipStepIdx = (chipStepIdx + 1) % CHIP_STEPS
}

function updateChip(dt: number) {
  // Browsers only make sound after a click or key press, so the tune waits for a running audio context.
  if (phase !== 'title' || !ac || muted || ac.state !== 'running') {
    chipAcc = 0
    return
  }
  chipAcc += dt
  let guard = 0
  withBus(musicGain, () => {
    while (chipAcc >= CHIP_STEP && guard < 6) {
      chipAcc -= CHIP_STEP
      chipTick()
      guard++
    }
  })
}

const sfx = {
  shoot: () => tone(540, 170, 0.09, 'triangle', 0.11),
  collect: () => {
    tone(880, 880, 0.09, 'sine', 0.15)
    tone(1320, 1320, 0.14, 'sine', 0.15, 0.07)
  },
  // Power-up pickup: a bright rising chirp.
  power: () => {
    tone(660, 990, 0.1, 'triangle', 0.11)
    tone(990, 1320, 0.14, 'triangle', 0.1, 0.08)
  },
  // A shield blocked a hit.
  shieldBreak: () => {
    tone(260, 720, 0.12, 'square', 0.07)
    noiseBurst(0.1, 0.06, 0.02, 3000, 1.4)
  },
  splat: () => tone(150, 60, 0.1, 'sawtooth', 0.06),
  deny: () => {
    if (barnSolo) return // a Torta's reply: silent during TIT-TAR's safe space
    withBus(worldBus, () => {
      tone(220, 150, 0.14, 'square', 0.06)
      tone(180, 120, 0.16, 'square', 0.06, 0.12)
    })
  },
  catchTorta: () => {
    ;[523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.16, i * 0.09))
  },
  win: () => {
    ;[523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, f, 0.26, 'triangle', 0.16, i * 0.1))
  },
  alarm: () => tone(1040, 880, 0.08, 'square', 0.045),
  // Low-timer warning: a quick heartbeat in the last seconds before a stroke.
  lowTimer: () => {
    tone(150, 80, 0.11, 'sine', 0.12)
    tone(125, 65, 0.12, 'sine', 0.09, 0.16)
  },
  // A classic Torta throws a chancla (sandal); it slaps TIT-TAR if it hits.
  chanclaThrow: () => {
    if (barnSolo) return
    withBus(worldBus, () => {
      noiseBurst(0.12, 0.05, 0, 2400, 1.3)
      tone(680, 980, 0.1, 'triangle', 0.05)
    })
  },
  chanclaHit: () => {
    tone(190, 70, 0.12, 'square', 0.1)
    noiseBurst(0.08, 0.1, 0, 1300, 1)
  },
  // The Torta Pounder starts a charge, and TIT-TAR gets pounded.
  pound: () => {
    if (barnSolo) return
    withBus(worldBus, () => {
      tone(95, 42, 0.28, 'sine', 0.17)
      noiseBurst(0.12, 0.09, 0, 320, 0.8)
    })
  },
  intro: () => {
    ;[196, 247, 294, 392].forEach((f, i) => tone(f, f, 0.24, 'triangle', 0.1, i * 0.13))
    tone(523, 523, 0.55, 'triangle', 0.11, 0.55)
    tone(659, 659, 0.55, 'triangle', 0.09, 0.55)
  },
  stroke: () => {
    tone(190, 70, 0.5, 'sawtooth', 0.12)
    tone(120, 55, 0.45, 'square', 0.08, 0.2)
  },
  // A bacon slice is shot: pop, then the Tortas' excited pig grunts and burps.
  baconPop: () => {
    if (barnSolo) return
    withBus(worldBus, () => {
      tone(150, 55, 0.14, 'sawtooth', 0.09)
      tone(660, 1040, 0.1, 'triangle', 0.12, 0.02)
    })
  },
  // Safe space: a grim death-metal power chord, then a happy sparkle.
  safeSpace: () => {
    tone(110, 110, 0.55, 'sawtooth', 0.11)
    tone(165, 165, 0.55, 'sawtooth', 0.08, 0.02)
    tone(220, 220, 0.5, 'sawtooth', 0.07, 0.04)
    tone(880, 1320, 0.16, 'triangle', 0.13, 0.55)
    tone(1320, 1760, 0.22, 'triangle', 0.12, 0.68)
  },
  excited: () => {
    if (barnSolo) return // Torta oinks and burps: silent during TIT-TAR's safe space
    withBus(worldBus, () => {
      // Real recordings first: pig oinks from a farm recording and a real burp.
      if (samples.oink && samples.burp) {
        playSample(samples.oink, 0.04, 0.64, 1.35, 1.06, 0) // oink
        playSample(samples.oink, 2.34, 0.84, 1.25, 1.0, 0.66) // oink (deeper)
        playSample(samples.burp, 0.0, 0.98, 1.0, 0.88, 1.5) // buuurp
        playSample(samples.oink, 0.86, 0.3, 1.25, 1.18, 2.52) // quick oink
        playSample(samples.burp, 0.0, 0.5, 0.85, 0.8, 2.86) // short burp
        return
      }
      // Fallback synth: oink oink ... buuurp ... oink, burp
      growl(215, 120, 0.11, 0.16, 0, 38)
      noiseBurst(0.09, 0.07, 0, 900)
      growl(255, 130, 0.13, 0.16, 0.16, 44)
      noiseBurst(0.09, 0.07, 0.16, 950)
      growl(120, 60, 0.5, 0.2, 0.38, 24)
      noiseBurst(0.42, 0.09, 0.4, 320, 0.7)
      growl(235, 125, 0.11, 0.13, 1.02, 40)
      noiseBurst(0.08, 0.06, 1.02, 900)
      growl(112, 58, 0.38, 0.17, 1.2, 26)
      noiseBurst(0.32, 0.08, 1.22, 300, 0.7)
    })
  },
}

// ---------- world generation ----------

function resetWorld(seed?: number) {
  // Daily Hunt passes its date seed here, so every player gets the same map.
  const rng = mulberry32(seed ?? ((Math.random() * 1e9) | 0))
  obstacles = []
  items = []
  tacos = []
  chanclas = []
  particles = []
  texts = []
  tortas = []
  bacons = []
  baconSafeT = 0
  barns = []
  kingAttack = false
  kingSafeT = 0
  barnJoyT = 0
  barnSpin = 0
  barnSoloHold = 0
  setBarnSolo(false)
  chanclaSlowT = 0
  lowWarnT = 0
  lowWarned = false
  strokes = 0
  episodeCause = 'hunt'
  lastTimeRecord = false
  paused = false
  spicyT = 0
  boostT = 0
  shieldT = 0
  radarT = 0
  combo = 0
  comboT = 0
  bestCombo = 0
  kingBonus = false
  pounderBonus = false
  noStrokeBonus = false
  lastBonusTotal = 0
  justUnlocked = []
  lastMedal = null
  lastMedalNew = false
  pendingScore = null
  lastSavedName = ''
  fireHeld = false
  inv.cheetos = 0
  inv.michelada = 0
  score = 0
  lastBonus = 0
  elapsed = 0
  caughtCount = 0
  winIn = 0
  huntT = huntLimit
  introT = 0
  metalOn = false
  metalStepIdx = 0
  metalAcc = 0
  episodeT = 0
  alarmT = 0
  ecgTime = 0
  ecgSamples = new Array(ECG_LEN).fill(0)
  app.classList.remove('quake')
  player.x = WORLD_W / 2
  player.y = WORLD_H / 2 + 30
  player.aim = -Math.PI / 2
  player.cool = 0
  player.walk = 0
  player.moving = false
  cam.x = player.x
  cam.y = player.y
  keys.clear()
  mouse.down = false
  touch.id = -1

  const blocked = (r: Rect, pad: number) =>
    ROAD_RECTS.some((road) => rectsOverlap(r, road, pad)) ||
    Math.hypot(r.x + r.w / 2 - player.x, r.y + r.h / 2 - player.y) < PLAZA_R + Math.max(r.w, r.h) / 2 + pad

  const tryPlace = (kind: Obstacle['kind'], w: number, h: number, pad: number, tone: number) => {
    for (let i = 0; i < 90; i++) {
      const r: Rect = {
        x: 60 + rng() * (WORLD_W - 120 - w),
        y: 60 + rng() * (WORLD_H - 120 - h),
        w,
        h,
      }
      const o: Obstacle = { ...r, kind, tone }
      if (blocked(r, pad)) continue
      if (obstacles.some((other) => rectsOverlap(r, other, 40))) continue
      obstacles.push(o)
      return true
    }
    return false
  }

  // THE CL@W OF DE@TH B@RN: one death metal barn in each of the 4 quadrants.
  // The roads split the map into four quadrants. Place the barns first so the
  // other obstacles keep clear of them.
  const BARN_W = 260
  const BARN_H = 200
  const quadrants: Rect[] = [
    { x: 0, y: 0, w: WORLD_W / 2 - ROAD / 2, h: WORLD_H / 2 - ROAD / 2 },
    { x: WORLD_W / 2 + ROAD / 2, y: 0, w: WORLD_W / 2 - ROAD / 2, h: WORLD_H / 2 - ROAD / 2 },
    { x: 0, y: WORLD_H / 2 + ROAD / 2, w: WORLD_W / 2 - ROAD / 2, h: WORLD_H / 2 - ROAD / 2 },
    { x: WORLD_W / 2 + ROAD / 2, y: WORLD_H / 2 + ROAD / 2, w: WORLD_W / 2 - ROAD / 2, h: WORLD_H / 2 - ROAD / 2 },
  ]
  const barnEdge = 54 // keep the barn, its roof spikes and its glow inside the quadrant
  for (const q of quadrants) {
    let spot: Rect | null = null
    const x0 = q.x + barnEdge
    const x1 = q.x + q.w - barnEdge - BARN_W
    const y0 = q.y + barnEdge
    const y1 = q.y + q.h - barnEdge - BARN_H
    for (let tries = 0; tries < 900; tries++) {
      const r: Rect = { x: x0 + rng() * (x1 - x0), y: y0 + rng() * (y1 - y0), w: BARN_W, h: BARN_H }
      if (blocked(r, 30)) continue
      if (Math.hypot(r.x + BARN_W / 2 - player.x, r.y + BARN_H / 2 - player.y) < 520) continue
      if (barns.some((o) => rectsOverlap(r, o, 90))) continue
      spot = r
      break
    }
    if (!spot) spot = { x: q.x + (q.w - BARN_W) / 2, y: q.y + (q.h - BARN_H) / 2, w: BARN_W, h: BARN_H }
    const b: Barn = { ...spot, cool: 0 }
    barns.push(b)
    obstacles.push({ x: b.x, y: b.y, w: b.w, h: b.h, kind: 'barn', tone: 0 })
  }

  // BACKSTAGE is the second map: long barricade walls split the floor into new lanes.
  if (stage === 'backstage') {
    for (let i = 0; i < 9; i++) {
      const vertical = rng() < 0.5
      if (vertical) tryPlace('wall', 58, 220 + rng() * 130, 12, i)
      else tryPlace('wall', 240 + rng() * 140, 58, 12, i)
    }
    for (let i = 0; i < 5; i++) {
      tryPlace('tower', 150 + rng() * 80, 108 + rng() * 56, 10, Math.floor(rng() * TOWER_ACCENTS.length))
    }
    for (let i = 0; i < 5; i++) {
      const vertical = rng() < 0.5
      tryPlace('car', vertical ? 58 : 112, vertical ? 112 : 58, 4, Math.floor(rng() * CAR_TONES.length))
    }
    for (let i = 0; i < 8; i++) {
      tryPlace('tree', 54, 54, 0, Math.floor(rng() * 3))
    }
  } else {
    for (let i = 0; i < 12; i++) {
      tryPlace('tower', 150 + rng() * 80, 108 + rng() * 56, 10, Math.floor(rng() * TOWER_ACCENTS.length))
    }
    for (let i = 0; i < 9; i++) {
      const vertical = rng() < 0.5
      tryPlace('car', vertical ? 58 : 112, vertical ? 112 : 58, 4, Math.floor(rng() * CAR_TONES.length))
    }
    for (let i = 0; i < 20; i++) {
      tryPlace('tree', 54, 54, 0, Math.floor(rng() * 3))
    }
  }

  // Tortas: far from TIT-TAR, spread out from each other, never inside a tower.
  const tortaSpots: { x: number; y: number }[] = []
  for (let i = 0; i < TORTA_DEFS.length; i++) {
    for (let tries = 0; tries < 900; tries++) {
      const x = 140 + rng() * (WORLD_W - 280)
      const y = 140 + rng() * (WORLD_H - 280)
      const dStart = Math.hypot(x - player.x, y - player.y)
      if (dStart < 560 || dStart > 1750) continue
      if (hitsObstacle(x, y, 52)) continue
      if (tortaSpots.some((s) => Math.hypot(s.x - x, s.y - y) < 470)) continue
      tortaSpots.push({ x, y })
      break
    }
    if (tortaSpots.length <= i) {
      // Fallback: any free spot away from the other Tortas.
      for (let tries = 0; tries < 500 && tortaSpots.length <= i; tries++) {
        const x = 140 + rng() * (WORLD_W - 280)
        const y = 140 + rng() * (WORLD_H - 280)
        if (hitsObstacle(x, y, 52)) continue
        if (tortaSpots.some((s) => Math.hypot(s.x - x, s.y - y) < 220)) continue
        tortaSpots.push({ x, y })
      }
      if (tortaSpots.length <= i) tortaSpots.push({ x: 200 + i * 300, y: 200 })
    }
  }
  TORTA_DEFS.forEach((def, i) => {
    const s = tortaSpots[i]
    const voice = def.king ? KING_VOICE : def.pounder ? POUNDER_VOICE : TORTA_VOICES[i % TORTA_VOICES.length]
    tortas.push({
      id: i,
      name: def.name,
      img: def.img,
      king: !!def.king,
      pounder: !!def.pounder,
      voiceKey: def.voice ?? `torta${i + 1}`,
      x: s.x,
      y: s.y,
      tx: s.x,
      ty: s.y,
      caught: false,
      discovered: rushMode, // Torta Rush: every Torta starts awake
      wanderT: 0,
      bubble: '',
      bubbleT: 0,
      tauntT: rushMode ? 0.15 + rng() * 0.5 : 0.8 + rng() * 1.6,
      lastLine: -1,
      bob: rng() * TAU,
      voicePitch: voice.pitch,
      voiceRate: voice.rate,
      excitedT: 0,
      color: def.color,
      specialT: rushMode ? 0.7 + rng() * 1.4 : 2.2 + rng() * 2.5,
      chargeT: rushMode ? 1.1 + rng() * 1.4 : 3.5 + rng() * 2.5,
      chargeTime: 0,
      chargeVx: 0,
      chargeVy: 0,
    })
  })

  // Snacks: 9 Cheetos and 9 Micheladas spread over the whole barrio.
  const spots: { x: number; y: number }[] = []
  const pickSpot = (minFromStart: number) => {
    for (let tries = 0; tries < 500; tries++) {
      const x = 90 + rng() * (WORLD_W - 180)
      const y = 90 + rng() * (WORLD_H - 180)
      if (Math.hypot(x - player.x, y - player.y) < minFromStart) continue
      if (hitsObstacle(x, y, 48)) continue
      if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 165)) continue
      spots.push({ x, y })
      return
    }
    spots.push({ x: 120 + rng() * (WORLD_W - 240), y: 120 + rng() * (WORLD_H - 240) })
  }
  for (let i = 0; i < ITEMS_PER_KIND * 2; i++) pickSpot(i < 3 ? 340 : 220)
  // Shuffle kinds so both snacks are spread evenly.
  const kinds: ItemKind[] = []
  for (let i = 0; i < ITEMS_PER_KIND; i++) kinds.push('cheetos', 'michelada')
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
  }
  totalCheetos = ITEMS_PER_KIND
  totalMichelada = ITEMS_PER_KIND
  spots.forEach((s, i) => {
    items.push({ kind: kinds[i], x: s.x, y: s.y, taken: false, phase: rng() * TAU })
  })

  // Cooked bacon slices drift around the barrio. Touch one and TIT-TAR strokes out.
  for (let i = 0; i < baconCount; i++) {
    let x = WORLD_W / 2
    let y = WORLD_H / 2
    for (let tries = 0; tries < 400; tries++) {
      const tx = 120 + rng() * (WORLD_W - 240)
      const ty = 120 + rng() * (WORLD_H - 240)
      if (Math.hypot(tx - player.x, ty - player.y) < 380) continue
      if (hitsObstacle(tx, ty, 42)) continue
      if (bacons.some((b) => Math.hypot(b.x - tx, b.y - ty) < 150)) continue
      x = tx
      y = ty
      break
    }
    const a = rng() * TAU
    const sp = BACON_SPEED_MIN + rng() * (BACON_SPEED_MAX - BACON_SPEED_MIN)
    bacons.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      angle: 0,
      base: rng() * TAU,
      phase: rng() * TAU,
    })
  }
}

// ---------- gameplay ----------

function spawnParticles(x: number, y: number, colors: string[], n: number, speed = 180, heart = false) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU
    const v = speed * (0.35 + Math.random() * 0.85)
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.45 + Math.random() * 0.45,
      max: 0.9,
      color: colors[i % colors.length],
      size: heart ? 12 + Math.random() * 8 : 3 + Math.random() * 5,
      heart,
    })
  }
}

function addText(x: number, y: number, text: string, color: string) {
  texts.push({ x, y, text, color, life: 1.2, max: 1.2 })
}

function shoot() {
  player.cool = FIRE_COOLDOWN
  // Spicy tacos split into three shots for a few seconds.
  const angles = spicyT > 0 ? [-0.17, 0, 0.17] : [0]
  for (const off of angles) {
    const a = player.aim + off
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    tacos.push({
      x: player.x + dx * 44,
      y: player.y - 12 + dy * 42,
      vx: dx * TACO_SPEED,
      vy: dy * TACO_SPEED,
      angle: a,
      life: TACO_LIFE,
    })
  }
  const dx = Math.cos(player.aim)
  const dy = Math.sin(player.aim)
  spawnParticles(player.x + dx * 48, player.y - 12 + dy * 46, spicyT > 0 ? ['#ff6b2c', '#ffd84d', '#ff2d2d'] : ['#ffe066', '#f7b733'], 3, 70)
  sfx.shoot()
}

function speakTitTar(text: string) {
  if (muted || bubblesMuted) return
  const id = text === '¡Cheetos! ¡Sí!' ? 'tit-cheetos' : 'tit-michelada'
  if (queueVoiceClip(id, 2)) return
  bubbleSpeak(text, 0.6, 1.0) // browser voice fallback
}

// A recorded TIT-TAR line for key moments (low timer, catch, stroke, win).
// It plays even while the other chatter is paused, and uses the browser voice
// only when the recorded clip is missing.
function speakTitClip(id: string, text: string, pitch = 0.62, rate = 1.0, maxQueued = 2) {
  if (muted) return
  if (queueVoiceClip(id, maxQueued)) return
  try {
    const synth = window.speechSynthesis
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
    const u = new SpeechSynthesisUtterance(text)
    const pick = pickVoice('tit')
    if (pick) {
      u.voice = pick
      u.lang = pick.lang
    }
    u.pitch = clamp(pitch, 0.1, 2)
    u.rate = clamp(rate, 0.5, 2)
    u.volume = settings.voice
    bubbleUtterance = u
    queueSpeak(u, maxQueued)
  } catch {
    // speech is optional
  }
}

// A Torta's recorded line. If the file is missing, the browser voice speaks it.
function speakTorta(t: Torta, suffix: string, text: string, maxQueued = 2) {
  if (muted || bubblesMuted || barnSolo) return
  if (queueVoiceClip(`${t.voiceKey}-${suffix}`, maxQueued)) return
  bubbleSpeak(text, t.voicePitch, t.voiceRate)
}

function collectItem(item: Item) {
  item.taken = true
  inv[item.kind]++
  huntT = huntLimit
  score += 50
  // Every snack gives a power-up: Cheetos = triple tacos, Michelada = speed, and a radar ping.
  if (item.kind === 'cheetos') spicyT = SPICY_TIME
  else boostT = BOOST_TIME
  radarT = RADAR_TIME
  spawnParticles(item.x, item.y, ITEM_COLORS[item.kind], 12, 210)
  addText(item.x, item.y - 28, item.kind === 'cheetos' ? '+50 ¡CHEETOS!' : '+50 ¡MICHELADA!', '#fff3c4')
  addText(item.x, item.y - 54, item.kind === 'cheetos' ? '🌶 TRIPLE TACO!' : '⚡ SPEED BOOST!', item.kind === 'cheetos' ? '#ff9d2e' : '#6ed0ff')
  addText(item.x, item.y - 80, '📡 TORTA RADAR!', '#b48cff')
  bumpStat(item.kind)
  sfx.collect()
  sfx.power()
  speakTitTar(item.kind === 'cheetos' ? '¡Cheetos! ¡Sí!' : '¡Michelada! ¡Órale!')
}

function hitTorta(t: Torta) {
  if (t.caught) return
  if (inv.cheetos > 0 && inv.michelada > 0) {
    inv.cheetos--
    inv.michelada--
    t.caught = true
    t.discovered = true
    t.bubbleT = 0
    caughtCount++
    huntT = huntLimit
    // Combo: catch Tortas within COMBO_WINDOW seconds of each other.
    combo = comboT > 0 ? combo + 1 : 1
    comboT = COMBO_WINDOW
    bestCombo = Math.max(bestCombo, combo)
    const mult = Math.min(combo, COMBO_MAX)
    const pts = 500 * mult
    score += pts
    // Catch reward: a short shield and a little speed boost.
    shieldT = Math.max(shieldT, SHIELD_TIME)
    boostT = Math.max(boostT, 2.5)
    // King and Pounder bonuses are added once in finishRun.
    if (t.king) kingBonus = true
    if (t.pounder) pounderBonus = true
    spawnParticles(t.x, t.y - 10, ['#ff6fb5', '#ff9ccf', '#ffd34d', '#ff4757'], 18, 230, true)
    addText(t.x, t.y - 72, `¡TORTA ATRAPADA! +${pts}`, '#ff9ccf')
    if (mult > 1) addText(t.x, t.y - 98, `COMBO x${mult}!`, '#ffd34d')
    if (t.king) addText(t.x, t.y - 124, `KING BONUS +${KING_BONUS}`, '#ffd34d')
    else if (t.pounder) addText(t.x, t.y - 124, `POUNDER BONUS +${POUNDER_BONUS}`, '#5fb0ff')
    bumpStat('tortas')
    sfx.catchTorta()
    speakTorta(t, 'aypapi', '¡Ay, papi!')
    speakTitClip('tit-catch', '¡Torta Atrapada! ¡Sí!', 0.64, 1.05)
    if (caughtCount >= tortas.length) winIn = 1.4
  } else {
    const missing: string[] = []
    if (inv.cheetos === 0) missing.push('CHEETOS')
    if (inv.michelada === 0) missing.push('MICHELADA')
    t.bubble = `¡QUIERO ${missing.join(' Y ')}!`
    t.bubbleT = 2
    spawnParticles(t.x, t.y - 6, ['#ffd34d', '#f7b733'], 6, 120)
    addText(t.x, t.y - 70, 'MISS!', '#ffd34d')
    bumpStat('tortaHit')
    sfx.deny()
    const want = inv.cheetos === 0 && inv.michelada === 0 ? 'want-both' : inv.cheetos === 0 ? 'want-cheetos' : 'want-michelada'
    speakTorta(t, want, t.bubble)
  }
}

function pickAutoTarget(): { x: number; y: number } | null {
  const res: { best: { x: number; y: number; s: number } | null } = { best: null }
  const consider = (x: number, y: number, bias: number) => {
    const d = Math.hypot(x - player.x, y - player.y)
    if (d > 640) return
    const s = d + bias
    if (!res.best || s < res.best.s) res.best = { x, y, s }
  }
  for (const it of items) if (!it.taken) consider(it.x, it.y, 0)
  if (inv.cheetos > 0 && inv.michelada > 0) {
    for (const t of tortas) if (!t.caught) consider(t.x, t.y, -140)
  }
  return res.best ? { x: res.best.x, y: res.best.y } : null
}

function updateFx(dt: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= 1 - 2.4 * dt
    p.vy *= 1 - 2.4 * dt
    if (p.heart) p.vy -= 30 * dt
    p.life -= dt
    if (p.life <= 0) particles.splice(i, 1)
  }
  for (let i = texts.length - 1; i >= 0; i--) {
    const t = texts[i]
    t.y -= 46 * dt
    t.life -= dt
    if (t.life <= 0) texts.splice(i, 1)
  }
}

function startEpisode(cause: EpisodeCause = 'hunt'): boolean {
  // A shield from a caught Torta blocks one bad event (stroke, bacon, King, Pounder or chancla).
  if (shieldT > 0) {
    shieldT = 0
    addText(player.x, player.y - 126, '¡SHIELD! ¡ESCUDO!', '#6ed0ff')
    spawnParticles(player.x, player.y - 40, ['#6ed0ff', '#bfe4ff', '#ffffff'], 18, 230, true)
    sfx.shieldBreak()
    return false
  }
  const massive = cause === 'king'
  kingAttack = massive
  episodeCause = cause
  strokes++
  episodeT = massive ? kingStrokeTime : cause === 'pounder' ? POUNDER_STROKE_TIME : strokeTime
  alarmT = 0
  bubblesMuted = true // no chatter, the heart alarm takes over
  cancelSpeech()
      if (!settings.reduceMotion) app.classList.add('quake')
  const colors = cause === 'bacon' ? ['#ff4d4d', '#c2562f', '#ffb37a'] : cause === 'pounder' ? ['#5fb0ff', '#bfe4ff', '#ffd34d'] : ['#ff4d4d', '#ff8c8c']
  spawnParticles(player.x, player.y - 40, massive ? ['#ff2d3d', '#ff6fb5', '#ffd34d', '#ffffff'] : colors, massive ? 26 : 12, massive ? 260 : 170, true)
  addText(
    player.x,
    player.y - 126,
    cause === 'bacon' ? '¡AY, EL TOCINO!' : massive ? '¡MASSIVE HEART ATTACK!' : cause === 'pounder' ? '¡POUNDED!' : '¡AY, MI CORAZÓN!',
    cause === 'bacon' ? '#ffb37a' : massive ? '#ff2d3d' : cause === 'pounder' ? '#5fb0ff' : '#ff6b6b',
  )
  if (cause === 'pounder') sfx.pound()
  else sfx.stroke()
  // His own line plays over the heart alarm, even though the other chatter is paused.
  if (!massive && cause !== 'pounder') speakTitClip('tit-stroke', '¡Ay, Mi Corazón!', 0.58, 0.95, 1)
  return true
}

// The King Torta is starving: get too close and she gives TIT-TAR a massive heart attack.
function kingHeartAttack(t: Torta) {
  kingSafeT = kingStrokeTime + 2.2
  t.bubble = KING_LINE
  t.bubbleT = 3.6
  if (!startEpisode('king')) {
    t.bubbleT = 1.2
    return
  }
  addText(t.x, t.y - 104, '¡MASSIVE HEART ATTACK!', '#ff2d3d')
  spawnParticles(t.x, t.y - 30, ['#ff2d3d', '#ff6fb5', '#ffd34d'], 18, 230, true)
  // Her line plays over the heart alarm, even though the other chatter is paused.
  if (!muted) {
    if (!queueVoiceClip('king-starving', 1)) bubbleSpeak(KING_LINE, t.voicePitch, t.voiceRate)
  }
}

// TIT-TAR touched a bacon slice: instant stroke, and the slice bounces away.
function triggerBaconStroke(b: Bacon) {
  baconSafeT = 1.6
  const dx = b.x - player.x
  const dy = b.y - player.y
  const d = Math.hypot(dx, dy) || 1
  const sp = Math.max(130, Math.hypot(b.vx, b.vy))
  b.vx = (dx / d) * sp
  b.vy = (dy / d) * sp
  startEpisode('bacon')
}

// Is this point (taco) touching a bacon slice?
function pointInBacon(x: number, y: number, r: number, b: Bacon) {
  const dx = x - b.x
  const dy = y - b.y
  if (dx * dx + dy * dy > (54 + r) * (54 + r)) return false
  const c = Math.cos(-b.angle)
  const s = Math.sin(-b.angle)
  const lx = dx * c - dy * s
  const ly = dx * s + dy * c
  const qx = clamp(lx, -38, 38)
  const qy = clamp(ly, -16, 16)
  return Math.hypot(lx - qx, ly - qy) < r + 6
}

// TIT-TAR shot a bacon slice: it is destroyed and every Torta gets excited.
function shootBacon(index: number) {
  const b = bacons[index]
  if (!b) return
  bacons.splice(index, 1)
  spawnParticles(b.x, b.y, ['#ff6b4a', '#ffd0a6', '#b8452a', '#7a2d18'], 18, 230, true)
  addText(b.x, b.y - 46, '¡TOCINO MUERTO!', '#ffb37a')
  sfx.baconPop()
  exciteTortas()
}

function exciteTortas() {
  let n = 0
  for (const t of tortas) {
    if (t.caught) continue
    t.discovered = true
    t.excitedT = 2.8
    const calls = t.pounder ? POUNDER_MATING_CALLS : MATING_CALLS
    t.bubble = calls[(t.id + Math.floor(Math.random() * calls.length)) % calls.length]
    t.bubbleT = 2.8
    t.tauntT = 6
    spawnParticles(t.x, t.y - 30, ['#ff6fb5', '#ff9ccf', '#ff4d6d', '#ffd34d'], 12, 190, true)
    n++
  }
  if (n === 0) return
  sfx.excited()
  speakExcited()
}

// Recorded speech queue: a line always waits for the line before it, so a
// character never cuts another character off.
let voiceBusy = false
let voiceQueued = 0
let voiceNonce = 0
let voiceSrc: AudioBufferSourceNode | null = null
let voiceGainNode: GainNode | null = null
let voiceClipId = ''
const voiceWaiters: string[] = []

// The Torta who owns a voice clip id: torta1-taunt-3 -> torta1, king-starving -> king...
function voiceSource(id: string): Torta | undefined {
  if (id.startsWith('tit-') || id === 'intro') return undefined
  const key = id.split('-')[0]
  return tortas.find((t) => t.voiceKey === key)
}

// A Torta's voice fades with her distance from TIT-TAR: loud up close, quiet far away.
function voiceDistanceGain(t: Torta): number {
  const d = Math.hypot(t.x - player.x, t.y - player.y)
  return clamp(1.2 - d / 900, 0.28, 1)
}

function updateVoiceFade() {
  if (!ac || !voiceGainNode || !voiceSrc) return
  const t = voiceSource(voiceClipId)
  if (!t) return
  voiceGainNode.gain.setTargetAtTime(voiceDistanceGain(t), ac.currentTime, 0.08)
}

function queueVoiceClip(id: string, maxQueued: number): boolean {
  if (muted || !ac) return false
  if (barnSolo && !id.startsWith('tit-')) return true // safe space: other voices are blocked
  if (!rawVoiceClips[id] && !voiceClips[id]) return false // no file: use the browser voice
  if (voiceBusy) {
    if (voiceQueued >= maxQueued) return true // queue full: skip this line
    voiceQueued++
    voiceWaiters.push(id)
    return true
  }
  voiceBusy = true
  void playVoiceClip(id, voiceNonce)
  return true
}

async function playVoiceClip(id: string, nonce: number) {
  const buf = await decodeVoiceClip(id)
  if (nonce !== voiceNonce) return
  if (!buf || !ac || muted) {
    finishVoiceClip(nonce)
    return
  }
  const src = ac.createBufferSource()
  src.buffer = buf
  const gain = ac.createGain()
  const owner = voiceSource(id)
  gain.gain.value = owner ? voiceDistanceGain(owner) : 1 // TIT-TAR stays at full volume
  src.connect(gain)
  // TIT-TAR's lines stay on the speakers; other voices go through the world
  // bus so a safe-space solo can silence them at once.
  gain.connect(id.startsWith('tit-') ? voiceTitGain ?? ac.destination : voiceWorldGain ?? worldBus ?? ac.destination)
  voiceSrc = src
  voiceGainNode = gain
  voiceClipId = id
  src.onended = () => finishVoiceClip(nonce)
  src.start()
}

function finishVoiceClip(nonce: number) {
  if (nonce !== voiceNonce) return
  voiceSrc = null
  voiceGainNode = null
  voiceClipId = ''
  const next = voiceWaiters.shift()
  if (next) {
    voiceQueued = Math.max(0, voiceQueued - 1)
    void playVoiceClip(next, nonce)
  } else {
    voiceBusy = false
  }
}

function cancelVoice() {
  voiceNonce++
  voiceWaiters.length = 0
  voiceQueued = 0
  voiceBusy = false
  const src = voiceSrc
  voiceSrc = null
  voiceGainNode = null
  voiceClipId = ''
  if (src) {
    src.onended = null
    try {
      src.stop()
    } catch {
      // already stopped
    }
  }
}

// Text-to-speech queue (fallback when a recorded voice file is missing).
function queueSpeak(u: SpeechSynthesisUtterance, maxQueued: number): boolean {
  const synth = window.speechSynthesis
  if (!synth) return false
  if (!synth.speaking && !synth.pending) speechQueue = 0
  if (speechQueue >= maxQueued) return false
  speechQueue++
  let done = false
  const finish = () => {
    if (done) return
    done = true
    speechQueue = Math.max(0, speechQueue - 1)
  }
  u.addEventListener('end', finish)
  u.addEventListener('error', finish)
  synth.speak(u)
  return true
}

function cancelSpeech() {
  speechQueue = 0
  cancelVoice()
  try {
    window.speechSynthesis?.cancel()
  } catch {
    // speech is optional
  }
}

// Queue every excited Torta's mating call one after another in her own voice.
function speakExcited() {
  if (muted || bubblesMuted || barnSolo) return
  try {
    let synthReady = false
    let synth: SpeechSynthesis | null = null
    let pick: SpeechSynthesisVoice | undefined
    for (const t of tortas) {
      if (t.caught) continue
      const calls = t.pounder ? POUNDER_MATING_CALLS : MATING_CALLS
      const mi = Math.max(0, calls.indexOf(t.bubble))
      if (queueVoiceClip(`${t.voiceKey}-mating-${mi}`, 8)) continue
      if (!synthReady) {
        synthReady = true
        synth = window.speechSynthesis
        pick = pickVoice('torta')
      }
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') continue
      const u = new SpeechSynthesisUtterance(t.bubble)
      if (pick) {
        u.voice = pick
        u.lang = pick.lang
      }
      u.pitch = clamp(t.voicePitch, 0.1, 2)
      u.rate = clamp(t.voiceRate * 1.06, 0.5, 2)
      u.volume = settings.voice
      bubbleUtterance = u
      queueSpeak(u, 8)
    }
  } catch {
    // speech is optional
  }
}

function updateEcg(dt: number) {
  const bps = kingAttack ? 4.6 : episodeT > 0 ? 3.4 : 1.15
  const amp = kingAttack ? 4.4 : episodeT > 0 ? 3 : 1
  const steps = Math.max(1, Math.round(dt * 120))
  for (let i = 0; i < steps; i++) {
    ecgTime += 1 / 120
    const ph = (ecgTime * bps) % 1
    let v = ecgValue(ph) * amp
    if (episodeT > 0) v += (Math.random() - 0.5) * 0.55 * Math.abs(Math.sin(ecgTime * 37))
    ecgSamples.push(v)
  }
  while (ecgSamples.length > ECG_LEN) ecgSamples.shift()
}

// True when a point is within pad of a THE CL@W OF DE@TH B@RN barn.
function nearBarn(x: number, y: number, pad: number): boolean {
  for (const b of barns) {
    const dx = x - clamp(x, b.x, b.x + b.w)
    const dy = y - clamp(y, b.y, b.y + b.h)
    if (dx * dx + dy * dy < pad * pad) return true
  }
  return false
}

// Pick a wander target with a clear path: Tortas walk on open ground and stay
// away from barns instead of walking into walls.
function pickWanderTarget(t: Torta) {
  for (let tries = 0; tries < 18; tries++) {
    const a = Math.random() * TAU
    const dist = 160 + Math.random() * 300
    const nx = clamp(t.x + Math.cos(a) * dist, 120, WORLD_W - 120)
    const ny = clamp(t.y + Math.sin(a) * dist, 120, WORLD_H - 120)
    let clear = true
    for (let k = 1; k <= 3 && clear; k++) {
      const px = t.x + ((nx - t.x) * k) / 3
      const py = t.y + ((ny - t.y) * k) / 3
      if (hitsObstacle(px, py, 40) || nearBarn(px, py, 70)) clear = false
    }
    if (!clear) continue
    t.tx = nx
    t.ty = ny
    return
  }
  // Nothing clear: wait in place for a moment.
  t.tx = t.x
  t.ty = t.y
}

function update(dt: number) {
  if (paused) return
  animTime += dt
  updateFx(dt)
  updateEcg(dt)
  updateChip(dt)
  if (phase !== 'playing') return

  for (const b of barns) if (b.cool > 0) b.cool -= dt
  if (barnSoloHold > 0) barnSoloHold -= dt
  if (chanclaSlowT > 0) chanclaSlowT -= dt
  if (kingSafeT > 0) kingSafeT -= dt
  // Power-up timers and the combo window.
  if (spicyT > 0) spicyT -= dt
  if (boostT > 0) boostT -= dt
  if (shieldT > 0) shieldT -= dt
  if (radarT > 0) radarT -= dt
  if (comboT > 0) {
    comboT -= dt
    if (comboT <= 0) combo = 0
  }
  updateMetal(dt)
  // Quiet the band while someone talks (a Torta, the King Torta or TIT-TAR); the barn solo mutes it.
  setMusicTarget(barnSolo ? 0 : voiceTalking() ? METAL_DUCK : 1)
  updateVoiceFade()

  // --- announcer intro: the world waits until the title finishes ---
  if (introT > 0) {
    introT -= dt
    if (introT <= 0) {
      introT = 0
      hudEl.classList.remove('intro')
      bubblesMuted = false
    }
    updateCamera()
    return
  }

  if (caughtCount < tortas.length) elapsed += dt

  // --- hunt timer: a snack every HUNT_LIMIT seconds, or TIT-TAR strokes out ---
  if (episodeT > 0) {
    episodeT -= dt
    alarmT -= dt
    if (alarmT <= 0) {
      alarmT = 0.24
      sfx.alarm()
    }
    if (episodeT <= 0) {
      episodeT = 0
      kingAttack = false
      episodeCause = 'hunt'
      huntT = huntLimit
      app.classList.remove('quake')
      bubblesMuted = false
    }
  } else if (winIn <= 0) {
    huntT -= dt
    if (huntT <= 0) {
      if (!startEpisode('hunt')) huntT = huntLimit // the shield blocked the stroke
    }
    // Low-timer warning: heartbeat, flashing monitor and TIT-TAR's own warning line.
    if (episodeT <= 0 && huntT > 0 && huntT <= LOW_WARN_TIME) {
      lowWarnT -= dt
      if (lowWarnT <= 0) {
        lowWarnT = 0.42
        sfx.lowTimer()
      }
      if (!lowWarned) {
        lowWarned = true
        speakTitClip('tit-low', 'I Need A Snack, Fast!', 0.64, 1.05)
      }
    } else {
      lowWarnT = 0
      if (huntT > LOW_WARN_TIME) lowWarned = false
    }
  }

  // --- move TIT-TAR ---
  let mx = 0
  let my = 0
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1
  if (touch.id >= 0) {
    mx = touch.dx
    my = touch.dy
  }
  const mlen = Math.hypot(mx, my)
  if (mlen > 1) {
    mx /= mlen
    my /= mlen
  }
  player.moving = mlen > 0.05
  if (player.moving) player.walk += dt
  // He is slow and shaky during the attack, and slower for a moment after a chancla hit.
  let moveSpeed = episodeT > 0 ? PLAYER_SPEED * (kingAttack ? 0.4 : 0.55) : PLAYER_SPEED
  if (chanclaSlowT > 0) moveSpeed *= 0.55
  if (boostT > 0) moveSpeed *= BOOST_MUL
  player.x += mx * moveSpeed * dt
  player.y += my * moveSpeed * dt
  resolveObstacles(player, player.r)

  // --- THE CL@W OF DE@TH B@RN: touching any barn makes TIT-TAR happy ---
  if (episodeT <= 0 && winIn <= 0) {
    for (const b of barns) {
      if (b.cool > 0) continue
      const bx = clamp(player.x, b.x, b.x + b.w)
      const by = clamp(player.y, b.y, b.y + b.h)
      if (Math.hypot(player.x - bx, player.y - by) < player.r + 12) {
        touchBarn(b)
        break
      }
    }
  }

  // --- aim and fire ---
  const touching = touch.id >= 0 || fireHeld
  const autoTarget = touching ? pickAutoTarget() : null
  if (touching) {
    if (autoTarget) player.aim = Math.atan2(autoTarget.y - player.y, autoTarget.x - player.x)
    else if (mlen > 0.15) player.aim = Math.atan2(my, mx)
  } else {
    const wx = cam.x + (mouse.x - view.w / 2) / view.zoom
    const wy = cam.y + (mouse.y - view.h / 2) / view.zoom
    player.aim = Math.atan2(wy - player.y, wx - player.x)
  }
  // Safe-space joy: his aim spins in circles, just like when the cursor circles him.
  if (barnJoyT > 0) {
    barnJoyT -= dt
    barnSpin += dt * 5.6
    player.aim = -Math.PI / 2 + barnSpin
    if (Math.random() < dt * 16) {
      spawnParticles(player.x + (Math.random() - 0.5) * 70, player.y - 30 - Math.random() * 40, ['#ff2d55', '#ff6b9d', '#ffd34d', '#ffffff'], 1, 130, true)
    }
    if (barnJoyT <= 0) barnSpin = 0
  }
  // End the safe-space solo when the joy spin is over and TIT-TAR's voice is done
  // (or at the safety cap), then the other sounds come back.
  if (barnSolo && barnJoyT <= 0 && (barnSoloHold <= 0 || (!voiceBusy && speechQueue <= 0))) setBarnSolo(false)
  player.cool -= dt
  const wantFire = episodeT <= 0 && chanclaSlowT <= 1.0 && (mouse.down || keys.has('Space') || (touch.id >= 0 && autoTarget !== null) || fireHeld)
  if (wantFire && player.cool <= 0) shoot()

  // --- tacos ---
  for (let i = tacos.length - 1; i >= 0; i--) {
    const tc = tacos[i]
    tc.x += tc.vx * dt
    tc.y += tc.vy * dt
    tc.life -= dt
    let dead = false
    if (tc.life <= 0 || tc.x < 0 || tc.y < 0 || tc.x > WORLD_W || tc.y > WORLD_H) {
      dead = true
    } else if (hitsObstacle(tc.x, tc.y, 7)) {
      spawnParticles(tc.x, tc.y, ['#f7b733', '#8a4b22', '#5eb130', '#d9382b'], 6, 130)
      sfx.splat()
      dead = true
    }
    if (!dead) {
      for (const it of items) {
        if (it.taken) continue
        if (Math.hypot(it.x - tc.x, it.y - tc.y) < 30) {
          collectItem(it)
          dead = true
          break
        }
      }
    }
    if (!dead) {
      for (const t of tortas) {
        if (t.caught) continue
        if (Math.hypot(t.x - tc.x, t.y - tc.y) < 40) {
          hitTorta(t)
          dead = true
          break
        }
      }
    }
    if (!dead) {
      for (let bi = bacons.length - 1; bi >= 0; bi--) {
        if (pointInBacon(tc.x, tc.y, 8, bacons[bi])) {
          shootBacon(bi)
          dead = true
          break
        }
      }
    }
    if (dead) tacos.splice(i, 1)
  }

  // --- chanclas thrown by the classic Tortas ---
  for (let i = chanclas.length - 1; i >= 0; i--) {
    const c = chanclas[i]
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.rot += dt * 14
    c.life -= dt
    let dead = c.life <= 0 || c.x < 20 || c.y < 20 || c.x > WORLD_W - 20 || c.y > WORLD_H - 20 || hitsObstacle(c.x, c.y, 9)
    // The barn is the safe space: a chancla cannot hit TIT-TAR there.
    if (!dead && episodeT <= 0 && winIn <= 0 && barnJoyT <= 0) {
      if (Math.hypot(player.x - c.x, player.y - c.y - 12) < player.r + 14) {
        dead = true
        if (shieldT > 0) {
          shieldT = 0
          spawnParticles(player.x, player.y - 30, ['#6ed0ff', '#bfe4ff', '#ffffff'], 14, 200, true)
          addText(player.x, player.y - 126, '¡SHIELD! ¡ESCUDO!', '#6ed0ff')
          sfx.shieldBreak()
        } else {
          chanclaSlowT = CHANCLA_SLOW_TIME
          spawnParticles(player.x, player.y - 30, ['#ffd34d', '#f7b733', '#ff6b6b'], 10, 170)
          addText(player.x, player.y - 126, '¡AY, LA CHANCLA!', '#ffd34d')
          sfx.chanclaHit()
        }
      }
    }
    if (dead) chanclas.splice(i, 1)
  }

  // --- tortas ---
  for (const t of tortas) {
    t.bob += dt
    if (t.bubbleT > 0) t.bubbleT -= dt
    if (t.caught) continue
    // Excited by the smell of shot bacon: hop, squeal, and stay put for a moment.
    if (t.excitedT > 0) {
      t.excitedT -= dt
      if (Math.random() < dt * 10) spawnParticles(t.x + (Math.random() - 0.5) * 54, t.y - 46, ['#ff6fb5', '#ff9ccf'], 1, 110, true)
      resolveObstacles(t, 32)
      continue
    }
    const d = Math.hypot(player.x - t.x, player.y - t.y)
    if (d < DISCOVER_RANGE) t.discovered = true
    // The King Torta is starving: get too close and she gives TIT-TAR a massive heart attack.
    if (t.king && episodeT <= 0 && winIn <= 0 && kingSafeT <= 0 && d < kingRange) kingHeartAttack(t)
    // She teases TIT-TAR when he gets close.
    if (t.discovered && d < 540) {
      t.tauntT -= dt
      if (t.tauntT <= 0 && t.bubbleT <= 0) {
        t.bubbleT = 3
        t.tauntT = 4.2 + Math.random() * 2.2
        if (t.king) {
          t.bubble = KING_LINE
          speakTorta(t, 'starving', t.bubble)
        } else {
          const lines = t.pounder ? POUNDER_LINES : TAUNTS
          let idx = Math.floor(Math.random() * lines.length)
          if (idx === t.lastLine) idx = (idx + 1) % lines.length
          t.lastLine = idx
          t.bubble = lines[idx]
          speakTorta(t, `taunt-${idx}`, t.bubble)
        }
      }
    } else if (t.tauntT > 1.4) {
      t.tauntT = 1.4
    }

    // Torta Pounder's special move: a fast charge straight at TIT-TAR.
    if (t.pounder) {
      if (t.chargeTime > 0) {
        t.chargeTime -= dt
        const nx = t.x + t.chargeVx * dt
        const ny = t.y + t.chargeVy * dt
        if (!hitsObstacle(nx, ny, 34)) {
          t.x = nx
          t.y = ny
        } else {
          t.chargeTime = 0
        }
        if (Math.random() < dt * 30) spawnParticles(t.x + (Math.random() - 0.5) * 40, t.y + 24, ['#bfe4ff', '#ffffff'], 1, 90)
        if (t.chargeTime <= 0) t.chargeT = 5 + Math.random() * 2.5
        if (episodeT <= 0 && winIn <= 0 && barnJoyT <= 0 && Math.hypot(player.x - t.x, player.y - t.y) < 46) {
          t.chargeTime = 0
          t.chargeT = 5 + Math.random() * 2.5
          spawnParticles(t.x, t.y - 20, ['#5fb0ff', '#bfe4ff', '#ffd34d'], 16, 230, true)
          if (startEpisode('pounder')) addText(t.x, t.y - 120, '¡POUNDED!', '#5fb0ff')
        }
        resolveObstacles(t, 32)
        continue
      }
      t.chargeT -= dt
      if (t.chargeT <= 0 && t.discovered && d < POUNDER_RANGE && d > 40 && episodeT <= 0 && winIn <= 0 && barnJoyT <= 0) {
        const cl = Math.hypot(player.x - t.x, player.y - t.y) || 1
        t.chargeVx = ((player.x - t.x) / cl) * POUNDER_CHARGE_SPEED
        t.chargeVy = ((player.y - t.y) / cl) * POUNDER_CHARGE_SPEED
        t.chargeTime = POUNDER_CHARGE_TIME
        t.bubble = POUNDER_LINES[1]
        t.bubbleT = 1.6
        speakTorta(t, 'taunt-1', t.bubble)
        sfx.pound()
        addText(t.x, t.y - 108, '¡CHARGE!', '#5fb0ff')
        t.tx = t.x
        t.ty = t.y
        continue
      }
    }

    // Classic Tortas' special move: throw a chancla at TIT-TAR.
    if (!t.king && !t.pounder) {
      t.specialT -= dt
      if (t.specialT <= 0) {
        if (t.discovered && d < 430 && d > 60 && episodeT <= 0 && winIn <= 0 && barnJoyT <= 0 && !barnSolo) {
          const cl = Math.hypot(player.x - t.x, player.y - t.y) || 1
          const sx = t.x + ((player.x - t.x) / cl) * 26
          const sy = t.y - 20 + ((player.y - t.y) / cl) * 26
          chanclas.push({
            x: sx,
            y: sy,
            vx: ((player.x - t.x) / cl) * CHANCLA_SPEED,
            vy: ((player.y - t.y) / cl) * CHANCLA_SPEED,
            rot: Math.random() * TAU,
            life: CHANCLA_LIFE,
          })
          addText(t.x, t.y - 94, '¡TOMA CHANCLA!', t.color)
          sfx.chanclaThrow()
          t.specialT = 4.2 + Math.random() * 2.4
        } else {
          t.specialT = 0.6
        }
      }
    }

    // Dodge tacos that fly toward her, stepping to the side that has open room.
    let dodgeX = 0
    let dodgeY = 0
    for (const tc of tacos) {
      const rx = t.x - tc.x
      const ry = t.y - tc.y
      const rd = Math.hypot(rx, ry)
      if (rd > 190 || rd < 1) continue
      if (rx * tc.vx + ry * tc.vy <= 0) continue // the taco flies away
      const vl = Math.hypot(tc.vx, tc.vy) || 1
      const px = -tc.vy / vl
      const py = tc.vx / vl
      const w = 1 - rd / 190
      const plusOK = !hitsObstacle(t.x + px * 44, t.y + py * 44, 34) && !nearBarn(t.x + px * 44, t.y + py * 44, 50)
      dodgeX += (plusOK ? px : -px) * w
      dodgeY += (plusOK ? py : -py) * w
    }
    const dl = Math.hypot(dodgeX, dodgeY)
    if (dl > 0.05) {
      const sp = 215 * tortaSpeedMul
      t.x += (dodgeX / dl) * sp * dt
      t.y += (dodgeY / dl) * sp * dt
      t.tx = t.x
      t.ty = t.y
      resolveObstacles(t, 32)
      continue
    }

    const canCatch = inv.cheetos > 0 && inv.michelada > 0
    const fleeing = !canCatch && d < 330 && d > 1
    if (fleeing) {
      const sp = (t.king ? 120 : 150) * tortaSpeedMul
      let fx = -((player.x - t.x) / d)
      let fy = -((player.y - t.y) / d)
      // If the way back is blocked, slide to one side instead of running into the wall.
      if (hitsObstacle(t.x + fx * 30, t.y + fy * 30, 34) || nearBarn(t.x + fx * 30, t.y + fy * 30, 44)) {
        const a = Math.atan2(fy, fx)
        for (const turn of [0.9, -0.9, 1.6, -1.6]) {
          const tx2 = Math.cos(a + turn)
          const ty2 = Math.sin(a + turn)
          if (!hitsObstacle(t.x + tx2 * 30, t.y + ty2 * 30, 34) && !nearBarn(t.x + tx2 * 30, t.y + ty2 * 30, 44)) {
            fx = tx2
            fy = ty2
            break
          }
        }
      }
      t.x += fx * sp * dt
      t.y += fy * sp * dt
      t.tx = t.x
      t.ty = t.y
    } else {
      t.wanderT -= dt
      if (t.wanderT <= 0 || Math.hypot(t.tx - t.x, t.ty - t.y) < 12) {
        pickWanderTarget(t)
        t.wanderT = 2 + Math.random() * 2.2
      }
      const tdx = t.tx - t.x
      const tdy = t.ty - t.y
      const tl = Math.hypot(tdx, tdy)
      if (tl > 1) {
        const step = Math.min(tl, 64 * tortaSpeedMul * dt)
        t.x += (tdx / tl) * step
        t.y += (tdy / tl) * step
      }
    }
    resolveObstacles(t, 32)
  }

  // --- moving bacon slices: bounce around, and touching one strokes TIT-TAR out ---
  if (baconSafeT > 0) baconSafeT -= dt
  for (const b of bacons) {
    b.angle = b.base + Math.sin(animTime * 1.8 + b.phase) * 0.28
    let nx = b.x + b.vx * dt
    let ny = b.y + b.vy * dt
    // bounce off the world edges
    if (nx < 80 || nx > WORLD_W - 80) {
      b.vx *= -1
      nx = clamp(nx, 80, WORLD_W - 80)
    }
    if (ny < 80 || ny > WORLD_H - 80) {
      b.vy *= -1
      ny = clamp(ny, 80, WORLD_H - 80)
    }
    // bounce off speaker towers, cars and trees
    if (hitsObstacle(nx, b.y, 24)) {
      b.vx *= -1
      nx = b.x
    }
    if (hitsObstacle(b.x, ny, 24)) {
      b.vy *= -1
      ny = b.y
    }
    if (hitsObstacle(nx, b.y, 24)) {
      nx = b.x
      b.vx *= -1
    }
    if (hitsObstacle(b.x, ny, 24)) {
      ny = b.y
      b.vy *= -1
    }
    b.x = clamp(nx, 60, WORLD_W - 60)
    b.y = clamp(ny, 60, WORLD_H - 60)

    // touching the slice = instant stroke
    if (episodeT <= 0 && winIn <= 0 && baconSafeT <= 0) {
      const dx = player.x - b.x
      const dy = player.y - b.y
      if (dx * dx + dy * dy < 74 * 74) {
        const c = Math.cos(-b.angle)
        const s = Math.sin(-b.angle)
        const lx = dx * c - dy * s
        const ly = dx * s + dy * c
        const qx = clamp(lx, -40, 40)
        const qy = clamp(ly, -18, 18)
        if (Math.hypot(lx - qx, ly - qy) < player.r + 2) triggerBaconStroke(b)
      }
    }
  }

  // --- camera ---
  updateCamera()

  // --- win ---
  if (winIn > 0) {
    winIn -= dt
    if (winIn <= 0) finishRun()
  }
}

function finishRun() {
  phase = 'won'
  paused = false
  metalOn = false
  setBarnSolo(false)
  episodeT = 0
  kingAttack = false
  app.classList.remove('quake')
  try {
    window.speechSynthesis?.resume()
  } catch {
    // speech is optional
  }
  const beforeKeys = unlockedKeys()
  // Bonuses: time bonus, no-stroke run, King and Pounder catches.
  lastBonus = Math.max(0, 900 - Math.floor(elapsed) * 5)
  noStrokeBonus = strokes === 0
  lastBonusTotal = (noStrokeBonus ? NO_STROKE_BONUS : 0) + (kingBonus ? KING_BONUS : 0) + (pounderBonus ? POUNDER_BONUS : 0)
  score += lastBonus + lastBonusTotal
  if (score > best) {
    best = score
    try {
      localStorage.setItem('tittar-best', String(best))
    } catch {
      // ignore storage failures
    }
  }
  lastTimeRecord = false
  if (!bestTime || elapsed < bestTime) {
    bestTime = elapsed
    lastTimeRecord = true
    try {
      localStorage.setItem('tittar-best-time', String(bestTime))
    } catch {
      // ignore storage failures
    }
  }
  // A win on Hard unlocks NIGHTMARE mode and the HEAVY METAL outfit.
  if (difficulty === 'hard' && !hardWin) {
    hardWin = true
    try {
      localStorage.setItem('tittar-hardwin', '1')
    } catch {
      // ignore storage failures
    }
  }
  justUnlocked = unlockedKeys().filter((k) => !beforeKeys.includes(k))
  // Daily Hunt medal and daily history.
  if (runDaily) {
    const today = todayKey()
    const medal = medalFor(elapsed)
    lastMedal = medal
    const prev = dailyMedals[today]
    lastMedalNew = !prev || elapsed < prev.time
    if (lastMedalNew) {
      dailyMedals[today] = { time: elapsed, score, medal: medal ? medal.key : '', diff: difficulty }
      try {
        localStorage.setItem('tittar-daily', JSON.stringify(dailyMedals))
      } catch {
        // ignore storage failures
      }
    }
  }
  // Top 10 score table: ask for initials when the score qualifies.
  lastSavedName = ''
  pendingScore = scores.length < 10 || score > scores[scores.length - 1].score ? { score, time: elapsed, mode: modeLabel(), date: todayKey() } : null
  sfx.win()
  speakTitClip('tit-win', '¡Tortas Cazadas! I Am The Greatest!', 0.62, 1.0, 1)
  hudEl.classList.remove('on')
  app.classList.remove('playing')
  renderWin()
  overlayEl.classList.add('on')
}

// ---------- drawing ----------

function drawGround(ctx: CanvasRenderingContext2D, left: number, top: number, right: number, bottom: number) {
  const backstage = stage === 'backstage'
  ctx.fillStyle = backstage ? '#1c1b27' : '#29242b' // backstage floor or trampled festival field
  ctx.fillRect(left, top, right - left, bottom - top)

  // Grass tufts and pebbles on the festival field, tape marks on the backstage floor.
  // Both are placed by cell hash so they never move.
  const cell = 110
  const gx0 = Math.floor(left / cell)
  const gx1 = Math.floor(right / cell)
  const gy0 = Math.floor(top / cell)
  const gy1 = Math.floor(bottom / cell)
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h = hash2(gx, gy)
      const x = gx * cell + hash2(gx + 7, gy) * cell
      const y = gy * cell + hash2(gx, gy + 11) * cell
      if (backstage) {
        ctx.fillStyle = h < 0.3 ? '#262435' : '#15141f'
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(h * 2.2)
        ctx.fillRect(-16 - h * 10, -3, 32 + h * 20, 6)
        ctx.restore()
      } else if (h < 0.55) {
        ctx.fillStyle = h < 0.28 ? '#2e4034' : '#1d2822'
        ctx.beginPath()
        ctx.ellipse(x, y, 14 + h * 16, 7 + h * 8, h * 3, 0, TAU)
        ctx.fill()
      } else {
        ctx.fillStyle = '#1c2620'
        ctx.beginPath()
        ctx.arc(x, y, 2 + h * 3, 0, TAU)
        ctx.arc(x + 7, y + 4, 1.6 + h * 2, 0, TAU)
        ctx.fill()
      }
    }
  }

  // Roads.
  for (const r of ROAD_RECTS) {
    ctx.fillStyle = backstage ? '#2a2c3c' : '#3a3f49'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }
  ctx.strokeStyle = backstage ? '#55587a' : '#5d626c'
  ctx.lineWidth = 4
  ctx.strokeRect(-6, WORLD_H / 2 - ROAD / 2, WORLD_W + 12, ROAD)
  ctx.strokeRect(WORLD_W / 2 - ROAD / 2, -6, ROAD, WORLD_H + 12)

  // Dashed center lines.
  ctx.strokeStyle = backstage ? 'rgba(255,180,72,0.8)' : 'rgba(232,195,65,0.75)'
  ctx.lineWidth = 6
  ctx.setLineDash([34, 30])
  ctx.beginPath()
  ctx.moveTo(0, WORLD_H / 2)
  ctx.lineTo(WORLD_W, WORLD_H / 2)
  ctx.moveTo(WORLD_W / 2, 0)
  ctx.lineTo(WORLD_W / 2, WORLD_H)
  ctx.stroke()
  ctx.setLineDash([])

  // Plaza at the crossroads.
  const px = WORLD_W / 2
  const py = WORLD_H / 2
  ctx.fillStyle = backstage ? '#463b55' : '#7c6850'
  ctx.beginPath()
  ctx.arc(px, py, PLAZA_R, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = backstage ? '#d9c7ff' : '#d9c39a'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(px, py, PLAZA_R - 8, 0, TAU)
  ctx.stroke()
  ctx.strokeStyle = backstage ? 'rgba(217,199,255,0.35)' : 'rgba(217,195,154,0.35)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(px, py, PLAZA_R * 0.58, 0, TAU)
  ctx.stroke()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const bx = px + Math.cos(a) * (PLAZA_R - 34)
    const by = py + Math.sin(a) * (PLAZA_R - 34)
    ctx.fillStyle = backstage ? (i % 2 ? '#6ed0ff' : '#ff8cc6') : i % 2 ? '#ffcf5e' : '#ff8c5a'
    ctx.beginPath()
    ctx.arc(bx, by, 6, 0, TAU)
    ctx.fill()
  }
}

// ---------- heavy metal festival background ----------

function drawMosher(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, seed: number) {
  const bob = Math.sin(time * 5 + seed * 17) * 2
  const scale = 0.85 + (seed % 0.3)
  ctx.save()
  ctx.translate(x, y + bob * 0.4)
  ctx.scale(scale, scale)
  // raised arms with the devil horns
  ctx.strokeStyle = '#17121c'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  for (const side of [-1, 1]) {
    const lift = 6 + Math.sin(time * 5 + seed * 11 + side) * 4
    ctx.beginPath()
    ctx.moveTo(side * 8, -4)
    ctx.lineTo(side * 13, -19 - lift)
    ctx.stroke()
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(side * 13, -19 - lift)
    ctx.lineTo(side * 15, -26 - lift)
    ctx.moveTo(side * 13, -19 - lift)
    ctx.lineTo(side * 9, -25 - lift)
    ctx.stroke()
    ctx.lineWidth = 4
  }
  // body and head
  ctx.fillStyle = '#17121d'
  ctx.beginPath()
  ctx.ellipse(0, 4, 10, 13, 0, 0, TAU)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, -13, 7, 0, TAU)
  ctx.fill()
  // glowing wristband or glow stick on some fans
  if (seed > 0.55) {
    ctx.fillStyle = seed > 0.78 ? '#ff3b4e' : '#8dff5c'
    ctx.beginPath()
    ctx.arc(13, -22 - (6 + Math.sin(time * 5 + seed * 11 - 1) * 4), 2.2, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

function drawBannerPole(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = '#3c3442'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -64)
  ctx.stroke()
  // hanging black banner with red trim
  const sway = Math.sin(animTime * 1.6 + seed * 9) * 2
  ctx.fillStyle = '#150d12'
  ctx.strokeStyle = '#a8101d'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-2, -62)
  ctx.lineTo(24 + sway, -58)
  ctx.lineTo(22 + sway, -26)
  ctx.lineTo(10 + sway, -32)
  ctx.lineTo(-2, -24)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // tiny horned skull mark on the banner
  ctx.fillStyle = '#ff2d3d'
  ctx.beginPath()
  ctx.arc(10 + sway * 0.5, -47, 4.5, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#ff2d3d'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(7 + sway * 0.5, -50)
  ctx.lineTo(5 + sway * 0.5, -56)
  ctx.moveTo(13 + sway * 0.5, -50)
  ctx.lineTo(15 + sway * 0.5, -56)
  ctx.stroke()
  ctx.restore()
}

function drawSpeakerStack(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#0e0b11'
  ctx.strokeStyle = '#443c4c'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.rect(-22, -18, 44, 36)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#090710'
  ctx.strokeStyle = '#3a3140'
  for (const cx of [-11, 11]) {
    ctx.beginPath()
    ctx.arc(cx, 0, 8, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, 0, 3, 0, TAU)
    ctx.fill()
  }
  // pulsing red amp lights
  const pulse = 0.45 + Math.sin(time * 12) * 0.35
  ctx.fillStyle = `rgba(255,45,61,${pulse.toFixed(2)})`
  ctx.beginPath()
  ctx.arc(-16, -14, 2.2, 0, TAU)
  ctx.arc(16, -14, 2.2, 0, TAU)
  ctx.fill()
  ctx.restore()
}

function drawFestTent(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(2, 4, 38, 9, 0, 0, TAU)
  ctx.fill()
  // striped black and blood red tent
  const w = 64
  const h = 44
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#160d12' : '#7a0d19'
    ctx.beginPath()
    ctx.moveTo(-w / 2 + (w * i) / 4, 0)
    ctx.lineTo(-w / 2 + (w * (i + 1)) / 4, 0)
    ctx.lineTo((w * (i - 1.5)) / 8 + 2, -h)
    ctx.lineTo((w * (i - 0.5)) / 8 + 2, -h)
    ctx.closePath()
    ctx.fill()
  }
  ctx.strokeStyle = '#a8101d'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-w / 2, 0)
  ctx.lineTo(2, -h)
  ctx.lineTo(w / 2, 0)
  ctx.stroke()
  // flag on top
  ctx.fillStyle = '#ff2d3d'
  ctx.beginPath()
  ctx.moveTo(2, -h)
  ctx.lineTo(18, -h - 4)
  ctx.lineTo(2, -h - 10)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawTorch(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, seed: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = '#3a2c22'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -34)
  ctx.stroke()
  const f = Math.sin(time * 9 + seed * 13) * 3
  const glow = ctx.createRadialGradient(0, -40, 2, 0, -40, 46)
  glow.addColorStop(0, 'rgba(255,150,50,0.32)')
  glow.addColorStop(1, 'rgba(255,150,50,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(0, -40, 46, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ff8a2a'
  ctx.beginPath()
  ctx.moveTo(-6, -36)
  ctx.quadraticCurveTo(-8 + f, -48, f * 0.6, -58)
  ctx.quadraticCurveTo(8 + f, -48, 6, -36)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffe04d'
  ctx.beginPath()
  ctx.moveTo(-3, -36)
  ctx.quadraticCurveTo(-2 + f * 0.6, -45, f * 0.4, -50)
  ctx.quadraticCurveTo(4 + f * 0.6, -44, 3, -36)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

// Draws the festival scene on the ground: mosh pit, crowd, banners, tents,
// speaker stacks and torches. It is background art only; it never blocks.
function drawFestival(ctx: CanvasRenderingContext2D, left: number, top: number, right: number, bottom: number, time: number) {
  const px = WORLD_W / 2
  const py = WORLD_H / 2
  // Mosh pit at the main stage: dark floor with big painted lettering.
  if (px + PLAZA_R > left && px - PLAZA_R < right && py + PLAZA_R > top && py - PLAZA_R < bottom) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(px, py, PLAZA_R - 16, 0, TAU)
    ctx.clip()
    ctx.fillStyle = 'rgba(20,10,16,0.35)'
    ctx.fillRect(px - PLAZA_R, py - PLAZA_R, PLAZA_R * 2, PLAZA_R * 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // The festival name follows the top curve of the pit, so every letter fits
    // inside the circle and stays clear of TIT-TAR at the start.
    const arcText = (text: string, radius: number, size: number, color: string) => {
      ctx.font = `900 ${size}px "Arial Black", Impact, sans-serif`
      const widths = [...text].map((ch) => ctx.measureText(ch).width)
      const space = size * 0.34
      const total = widths.reduce((a, b) => a + b, 0) + space * (text.length - 1)
      ctx.fillStyle = color
      ctx.strokeStyle = 'rgba(16,6,10,0.85)'
      ctx.lineWidth = Math.max(3, size * 0.16)
      let s = -total / 2
      for (let i = 0; i < text.length; i++) {
        const w = widths[i]
        const a = (s + w / 2) / radius // angle from the top of the circle
        if (text[i] !== ' ') {
          ctx.save()
          ctx.translate(px + Math.sin(a) * radius, py - Math.cos(a) * radius)
          ctx.rotate(a)
          ctx.strokeText(text[i], 0, 0)
          ctx.fillText(text[i], 0, 0)
          ctx.restore()
        }
        s += w + space
      }
    }
    const backstage = stage === 'backstage'
    arcText(
      backstage ? 'BACKSTAGE BASH' : 'HEAVY METAL FESTIVAL',
      PLAZA_R - 48,
      22,
      backstage ? 'rgba(110,208,255,0.92)' : 'rgba(255,120,60,0.92)',
    )
    ctx.font = '900 28px "Arial Black", Impact, sans-serif'
    ctx.fillStyle = backstage ? 'rgba(255,140,200,0.9)' : 'rgba(255,211,77,0.85)'
    ctx.strokeStyle = 'rgba(16,6,10,0.85)'
    ctx.lineWidth = 4.5
    const lowLabel = backstage ? 'CREW ONLY' : 'MOSH PIT'
    ctx.strokeText(lowLabel, px, py + PLAZA_R * 0.62)
    ctx.fillText(lowLabel, px, py + PLAZA_R * 0.62)
    ctx.restore()
    // crowd moshing around the pit ring (the festival only)
    if (!backstage) {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU
        const r = PLAZA_R + 22
        drawMosher(ctx, px + Math.cos(a) * r, py + Math.sin(a) * r, time, i * 0.137 + 0.2)
      }
    }
  }
  // Props spread over the rest of the barrio by cell hash.
  const cell = 230
  const gx0 = Math.floor(left / cell)
  const gx1 = Math.floor(right / cell)
  const gy0 = Math.floor(top / cell)
  const gy1 = Math.floor(bottom / cell)
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h = hash2(gx * 3 + 5, gy * 7 + 1)
      const x = gx * cell + 34 + hash2(gx + 2, gy + 9) * (cell - 68)
      const y = gy * cell + 34 + hash2(gx + 4, gy + 3) * (cell - 68)
      if (Math.hypot(x - px, y - py) < PLAZA_R + 70) continue
      if (ROAD_RECTS.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)) continue
      if (h < 0.16) {
        // a small group of fans throwing the horns
        for (let i = 0; i < 4; i++) {
          drawMosher(ctx, x + (i - 1.5) * 24 + (hash2(gx + i, gy + 2) - 0.5) * 10, y + (i % 2) * 16, time, h + i * 0.11)
        }
      } else if (h < 0.27) {
        drawBannerPole(ctx, x, y, h)
      } else if (h < 0.37) {
        drawSpeakerStack(ctx, x, y, time)
      } else if (h < 0.47) {
        drawFestTent(ctx, x, y, h)
      } else if (h < 0.55) {
        drawTorch(ctx, x, y, time, h)
      }
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, animTime: number) {
  ctx.save()
  ctx.translate(o.x, o.y)
  if (o.kind === 'tower') {
    // Concert speaker tower: a tall steel truss full of stacked speaker cabinets.
    const accent = TOWER_ACCENTS[o.tone % TOWER_ACCENTS.length]
    const pulse = 0.5 + 0.5 * Math.sin(animTime * 8 + o.x * 0.01)
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    roundRect(ctx, 12, 14, o.w, o.h, 6)
    ctx.fill()
    // steel truss frame
    ctx.fillStyle = '#1b1720'
    ctx.strokeStyle = '#4a4350'
    ctx.lineWidth = 3
    roundRect(ctx, 0, 0, o.w, o.h, 5)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = '#2c2630'
    ctx.lineWidth = 2
    for (let x = 16; x < o.w; x += 16) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, o.h)
      ctx.stroke()
    }
    // top line-array: curved row of hanging speakers
    ctx.fillStyle = '#0d0b12'
    ctx.strokeStyle = '#3d3745'
    ctx.lineWidth = 2
    const cols = Math.max(2, Math.round(o.w / 46))
    const cabW = (o.w - 16) / cols
    for (let c = 0; c < cols; c++) {
      const cx = 8 + cabW * c + cabW / 2
      ctx.beginPath()
      ctx.moveTo(cx - cabW / 2 + 3, 6)
      ctx.lineTo(cx + cabW / 2 - 3, 6)
      ctx.lineTo(cx + cabW / 2 - 6, 24)
      ctx.lineTo(cx - cabW / 2 + 6, 24)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    // stacked cabinets: horn on top, two big woofers below
    const top = 28
    const rows = Math.max(2, Math.round((o.h - top - 8) / 56))
    const rowH = (o.h - top - 8) / rows
    for (let r = 0; r < rows; r++) {
      const ry = top + rowH * r
      for (let c = 0; c < cols; c++) {
        const cx = 8 + cabW * c + cabW / 2
        const cw = cabW - 6
        ctx.fillStyle = '#141019'
        ctx.strokeStyle = '#3a3342'
        ctx.lineWidth = 2
        roundRect(ctx, cx - cw / 2, ry + 2, cw, rowH - 5, 3)
        ctx.fill()
        ctx.stroke()
        // horn
        ctx.fillStyle = '#090710'
        ctx.beginPath()
        ctx.moveTo(cx - cw * 0.32, ry + rowH * 0.14)
        ctx.lineTo(cx + cw * 0.32, ry + rowH * 0.14)
        ctx.lineTo(cx + cw * 0.2, ry + rowH * 0.26)
        ctx.lineTo(cx - cw * 0.2, ry + rowH * 0.26)
        ctx.closePath()
        ctx.fill()
        // woofers
        const wy = ry + rowH * 0.62
        const wr = Math.min(cw * 0.3, rowH * 0.26)
        for (const side of [-1, 1]) {
          const wx = cx + side * cw * 0.22
          ctx.fillStyle = '#0a0810'
          ctx.strokeStyle = '#4d4557'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(wx, wy, wr, 0, TAU)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = '#1e1a26'
          ctx.beginPath()
          ctx.arc(wx, wy, wr * 0.42, 0, TAU)
          ctx.fill()
        }
      }
    }
    // pulsing amp lights down the sides
    ctx.fillStyle = accent
    ctx.shadowColor = accent
    ctx.shadowBlur = 10
    for (let ly = 14; ly < o.h - 8; ly += 26) {
      const on = 0.35 + 0.65 * Math.abs(Math.sin(animTime * 6 + ly * 0.15 + o.y * 0.01))
      ctx.globalAlpha = on
      ctx.beginPath()
      ctx.arc(6, ly, 3, 0, TAU)
      ctx.arc(o.w - 6, ly, 3, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
    // small stencil on the top cabinet
    ctx.fillStyle = `rgba(255,255,255,${(0.5 + pulse * 0.4).toFixed(2)})`
    ctx.font = 'bold 11px Impact, "Arial Black", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('LOUD', o.w / 2, 16)
  } else if (o.kind === 'wall') {
    // Backstage barricade: a steel-framed road case with hazard stripes.
    const vertical = o.h > o.w
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    roundRect(ctx, 8, 10, o.w, o.h, 8)
    ctx.fill()
    ctx.fillStyle = '#15131d'
    ctx.strokeStyle = '#565a7a'
    ctx.lineWidth = 3
    roundRect(ctx, 0, 0, o.w, o.h, 8)
    ctx.fill()
    ctx.stroke()
    ctx.save()
    roundRect(ctx, 6, 6, o.w - 12, o.h - 12, 5)
    ctx.clip()
    ctx.fillStyle = o.tone % 2 ? '#ffd34d' : '#ff9d2e'
    if (vertical) {
      for (let y = -o.w; y < o.h + o.w; y += 26) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(o.w, y + 18)
        ctx.lineTo(o.w, y + 30)
        ctx.lineTo(0, y + 12)
        ctx.closePath()
        ctx.fill()
      }
    } else {
      for (let x = -o.h; x < o.w + o.h; x += 26) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x + 12, 0)
        ctx.lineTo(x + 30, o.h)
        ctx.lineTo(x + 18, o.h)
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.fillStyle = 'rgba(12,10,18,0.45)'
    ctx.fillRect(0, 0, o.w, o.h)
    ctx.restore()
    ctx.fillStyle = '#3a3550'
    ctx.fillRect(0, 0, o.w, 10)
    ctx.fillRect(0, o.h - 10, o.w, 10)
    ctx.fillStyle = '#c9cbe0'
    for (const [cx2, cy2] of [[3, 3], [o.w - 9, 3], [3, o.h - 9], [o.w - 9, o.h - 9]]) {
      ctx.fillRect(cx2, cy2, 6, 6)
    }
    ctx.save()
    ctx.translate(o.w / 2, o.h / 2)
    if (vertical) ctx.rotate(-Math.PI / 2)
    ctx.font = '900 15px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#141018'
    ctx.strokeText('STAGE', 0, 0)
    ctx.fillStyle = '#ffe9a8'
    ctx.fillText('STAGE', 0, 0)
    ctx.restore()
  } else if (o.kind === 'car') {
    const color = CAR_TONES[o.tone % CAR_TONES.length]
    const vertical = o.h > o.w
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    roundRect(ctx, 6, 8, o.w, o.h, 14)
    ctx.fill()
    ctx.fillStyle = color
    ctx.strokeStyle = '#15131a'
    ctx.lineWidth = 3
    roundRect(ctx, 0, 0, o.w, o.h, 14)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#a9d6e8'
    if (vertical) {
      roundRect(ctx, 8, o.h * 0.24, o.w - 16, o.h * 0.2, 6)
      ctx.fill()
      roundRect(ctx, 8, o.h * 0.56, o.w - 16, o.h * 0.18, 6)
      ctx.fill()
    } else {
      roundRect(ctx, o.w * 0.24, 8, o.w * 0.2, o.h - 16, 6)
      ctx.fill()
      roundRect(ctx, o.w * 0.56, 8, o.w * 0.18, o.h - 16, 6)
      ctx.fill()
    }
    ctx.fillStyle = '#ffe9a8'
    const lights: [number, number][] = vertical
      ? [
          [o.w * 0.2, 5],
          [o.w * 0.8, 5],
          [o.w * 0.2, o.h - 5],
          [o.w * 0.8, o.h - 5],
        ]
      : [
          [5, o.h * 0.22],
          [5, o.h * 0.78],
          [o.w - 5, o.h * 0.22],
          [o.w - 5, o.h * 0.78],
        ]
    for (const [lx, ly] of lights) {
      ctx.beginPath()
      ctx.arc(lx, ly, 3, 0, TAU)
      ctx.fill()
    }
  } else {
    // Tree / nopal
    const cx = o.w / 2
    const cy = o.h / 2
    const greens = ['#2e6b3f', '#3f8a4c', '#57a55b']
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.beginPath()
    ctx.ellipse(cx + 6, cy + 9, 28, 20, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#5a3a1e'
    ctx.beginPath()
    ctx.arc(cx, cy, 19, 0, TAU)
    ctx.fill()
    const blobs: [number, number, number][] = [
      [cx - 10, cy - 8, 17],
      [cx + 11, cy - 5, 16],
      [cx, cy + 9, 16],
      [cx + 2, cy - 14, 14],
    ]
    blobs.forEach(([bx, by, br], i) => {
      ctx.fillStyle = greens[(o.tone + i) % greens.length]
      ctx.beginPath()
      ctx.arc(bx, by, br, 0, TAU)
      ctx.fill()
    })
    ctx.strokeStyle = '#173a22'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(cx, cy, 25, 0, TAU)
    ctx.stroke()
  }
  ctx.restore()
}

function drawItems(ctx: CanvasRenderingContext2D, time: number) {
  for (const it of items) {
    if (it.taken) continue
    const bob = Math.sin(time * 3 + it.phase) * 5
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 + it.phase)
    ctx.save()
    // ground ring
    ctx.strokeStyle = it.kind === 'cheetos' ? `rgba(255,150,40,${0.35 + pulse * 0.35})` : `rgba(110,175,255,${0.35 + pulse * 0.35})`
    ctx.lineWidth = 3
    ctx.setLineDash([8, 7])
    ctx.beginPath()
    ctx.ellipse(it.x, it.y + 22, 30 + pulse * 4, 12, 0, 0, TAU)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.shadowColor = it.kind === 'cheetos' ? '#ff8a1e' : '#ff5a3c'
    ctx.shadowBlur = 28
    if (it.kind === 'cheetos') {
      ctx.drawImage(images.cheetos, it.x - 27, it.y - 46 + bob, 54, 54)
    } else {
      ctx.drawImage(images.michelada, it.x - 18, it.y - 46 + bob, 36, 72)
    }
    ctx.restore()
  }
}

function drawSnackIcon(ctx: CanvasRenderingContext2D, kind: ItemKind, x: number, y: number, alpha: number) {
  ctx.save()
  ctx.globalAlpha = alpha
  if (kind === 'cheetos') ctx.drawImage(images.cheetos, x - 14, y - 15, 28, 28)
  else ctx.drawImage(images.michelada, x - 7, y - 16, 14, 32)
  ctx.restore()
}

function drawTortas(ctx: CanvasRenderingContext2D, time: number) {
  for (const t of tortas) {
    if (!t.discovered) {
      // Radar ping: a pulsing ring shows where a hidden Torta stands.
      if (!t.caught && radarT > 0) {
        const p = 0.5 + 0.5 * Math.sin(time * 8)
        ctx.save()
        ctx.strokeStyle = `rgba(180,140,255,${(0.45 + p * 0.45).toFixed(2)})`
        ctx.lineWidth = 4
        ctx.setLineDash([10, 8])
        ctx.beginPath()
        ctx.arc(t.x, t.y, 46 + p * 14, 0, TAU)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = '#b48cff'
        ctx.beginPath()
        ctx.arc(t.x, t.y - 8, 12 + p * 4, 0, TAU)
        ctx.fill()
        ctx.restore()
      }
      continue
    }
    const hop = !t.caught && t.excitedT > 0 ? Math.abs(Math.sin(time * 11 + t.id * 1.3)) * 14 : 0
    const bob = (t.caught ? Math.sin(time * 6 + t.id) * 3 : Math.sin(time * 2.4 + t.id * 1.7) * 3) - hop
    const king = t.king
    const pounder = t.pounder
    const w = king ? 104 : 64
    const h = king ? 158 : 116
    const frame = t.color
    const x = t.x - w / 2
    const y = t.y - h / 2 + bob - 14
    ctx.save()
    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.beginPath()
    ctx.ellipse(t.x, t.y + (king ? 62 : 40), king ? 50 : 34, king ? 20 : 14, 0, 0, TAU)
    ctx.fill()
    // glow frame
    ctx.shadowColor = t.caught ? '#ffd34d' : t.color
    ctx.shadowBlur = king ? 42 : 30
    roundRect(ctx, x, y, w, h, 16)
    ctx.fillStyle = frame
    ctx.fill()
    ctx.restore()

    ctx.save()
    roundRect(ctx, x, y, w, h, 16)
    ctx.clip()
    ctx.drawImage(images[t.img], x, y, w, h)
    ctx.restore()

    ctx.save()
    ctx.lineWidth = king ? 7 : 5
    ctx.strokeStyle = frame
    roundRect(ctx, x, y, w, h, 16)
    ctx.stroke()
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    roundRect(ctx, x + 3.5, y + 3.5, w - 7, h - 7, 12)
    ctx.stroke()
    ctx.restore()

    // A little bow in her color, so the 5 classic Tortas look different.
    if (!king && !pounder) {
      ctx.save()
      const bx = x + 9
      const by = y + 9
      ctx.fillStyle = t.color
      ctx.strokeStyle = 'rgba(20,8,20,0.85)'
      ctx.lineWidth = 2
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(bx, by)
        ctx.lineTo(bx + side * 12, by - 7)
        ctx.lineTo(bx + side * 12, by + 7)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(bx, by, 4, 0, TAU)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }

    // KING TORTA's crown
    if (king) {
      ctx.save()
      const cx = t.x
      const cy = y - 8
      ctx.fillStyle = '#ffd34d'
      ctx.strokeStyle = '#7a4a08'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(cx - 26, cy)
      ctx.lineTo(cx - 30, cy - 24)
      ctx.lineTo(cx - 13, cy - 11)
      ctx.lineTo(cx, cy - 30)
      ctx.lineTo(cx + 13, cy - 11)
      ctx.lineTo(cx + 30, cy - 24)
      ctx.lineTo(cx + 26, cy)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }

    // name tag
    ctx.save()
    ctx.font = king ? '900 17px "Arial Black", Impact, sans-serif' : '900 15px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(20,8,20,0.9)'
    ctx.fillStyle = t.caught ? '#ffd34d' : t.color
    const nameY = king ? t.y + h / 2 + 18 : t.y + 62
    ctx.strokeText(t.name, t.x, nameY)
    ctx.fillText(t.name, t.x, nameY)

    if (t.caught) {
      ctx.font = '900 17px "Arial Black", Impact, sans-serif'
      ctx.fillStyle = '#ffd34d'
      ctx.strokeText('¡CAZADA!', t.x, y - 12)
      ctx.fillText('¡CAZADA!', t.x, y - 12)
    } else {
      // what she wants: bright = in the bag, dim = still missing
      const iy = y - (king ? 48 : 20)
      drawSnackIcon(ctx, 'cheetos', t.x - 18, iy, inv.cheetos > 0 ? 1 : 0.35)
      drawSnackIcon(ctx, 'michelada', t.x + 18, iy, inv.michelada > 0 ? 1 : 0.35)
    }

    // speech bubble (wraps long taunts onto more lines)
    if (t.bubbleT > 0 && !t.caught) {
      const maxW = king ? 236 : 196
      ctx.font = king ? 'bold 15px "Trebuchet MS", sans-serif' : 'bold 14px "Trebuchet MS", sans-serif'
      ctx.textAlign = 'center'
      const lines: string[] = []
      let cur = ''
      for (const word of t.bubble.split(' ')) {
        const test = cur ? `${cur} ${word}` : word
        if (cur && ctx.measureText(test).width > maxW) {
          lines.push(cur)
          cur = word
        } else {
          cur = test
        }
      }
      if (cur) lines.push(cur)
      let tw = 0
      for (const line of lines) tw = Math.max(tw, ctx.measureText(line).width)
      const lh = 17
      const bw = tw + 24
      const bh = lines.length * lh + 12
      const bx = t.x - bw / 2
      const tipY = y - (king ? 62 : 42)
      const by = tipY - bh - 2
      ctx.fillStyle = '#fff6ea'
      ctx.strokeStyle = '#2b1320'
      ctx.lineWidth = 3
      roundRect(ctx, bx, by, bw, bh, 12)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(t.x - 9, by + bh - 1)
      ctx.lineTo(t.x, tipY + 8)
      ctx.lineTo(t.x + 9, by + bh - 1)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#3a1420'
      lines.forEach((line, i) => ctx.fillText(line, t.x, by + 19 + i * lh))
    }
    ctx.restore()
  }
}

function drawTaco(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot + Math.PI / 2)
  ctx.scale(s, s)
  // shell
  ctx.fillStyle = '#f7b733'
  ctx.strokeStyle = '#8a5416'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 2, 13, 0, Math.PI)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#ffe08a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 4, 8, 0.3, Math.PI - 0.3)
  ctx.stroke()
  // filling
  ctx.fillStyle = '#7a3f1d'
  ctx.beginPath()
  ctx.ellipse(-5, -2, 5.5, 3.6, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#d9382b'
  ctx.beginPath()
  ctx.ellipse(4, -3, 4, 3, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#5eb130'
  ctx.beginPath()
  ctx.ellipse(-1, 1, 6.5, 2.6, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ffe066'
  ctx.beginPath()
  ctx.arc(8, 1, 1.8, 0, TAU)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(-9, 2, 1.5, 0, TAU)
  ctx.fill()
  ctx.restore()
}

function drawBacon(ctx: CanvasRenderingContext2D, b: Bacon) {
  const w = 108
  const h = (w * images.bacon.height) / images.bacon.width
  ctx.save()
  ctx.translate(b.x, b.y)
  // soft warm glow so it can be seen in the dark
  const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 72)
  glow.addColorStop(0, 'rgba(255,140,70,0.26)')
  glow.addColorStop(1, 'rgba(255,140,70,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(0, 0, 72, 0, TAU)
  ctx.fill()
  ctx.rotate(b.angle)
  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(5, 8, w * 0.46, h * 0.42, 0, 0, TAU)
  ctx.fill()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(images.bacon, -w / 2, -h / 2, w, h)
  ctx.restore()
}

function drawBarn(ctx: CanvasRenderingContext2D, b: Rect, time: number) {
  const cx = b.x + b.w / 2
  const wallTop = b.y + 76
  const wallH = b.h - 76
  const pulse = 0.75 + Math.sin(time * 3.2) * 0.25
  ctx.save()
  // dead-earth patch under the barn
  ctx.fillStyle = 'rgba(12,7,12,0.6)'
  ctx.beginPath()
  ctx.ellipse(cx, b.y + b.h + 2, b.w * 0.6, 30, 0, 0, TAU)
  ctx.fill()
  // charred plank walls
  ctx.fillStyle = '#1a1216'
  ctx.fillRect(b.x, wallTop, b.w, wallH)
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'
  ctx.lineWidth = 2
  for (let x = b.x + 20; x < b.x + b.w; x += 24) {
    ctx.beginPath()
    ctx.moveTo(x, wallTop)
    ctx.lineTo(x, b.y + b.h)
    ctx.stroke()
  }
  // blood-red frame
  ctx.strokeStyle = '#7d0f1b'
  ctx.lineWidth = 6
  ctx.strokeRect(b.x + 3, wallTop + 3, b.w - 6, wallH - 6)
  // gambrel roof: black with a red edge
  ctx.fillStyle = '#221016'
  ctx.beginPath()
  ctx.moveTo(b.x - 16, wallTop + 4)
  ctx.lineTo(b.x + b.w * 0.17, b.y)
  ctx.lineTo(b.x + b.w * 0.83, b.y)
  ctx.lineTo(b.x + b.w + 16, wallTop + 4)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#b3121f'
  ctx.lineWidth = 4
  ctx.stroke()
  // roof ribs
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 2
  for (let i = 1; i < 7; i++) {
    const rx = b.x + (b.w * i) / 7
    ctx.beginPath()
    ctx.moveTo(rx, wallTop + 4)
    ctx.lineTo(cx + (rx - cx) * 0.5, b.y)
    ctx.stroke()
  }
  // iron spikes along the roof ridge
  ctx.fillStyle = '#0c090b'
  ctx.strokeStyle = '#b3121f'
  ctx.lineWidth = 1.5
  const sp0 = b.x + b.w * 0.24
  const sp1 = b.x + b.w * 0.76
  for (let i = 0; i < 7; i++) {
    const sx = sp0 + ((sp1 - sp0) * i) / 6
    ctx.beginPath()
    ctx.moveTo(sx - 6, b.y + 1)
    ctx.lineTo(sx, b.y - 16)
    ctx.lineTo(sx + 6, b.y + 1)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  // pentagram in the gable
  const py = b.y + 42
  const pr = 19
  ctx.save()
  ctx.strokeStyle = `rgba(255,36,54,${pulse.toFixed(2)})`
  ctx.shadowColor = '#ff2436'
  ctx.shadowBlur = 14
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, py, pr, 0, TAU)
  ctx.stroke()
  ctx.beginPath()
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5
    const px = cx + Math.cos(a) * pr
    const pyy = py + Math.sin(a) * pr
    if (i === 0) ctx.moveTo(px, pyy)
    else ctx.lineTo(px, pyy)
  }
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
  // blood drips under the roof edge
  ctx.fillStyle = '#8b0f1c'
  for (const dx of [0.12, 0.3, 0.46, 0.62, 0.84]) {
    const x = b.x + b.w * dx
    const len = 8 + ((Math.sin(time * 1.3 + dx * 40) + 1) / 2) * 12
    ctx.fillRect(x, wallTop + 6, 4, len)
    ctx.beginPath()
    ctx.arc(x + 2, wallTop + 6 + len, 3.4, 0, TAU)
    ctx.fill()
  }
  // glowing red windows either side of the door
  for (const side of [0, 1]) {
    const wx = side === 0 ? b.x + 16 : b.x + b.w - 52
    const wy = wallTop + 62
    ctx.save()
    ctx.shadowColor = '#ff2a1c'
    ctx.shadowBlur = 16
    ctx.fillStyle = `rgba(255,42,28,${(0.6 + pulse * 0.4).toFixed(2)})`
    ctx.fillRect(wx, wy, 36, 44)
    ctx.restore()
    ctx.strokeStyle = '#0c090b'
    ctx.lineWidth = 4
    ctx.strokeRect(wx, wy, 36, 44)
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(wx + 18, wy)
    ctx.lineTo(wx + 18, wy + 44)
    ctx.moveTo(wx, wy + 22)
    ctx.lineTo(wx + 36, wy + 22)
    ctx.stroke()
  }
  // double barn doors with bright red X braces and iron studs
  const dw = 100
  const dh = wallH - 52
  const dx0 = cx - dw / 2
  const dy0 = wallTop + 48
  ctx.fillStyle = '#120a0e'
  ctx.fillRect(dx0, dy0, dw, dh)
  ctx.strokeStyle = '#8b0f1c'
  ctx.lineWidth = 5
  ctx.strokeRect(dx0 + 2.5, dy0 + 2.5, dw - 5, dh - 5)
  ctx.strokeStyle = '#c01423'
  ctx.lineWidth = 5
  for (const half of [0, 1]) {
    const hx = dx0 + half * (dw / 2)
    ctx.beginPath()
    ctx.moveTo(hx + 6, dy0 + 8)
    ctx.lineTo(hx + dw / 2 - 6, dy0 + dh - 8)
    ctx.moveTo(hx + dw / 2 - 6, dy0 + 8)
    ctx.lineTo(hx + 6, dy0 + dh - 8)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(cx, dy0 + 4)
  ctx.lineTo(cx, dy0 + dh - 4)
  ctx.stroke()
  ctx.fillStyle = '#d8d0c8'
  for (let i = 0; i < 4; i++) {
    for (const sx of [dx0 + 8, dx0 + dw - 8]) {
      ctx.beginPath()
      ctx.arc(sx, dy0 + 14 + i * ((dh - 28) / 3), 3, 0, TAU)
      ctx.fill()
    }
  }
  // marquee sign: THE CL@W OF DE@TH B@RN
  const sgx = b.x + 12
  const sgy = wallTop + 8
  const sgw = b.w - 24
  const sgh = 32
  ctx.fillStyle = '#08060a'
  ctx.fillRect(sgx, sgy, sgw, sgh)
  ctx.strokeStyle = '#b3121f'
  ctx.lineWidth = 2.5
  ctx.strokeRect(sgx + 1.25, sgy + 1.25, sgw - 2.5, sgh - 2.5)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 26px "Arial Black", Impact, sans-serif'
  const label = 'THE CL@W OF DE@TH B@RN'
  const tw = ctx.measureText(label).width
  const k = Math.min(1, (sgw - 16) / tw)
  ctx.translate(cx, sgy + sgh / 2 + 1)
  ctx.scale(k, k)
  ctx.lineWidth = 5
  ctx.strokeStyle = '#1a0006'
  ctx.strokeText(label, 0, 0)
  ctx.fillStyle = `rgba(255,45,61,${(0.8 + pulse * 0.2).toFixed(2)})`
  ctx.fillText(label, 0, 0)
  ctx.restore()
  ctx.restore()
}

// Chanclas (sandals) thrown by the classic Tortas.
function drawChanclas(ctx: CanvasRenderingContext2D) {
  for (const c of chanclas) {
    ctx.save()
    ctx.translate(c.x, c.y)
    ctx.rotate(c.rot)
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.beginPath()
    ctx.ellipse(3, 5, 16, 8, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#f2c14e'
    ctx.strokeStyle = '#5a3410'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.ellipse(0, 0, 17, 9, 0, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = '#d9382b'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(-6, -8)
    ctx.lineTo(2, 0)
    ctx.lineTo(8, -7)
    ctx.stroke()
    ctx.restore()
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D) {
  const p = player
  const img = images.titTar
  const fit = activeOutfit()
  // The whole photo is the sprite, top to bottom, in a sticker frame.
  const h = 152
  const w = h * (img.width / img.height)
  const bob = p.moving ? Math.abs(Math.sin(p.walk * 9)) * 5 : Math.sin(animTime * 2) * 1.5
  const tilt = p.moving ? Math.sin(p.walk * 9) * 0.03 : 0
  const feetY = p.y + 30
  ctx.save()
  // shadow on the ground
  ctx.fillStyle = 'rgba(0,0,0,0.42)'
  ctx.beginPath()
  ctx.ellipse(p.x, feetY - 4, w * 0.5, 14, 0, 0, TAU)
  ctx.fill()
  // sticker + photo; flips left or right to face the aim
  const faceLeft = Math.cos(p.aim) < 0
  ctx.translate(p.x, feetY - bob)
  ctx.rotate(tilt)
  ctx.scale(faceLeft ? -1 : 1, 1)
  const x0 = -w / 2
  const y0 = -h
  roundRect(ctx, x0 - 6, y0 - 6, w + 12, h + 12, 22)
  ctx.fillStyle = fit.frame
  ctx.shadowColor = fit.glow
  ctx.shadowBlur = fit.id === 'classic' ? 0 : 24
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.lineWidth = 3.5
  ctx.strokeStyle = fit.edge
  ctx.stroke()
  ctx.save()
  roundRect(ctx, x0, y0, w, h, 17)
  ctx.clip()
  ctx.drawImage(img, x0, y0, w, h)
  ctx.restore()
  ctx.restore()
  // taco launcher held out in the aim direction
  const ax = Math.cos(p.aim)
  const ay = Math.sin(p.aim)
  drawTaco(ctx, p.x + ax * 54, p.y - 14 + ay * 46, 1.6, p.aim)
  // Shield from a caught Torta: a glowing blue ring.
  if (shieldT > 0) {
    ctx.save()
    ctx.strokeStyle = `rgba(110,208,255,${(0.5 + 0.35 * Math.sin(animTime * 8)).toFixed(2)})`
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(p.x, p.y - 24, 62 + Math.sin(animTime * 6) * 4, 0, TAU)
    ctx.stroke()
    ctx.restore()
  }
}

function drawParticles(ctx: CanvasRenderingContext2D) {
  for (const p of particles) {
    const a = clamp(p.life / p.max, 0, 1)
    ctx.save()
    ctx.globalAlpha = Math.min(1, a * 1.6)
    if (p.heart) {
      ctx.fillStyle = p.color
      ctx.font = `900 ${p.size}px "Trebuchet MS", sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText('♥', p.x, p.y)
    } else {
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
}

function drawTexts(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.font = '900 19px "Arial Black", Impact, sans-serif'
  for (const t of texts) {
    const a = clamp(t.life / t.max, 0, 1)
    ctx.globalAlpha = Math.min(1, a * 1.8)
    ctx.lineWidth = 5
    ctx.strokeStyle = 'rgba(20,8,20,0.9)'
    ctx.strokeText(t.text, t.x, t.y)
    ctx.fillStyle = t.color
    ctx.fillText(t.text, t.x, t.y)
  }
  ctx.restore()
}

function drawLighting(ctx: CanvasRenderingContext2D, left: number, top: number, right: number, bottom: number) {
  const g = ctx.createRadialGradient(player.x, player.y, 50, player.x, player.y, 860)
  g.addColorStop(0, 'rgba(8,6,18,0)')
  g.addColorStop(0.36, 'rgba(8,6,18,0.04)')
  g.addColorStop(0.6, 'rgba(8,6,18,0.44)')
  g.addColorStop(0.84, 'rgba(8,6,18,0.84)')
  g.addColorStop(1, 'rgba(8,6,18,0.92)')
  ctx.fillStyle = g
  ctx.fillRect(left, top, right - left, bottom - top)

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const w = ctx.createRadialGradient(player.x, player.y, 10, player.x, player.y, 320)
  w.addColorStop(0, 'rgba(255,190,110,0.13)')
  w.addColorStop(1, 'rgba(255,190,110,0)')
  ctx.fillStyle = w
  ctx.fillRect(player.x - 320, player.y - 320, 640, 640)
  // pulsing red glow around each THE CL@W OF DE@TH B@RN
  const br = 340
  const pv = 0.15 + Math.sin(animTime * 3.2) * 0.05
  for (const b of barns) {
    const bx = b.x + b.w / 2
    const by = b.y + b.h * 0.55
    if (bx + br < left || bx - br > right || by + br < top || by - br > bottom) continue
    const bg = ctx.createRadialGradient(bx, by, 20, bx, by, br)
    bg.addColorStop(0, `rgba(255,30,50,${pv.toFixed(3)})`)
    bg.addColorStop(1, 'rgba(255,30,50,0)')
    ctx.fillStyle = bg
    ctx.fillRect(bx - br, by - br, br * 2, br * 2)
  }
  ctx.restore()
}

function drawEdgeMarkers(ctx: CanvasRenderingContext2D) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  if (phase !== 'playing') return
  for (const t of tortas) {
    if (t.caught || (!t.discovered && radarT <= 0)) continue
    const sx = (t.x - cam.x) * view.zoom + view.w / 2
    const sy = (t.y - cam.y) * view.zoom + view.h / 2
    const m = 46
    if (sx > m && sx < view.w - m && sy > 92 && sy < view.h - m) continue
    const cx = clamp(sx, m, view.w - m)
    const cy = clamp(sy, 100, view.h - m)
    const ang = Math.atan2(sy - view.h / 2, sx - view.w / 2)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(ang)
    ctx.fillStyle = t.color
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(42, 0)
    ctx.lineTo(24, -12)
    ctx.lineTo(24, 12)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, 21, 0, TAU)
    ctx.fillStyle = '#ffe9a8'
    ctx.fill()
    ctx.clip()
    const img = images[t.img]
    const side = Math.min(img.width, img.height * 0.6)
    ctx.drawImage(img, (img.width - side) / 2, img.height * 0.03, side, side, cx - 21, cy - 21, 42, 42)
    ctx.restore()
    ctx.lineWidth = 3
    ctx.strokeStyle = t.color
    ctx.beginPath()
    ctx.arc(cx, cy, 21, 0, TAU)
    ctx.stroke()

    const dist = Math.round(Math.hypot(t.x - player.x, t.y - player.y) / 10)
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillText(`${dist}m`, cx + 1, cy + 37)
    ctx.fillStyle = '#ffe3f1'
    ctx.fillText(`${dist}m`, cx, cy + 36)
  }
}

// ---------- DOM ----------

const app = document.getElementById('app')!
app.innerHTML = `
  <canvas id="game"></canvas>
  <div id="hud">
    <div class="brand"><span class="brand-main">TIT-TAR</span><span class="brand-sub">THE TORTA HUNTER</span></div>
    <div class="stats">
      <div class="stat" id="stat-cheetos" title="Flamin' Hot Cheetos in the bag"><img src="/images/cheetos.png" alt="" /><span><b id="v-cheetos">0</b><i>Cheetos</i></span></div>
      <div class="stat drink" id="stat-michelada" title="Micheladas in the bag"><img src="/images/michelada.png" alt="" /><span><b id="v-michelada">0</b><i>Michelada</i></span></div>
      <div class="stat" id="stat-tortas" title="Tortas caught"><img src="/images/torta-1.webp" alt="" style="height:32px;width:24px;object-fit:cover;object-position:50% 15%;border-radius:6px" /><span><b id="v-tortas">0/2</b><i>Tortas</i></span></div>
      <div class="stat" id="stat-time" title="Time on the hunt"><span><b id="v-time">0:00</b><i>Time</i></span></div>
      <div class="stat combo" id="stat-combo" title="Catch Tortas fast to build a combo"><span><b id="v-combo">x2</b><i>Combo</i></span></div>
    </div>
    <div class="hud-btns">
      <button id="pause" title="Pause (P)" aria-label="Pause">⏸</button>
      <button id="full" title="Full screen (F)" aria-label="Full screen">⛶</button>
      <button id="mute" title="Mute (M)" aria-label="Mute">🔊</button>
    </div>
  </div>
  <div id="powers"></div>
  <button id="fire" type="button" aria-label="Hold to shoot tacos">🌮 FIRE</button>
  <div id="overlay"></div>
  <div id="rotate-hint">↻ TURN YOUR PHONE SIDEWAYS FOR THE FULL VIEW</div>
`
const canvas = document.getElementById('game') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const hudEl = document.getElementById('hud')!
const overlayEl = document.getElementById('overlay')!
const muteBtn = document.getElementById('mute') as HTMLButtonElement
const fullBtn = document.getElementById('full') as HTMLButtonElement
const pauseBtn = document.getElementById('pause') as HTMLButtonElement
const fireBtn = document.getElementById('fire') as HTMLButtonElement
const powersEl = document.getElementById('powers')!
const comboStatEl = document.getElementById('stat-combo')!
const comboValEl = document.getElementById('v-combo')!
const valEls = {
  cheetos: document.getElementById('v-cheetos')!,
  michelada: document.getElementById('v-michelada')!,
  tortas: document.getElementById('v-tortas')!,
  time: document.getElementById('v-time')!,
}
const lastHud = { cheetos: -1, michelada: -1, tortas: -1, time: '', combo: -1, powers: '-' }

function bumpStat(kind: ItemKind | 'tortas' | 'tortaHit') {
  if (kind === 'tortaHit') {
    const el = document.getElementById('stat-tortas')
    if (el) {
      el.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
        { duration: 240 },
      )
    }
    return
  }
  const el = document.getElementById(`stat-${kind}`)
  if (!el) return
  el.classList.remove('bump')
  void el.offsetWidth
  el.classList.add('bump')
}

function updateCamera() {
  const halfW = view.w / (2 * view.zoom)
  const halfH = view.h / (2 * view.zoom)
  cam.x = halfW * 2 >= WORLD_W ? WORLD_W / 2 : clamp(player.x, halfW, WORLD_W - halfW)
  cam.y = halfH * 2 >= WORLD_H ? WORLD_H / 2 : clamp(player.y, halfH, WORLD_H - halfH)
}

function updateHud() {
  if (lastHud.cheetos !== inv.cheetos) {
    lastHud.cheetos = inv.cheetos
    valEls.cheetos.textContent = String(inv.cheetos)
  }
  if (lastHud.michelada !== inv.michelada) {
    lastHud.michelada = inv.michelada
    valEls.michelada.textContent = String(inv.michelada)
  }
  if (lastHud.tortas !== caughtCount) {
    lastHud.tortas = caughtCount
    valEls.tortas.textContent = `${caughtCount}/${tortas.length || 2}`
  }
  const timeStr = formatTime(elapsed)
  if (lastHud.time !== timeStr) {
    lastHud.time = timeStr
    valEls.time.textContent = timeStr
  }
  // Combo counter: shown from x2 up, with the multiplier capped at COMBO_MAX.
  const comboShown = combo >= 2 ? Math.min(combo, COMBO_MAX) : 0
  if (lastHud.combo !== comboShown) {
    lastHud.combo = comboShown
    comboStatEl.classList.toggle('on', comboShown > 0)
    if (comboShown > 0) comboValEl.textContent = `x${comboShown}`
  }
  // Active power-up chips with the seconds left.
  const chips: string[] = []
  if (spicyT > 0) chips.push(`<span class="pw spicy">🌶 TRIPLE ${Math.ceil(spicyT)}s</span>`)
  if (boostT > 0) chips.push(`<span class="pw boost">⚡ SPEED ${Math.ceil(boostT)}s</span>`)
  if (shieldT > 0) chips.push(`<span class="pw shield">🛡 SHIELD ${Math.ceil(shieldT)}s</span>`)
  if (radarT > 0) chips.push(`<span class="pw radar">📡 RADAR ${Math.ceil(radarT)}s</span>`)
  const powerHtml = phase === 'playing' ? chips.join('') : ''
  if (lastHud.powers !== powerHtml) {
    lastHud.powers = powerHtml
    powersEl.innerHTML = powerHtml
  }
}

function renderTitle() {
  const D = DIFFICULTY[difficulty]
  const diffs: Difficulty[] = ['relaxed', 'normal', 'hard']
  if (hardWin) diffs.push('nightmare')
  const todayMedal = dailyMedals[todayKey()]?.medal
  const outfitBtns = OUTFITS.map((o) => {
    const ok = outfitUnlocked(o.id)
    const on = outfitId === o.id
    const tip = ok ? o.name : `Locked: ${o.hard ? 'win on Hard' : `reach ${o.need} best score`}`
    return `<button type="button" class="mode-btn outfit${on ? ' on' : ''}${ok ? '' : ' locked'}" data-outfit="${o.id}" aria-pressed="${on}" title="${tip}"${ok ? '' : ' disabled'}><span class="sw" style="background:${o.frame}"></span>${ok ? o.name : `🔒 ${o.name}`}</button>`
  }).join('')
  overlayEl.innerHTML = `
    <div class="card title-card">
      <div class="hero">
        <div class="pick sm"><img src="/images/torta-1.webp" alt="Torta 1" /></div>
        <div class="pick sm"><img src="/images/torta-2.png" alt="Torta 2" /></div>
        <div class="pick big"><img src="/images/tit-tar.jpg" alt="TIT-TAR" /></div>
        <div class="pick sm king"><img src="/images/king-torta.webp" alt="King Torta" /></div>
        <div class="pick sm pounder"><img src="/images/torta-pounder.webp" alt="Torta Pounder" /></div>
      </div>
      <h1><span>TIT-TAR</span><small>THE TORTA HUNTER</small></h1>
      <p class="lede">${TORTA_DEFS.length} <b class="pink">TORTAS</b> are hiding in the concert festival. Find the <b>Flaming Hot Cheetos</b> and the <b>Micheladas</b>, shoot them with <b>Tacos</b> to grab them, then hit each <b class="pink">TORTA</b> with a taco to win her over.</p>
      <div class="how">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows: move</div>
        <div><kbd>Mouse</kbd> aim &nbsp;·&nbsp; <kbd>Click</kbd> or <kbd>Space</kbd>: shoot tacos</div>
        <div><kbd>M</kbd> mute &nbsp;·&nbsp; <kbd>F</kbd> full screen &nbsp;·&nbsp; <kbd>P</kbd> or <kbd>Esc</kbd> pause</div>
        <div><b class="warn">Hurry:</b> a snack every ${D.huntLimit} seconds, or TIT-TAR strokes out for ${D.strokeTime} seconds (no tacos). The last ${LOW_WARN_TIME} seconds beep and flash.</div>
        <div><b class="warn">Modes:</b> Relaxed is calmer, Hard is meaner${hardWin ? ', Nightmare is brutal' : ' (Nightmare unlocks after a Hard win)'}. Daily Hunt plays today's map for everyone: ${medalHint()}. Torta Rush wakes every Torta and halves your snack timer.</div>
        <div><b class="warn">Power-ups:</b> Cheetos give a spicy triple taco, Michelada gives a speed boost, and every snack sends a radar ping. Catching a Torta gives a short shield and speed.</div>
        <div><b class="warn">Combo &amp; scores:</b> catch Tortas within ${COMBO_WINDOW} seconds for a combo up to x${COMBO_MAX}. King +${KING_BONUS}, Pounder +${POUNDER_BONUS}, no-stroke run +${NO_STROKE_BONUS}. Top 10 scores are saved on this device.</div>
        <div><b class="warn">Chanclas:</b> classic Tortas throw a chancla when you get close. It slows TIT-TAR and blocks tacos for a second.</div>
        <div><b class="warn">Metal fest:</b> the barrio is one big heavy metal festival, with blast beats, cymbals and guitar riffs while you hunt. <kbd>M</kbd> mutes everything.</div>
        <div><b class="warn">Bacon:</b> touch a moving bacon slice and TIT-TAR strokes out at once. Dodge them, or shoot them!</div>
        <div><b class="warn">KING TORTA:</b> the starving King Torta says "${KING_LINE}". Get close and she gives TIT-TAR a massive heart attack for ${D.kingStroke} seconds! Keep your distance and shoot her with a taco.</div>
        <div><b class="warn">TORTA POUNDER:</b> she pounds the festival in a white crop top, tight jeans and a blue frame. Get close and she charges at TIT-TAR: dodge her or get pounded for ${POUNDER_STROKE_TIME} seconds. Catch her like any other Torta: carry both snacks and hit her with a taco.</div>
        <div><b class="warn">Shoot bacon:</b> destroy a bacon slice with a taco and the Tortas get excited and hop around for a moment.</div>
        <div><b class="warn">Safe space:</b> THE CL@W OF DE@TH B@RN has a barn in each of the 4 quadrants of the map. Touch one and TIT-TAR celebrates, spins around in happy circles, and his snack timer jumps to ${D.barnLimit} seconds instead of ${D.huntLimit}. While he celebrates, only TIT-TAR's sounds are heard and every other sound stops.</div>
        <div><b class="warn">Stages:</b> Festival, or Backstage with new STAGE barricade walls. Pick an outfit for TIT-TAR as you unlock them.</div>
        <div>On a phone: turn it sideways for the full view; drag to move, and TIT-TAR aims and shoots by himself. The big 🌮 FIRE button shoots too.</div>
      </div>
      <div class="modes">
        <div class="mode-group" role="group" aria-label="Difficulty">
          ${diffs
            .map((d) => `<button type="button" class="mode-btn${difficulty === d ? ' on' : ''}" data-diff="${d}" aria-pressed="${difficulty === d}">${DIFFICULTY[d].label}</button>`)
            .join('')}
        </div>
        <div class="mode-group" role="group" aria-label="Stage">
          ${(['festival', 'backstage'] as Stage[])
            .map((s) => `<button type="button" class="mode-btn${stage === s ? ' on' : ''}" data-stage="${s}" aria-pressed="${stage === s}">${s === 'festival' ? 'FESTIVAL' : 'BACKSTAGE'}</button>`)
            .join('')}
        </div>
        <button type="button" class="mode-btn daily${dailyHunt ? ' on' : ''}" data-daily="1" aria-pressed="${dailyHunt}">📅 DAILY HUNT · ${dailyLabel()}${todayMedal ? ` ${MEDAL_EMOJI[todayMedal] ?? ''}` : ''}</button>
        <button type="button" class="mode-btn rush${rushMode ? ' on' : ''}" data-rush="1" aria-pressed="${rushMode}">⚡ TORTA RUSH</button>
      </div>
      <div class="modes outfit-row">
        <span class="modes-label">TIT-TAR OUTFIT</span>
        <div class="mode-group" role="group" aria-label="TIT-TAR outfit">${outfitBtns}</div>
      </div>
      <div class="tools">
        <button type="button" class="mode-btn" id="options">⚙ OPTIONS</button>
        <button type="button" class="mode-btn" id="scores">🏆 TOP 10</button>
      </div>
      <button class="btn" id="play" type="button">START THE HUNT</button>
      <p class="best">Starts in full screen &nbsp;·&nbsp; Best score: <b>${best}</b>${bestTime ? ` &nbsp;·&nbsp; Best time: <b>${formatTime(bestTime)}</b>` : ''}</p>
      <p class="credit">Created By Developer: <b>Doug Cimini</b></p>
      <p class="aka">a.k.a. <b>~Z3r0~Divisi0n~3rr0r~</b></p>
      <p class="gh">
        <a class="repo" href="https://github.com/DCMiner-80/tittar-torta-hunter" target="_blank" rel="noopener noreferrer">github.com/DCMiner-80/tittar-torta-hunter</a>
        <a class="profile" href="https://github.com/DCMiner-80" target="_blank" rel="noopener noreferrer" title="My GitHub profile" aria-label="My GitHub profile">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>
        </a>
      </p>
    </div>
  `
  overlayEl.classList.add('on')
}

function renderWin() {
  const mode = modeLabel()
  const faces = tortas
    .map(
      (t) => `<div class="win-pick" style="--c:${t.color}"><img src="${IMG_SRC[t.img]}" alt="${t.name}" /><span>${t.name}</span></div>`,
    )
    .join('')
  const bonusNote = [
    noStrokeBonus ? `NO STROKE +${NO_STROKE_BONUS}` : '',
    kingBonus ? `KING +${KING_BONUS}` : '',
    pounderBonus ? `POUNDER +${POUNDER_BONUS}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const unlockHtml = justUnlocked.map((k) => `<p class="unlock">🔓 UNLOCKED: ${UNLOCK_LABELS[k] ?? k}</p>`).join('')
  const medalHtml = runDaily
    ? `<p class="medal ${lastMedal ? lastMedal.key : 'none'}">${lastMedal ? `${lastMedal.emoji} ${lastMedal.name} MEDAL!` : 'NO MEDAL TODAY'}${lastMedalNew && dailyMedals[todayKey()] ? ' · NEW DAILY BEST!' : ''}</p><p class="medal-note">${medalHint()}</p>`
    : ''
  const hsHtml = pendingScore
    ? `<div class="hs-form"><label for="initials">🏆 TOP 10 SCORE! ENTER YOUR INITIALS</label><div class="hs-row"><input id="initials" type="text" maxlength="3" value="${escHtml(lastName)}" autocomplete="off" spellcheck="false" aria-label="Your initials" /><button class="btn" id="save-score" type="button">SAVE SCORE</button></div></div>`
    : lastSavedName
      ? `<p class="saved">✓ SAVED TO THE TOP 10 AS ${escHtml(lastSavedName)}!</p>`
      : ''
  overlayEl.innerHTML = `
    <div class="card win-card">
      <h1><span>¡TORTAS CAZADAS!</span></h1>
      <div class="win-faces">
        <div class="win-pick tit" style="--c:#ffd34d"><img src="/images/tit-tar.jpg" alt="TIT-TAR" /><span>TIT-TAR</span></div>
        ${faces}
      </div>
      ${strokes === 0 ? '<p class="flawless">★ NO STROKE RUN! ★</p>' : ''}
      ${medalHtml}
      ${unlockHtml}
      <div class="rows">
        <div>Score<b>${score}</b></div>
        <div>Time<b>${formatTime(elapsed)}${lastTimeRecord ? '<i>NEW BEST!</i>' : ''}</b></div>
        <div>Time bonus<b>+${lastBonus}</b></div>
        <div>Bonuses<b>+${lastBonusTotal}</b>${bonusNote ? `<i>${bonusNote}</i>` : ''}</div>
        <div>Best combo<b>x${Math.max(1, Math.min(bestCombo, COMBO_MAX))}</b></div>
        <div>Best score<b>${best}</b></div>
        <div>Best time<b>${bestTime ? formatTime(bestTime) : '—'}</b></div>
        <div>Strokes<b>${strokes}</b></div>
        <div>Mode<b class="mode-val">${mode}</b></div>
      </div>
      <p class="lede">TIT-TAR got his Cheetos, his Micheladas and his Tortas. The barrio is safe tonight.</p>
      ${hsHtml}
      <div class="win-btns">
        <button class="btn" id="play" type="button">HUNT AGAIN</button>
        <button class="btn btn-alt" id="share" type="button">SHARE MY SCORE</button>
        <button class="btn btn-alt" id="back" type="button">TITLE</button>
      </div>
      <div id="share-fallback"></div>
      <h2 class="table-title">TOP 10 SCORES</h2>
      ${scoresTableHtml()}
    </div>
  `
}

// Share the win result with the phone share sheet, or copy it to the clipboard.
function shareResult(btn: HTMLButtonElement) {
  const mode = modeLabel()
  const comboText = bestCombo > 1 ? `, best combo x${Math.min(bestCombo, COMBO_MAX)}` : ''
  const text = `TIT-TAR THE TORTA HUNTER — I caught all ${tortas.length} Tortas in ${formatTime(elapsed)} with ${score} points (${mode}${strokes === 0 ? ', no stroke' : ''}${comboText}). Can you beat me? https://dcminer80.dpdns.org`
  const done = (label: string) => {
    btn.textContent = label
    setTimeout(() => {
      if (btn.isConnected) btn.textContent = 'SHARE MY SCORE'
    }, 1800)
  }
  const copy = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => done('COPIED!')).catch(fallback)
    } else fallback()
  }
  const fallback = () => {
    const box = document.getElementById('share-fallback')
    if (box) box.innerHTML = `<p class="copy-box">${text}</p>`
    done('COPY THE TEXT BELOW')
  }
  if (typeof navigator.share === 'function') {
    navigator.share({ title: 'TIT-TAR THE TORTA HUNTER', text, url: 'https://dcminer80.dpdns.org' }).then(
      () => done('SHARED!'),
      (err: unknown) => {
        if ((err as { name?: string })?.name === 'AbortError') return
        copy()
      },
    )
    return
  }
  copy()
}

function escHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
}

function scoresTableHtml() {
  if (!scores.length) return '<p class="no-scores">No scores yet. Win a hunt to get on the board.</p>'
  const rows = scores
    .map((r, i) => `<tr><td>${i + 1}</td><td class="nm">${escHtml(r.name)}</td><td>${r.score}</td><td>${formatTime(r.time)}</td><td class="md">${escHtml(r.mode)}</td></tr>`)
    .join('')
  return `<table class="score-table"><thead><tr><th>#</th><th>Name</th><th>Score</th><th>Time</th><th>Mode</th></tr></thead><tbody>${rows}</tbody></table>`
}

// Save the pending Top 10 score with the initials from the win card.
function saveScore() {
  if (!pendingScore) return
  const input = document.getElementById('initials') as HTMLInputElement | null
  const raw = (input?.value ?? lastName).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'TIT'
  lastName = raw
  try {
    localStorage.setItem('tittar-name', lastName)
  } catch {
    // ignore storage failures
  }
  const row: ScoreRow = { ...pendingScore, name: lastName }
  scores.push(row)
  scores.sort((a, b) => b.score - a.score || a.time - b.time)
  scores = scores.slice(0, 10)
  pendingScore = null
  lastSavedName = lastName
  try {
    localStorage.setItem('tittar-scores', JSON.stringify(scores))
  } catch {
    // ignore storage failures
  }
  renderWin()
}

function saveSettings() {
  try {
    localStorage.setItem('tittar-opts', JSON.stringify(settings))
  } catch {
    // ignore storage failures
  }
}

function optionsHtml(): string {
  const row = (key: 'music' | 'voice' | 'sfx', label: string) => {
    const v = Math.round(settings[key] * 100)
    return `<label class="opt"><span>${label}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${key}" aria-label="${label} volume" /><b data-volval="${key}">${v}%</b></label>`
  }
  return `<div class="opts">
    ${row('music', 'Music')}
    ${row('voice', 'Voices')}
    ${row('sfx', 'Sound effects')}
    <label class="opt check"><input type="checkbox" data-motion="1"${settings.reduceMotion ? ' checked' : ''} /><span>Reduce motion (less shake and flashing)</span></label>
  </div>`
}

function renderOptions() {
  overlayEl.innerHTML = `
    <div class="card">
      <h1><span>OPTIONS</span></h1>
      <p class="lede">Set the volume and motion. The game saves these on this device.</p>
      ${optionsHtml()}
      <div class="win-btns"><button class="btn btn-alt" id="options-back" type="button">DONE</button></div>
    </div>
  `
  overlayEl.classList.add('on')
}

function renderScores() {
  const entries = Object.entries(dailyMedals)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 8)
  const dailyHtml = entries.length
    ? `<h2 class="table-title">DAILY HUNT HISTORY</h2>
      <div class="daily-hist">${entries
        .map(([k, v]) => `<div class="dh-row"><b>${k}</b><span>${v.medal ? `${MEDAL_EMOJI[v.medal] ?? ''} ${v.medal.toUpperCase()}` : 'NO MEDAL'}</span><span>${formatTime(v.time)}</span><span>${DIFFICULTY[v.diff]?.label ?? v.diff}</span></div>`)
        .join('')}</div>`
    : ''
  overlayEl.innerHTML = `
    <div class="card">
      <h1><span>TOP 10</span></h1>
      ${scoresTableHtml()}
      <p class="medal-note">Daily Hunt medals: ${medalHint()}</p>
      ${dailyHtml}
      <div class="win-btns"><button class="btn btn-alt" id="scores-back" type="button">BACK</button></div>
    </div>
  `
  overlayEl.classList.add('on')
}

// Pause card: shown over the frozen hunt.
function renderPause() {
  overlayEl.innerHTML = `
    <div class="card">
      <h1><span>PAUSED</span></h1>
      <p class="lede">Take a breath. The Tortas wait for you.</p>
      ${optionsHtml()}
      <div class="win-btns">
        <button class="btn" id="resume" type="button">RESUME</button>
        <button class="btn btn-alt" id="restart" type="button">RESTART</button>
        <button class="btn btn-alt" id="pause-title" type="button">TITLE</button>
      </div>
    </div>
  `
  overlayEl.classList.add('on')
}

function pauseGame() {
  if (phase !== 'playing' || paused) return
  paused = true
  keys.clear()
  mouse.down = false
  touch.id = -1
  touch.dx = 0
  touch.dy = 0
  fireHeld = false
  app.classList.remove('quake')
  setMusicTarget(0)
  try {
    void ac?.suspend()
  } catch {
    // audio pause is optional
  }
  try {
    window.speechSynthesis?.pause()
  } catch {
    // speech is optional
  }
  renderPause()
}

function resumeGame() {
  if (!paused) return
  paused = false
  overlayEl.classList.remove('on')
  overlayEl.innerHTML = ''
  try {
    void ac?.resume()
  } catch {
    // audio resume is optional
  }
  try {
    window.speechSynthesis?.resume()
  } catch {
    // speech is optional
  }
  metalAcc = 0
  chipAcc = 0
  last = performance.now()
  if (episodeT > 0 && !settings.reduceMotion) app.classList.add('quake')
}

function togglePause() {
  if (phase !== 'playing') return
  if (paused) resumeGame()
  else pauseGame()
}

// Back to the title card from the win screen.
function toTitle() {
  phase = 'title'
  paused = false
  metalOn = false
  setBarnSolo(false)
  episodeT = 0
  app.classList.remove('quake')
  app.classList.remove('playing')
  hudEl.classList.remove('on')
  powersEl.innerHTML = ''
  lastHud.combo = -1
  lastHud.powers = '-'
  try {
    void ac?.resume()
  } catch {
    // audio resume is optional
  }
  try {
    window.speechSynthesis?.resume()
  } catch {
    // speech is optional
  }
  renderTitle()
}

function setMuteIcon() {
  muteBtn.textContent = muted ? '🔇' : '🔊'
}

function toggleMute() {
  muted = !muted
  if (muted) cancelSpeech()
  setMuteIcon()
}

// ---------- voices ----------

type VoiceKind = 'announcer' | 'torta' | 'tit'
const VOICE_FEMALE =
  /female|woman|zira|aria|jenny|samantha|susan|karen|moira|tessa|victoria|sabina|helia|laura|paulina|monica|mónica|luciana|valentina|isabela|camila|marisol|elena|lucia|sofia|sofía|michelle|emma|ava|joanna|salli|kendra|kimberly|ivy|olivia|natasha|clara|google us english/i
const VOICE_MALE =
  /\bmale\b|\bman\b|guy|david|mark|alex|daniel|fred|albert|christopher|eric|roger|steffan|raul|jorge|diego|mateo|ryan|brian|george|\btom\b|liam|william|james|andrew/i
const VOICE_GOOD = /natural|online|neural|premium|enhanced|google/i

// Newer neural voices sound much better than the old desktop ones.
function voiceScore(v: SpeechSynthesisVoice, langPrefix: string) {
  const name = v.name.toLowerCase()
  const lang = v.lang.toLowerCase()
  let s = 0
  if (VOICE_GOOD.test(name)) s += 40
  if (/desktop/.test(name)) s -= 10
  if (langPrefix === 'es' && /^es-(mx|us|419)/.test(lang)) s += 8
  if (langPrefix === 'en' && /^en-(us|gb|au)/.test(lang)) s += 4
  return s
}

function pickVoice(kind: VoiceKind): SpeechSynthesisVoice | undefined {
  try {
    const synth = window.speechSynthesis
    if (!synth) return undefined
    const voices = synth.getVoices()
    if (!voices.length) return undefined
    const byBest = (list: SpeechSynthesisVoice[], prefix: string) =>
      [...list].sort((a, b) => voiceScore(b, prefix) - voiceScore(a, prefix))[0]
    const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'))
    const enFemale = en.filter((v) => VOICE_FEMALE.test(v.name) && !VOICE_MALE.test(v.name))
    const enMale = en.filter((v) => VOICE_MALE.test(v.name) && !VOICE_FEMALE.test(v.name))
    if (kind === 'torta') {
      // Latina: a female Spanish voice first (Latin American Spanish and natural voices win),
      // then a female English voice.
      const esFemale = voices.filter((v) => v.lang.toLowerCase().startsWith('es') && VOICE_FEMALE.test(v.name) && !VOICE_MALE.test(v.name))
      if (esFemale.length) return byBest(esFemale, 'es')
      return byBest(enFemale.length ? enFemale : en, 'en')
    }
    // TIT-TAR and the announcer: a deep male English voice.
    return byBest(enMale.length ? enMale : en, 'en')
  } catch {
    return undefined
  }
}

// Voice for every speech bubble. Each Torta has her own pitch and rate.
function speakLine(text: string, pitch: number, rate: number) {
  if (muted || bubblesMuted) return
  try {
    const synth = window.speechSynthesis
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
    const u = new SpeechSynthesisUtterance(text)
    const isTorta = pitch >= 0.8 // Tortas have high pitches, TIT-TAR has a deep one
    const pick = pickVoice(isTorta ? 'torta' : 'tit')
    if (pick) {
      u.voice = pick
      u.lang = pick.lang
    }
    u.pitch = clamp(pitch, 0.1, 2)
    u.rate = clamp(rate, 0.5, 2)
    u.volume = settings.voice
    // Wait for the current line to finish. Skip the line if two are already waiting.
    if (!queueSpeak(u, 2)) return
    bubbleUtterance = u
  } catch {
    // Speech is optional; the bubble still shows on screen.
  }
}
bubbleSpeak = speakLine

// ---------- full screen ----------

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
}
type FsDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

function isFullscreen() {
  const d = document as FsDocument
  return Boolean(d.fullscreenElement || d.webkitFullscreenElement)
}

async function enterFullscreen() {
  if (isFullscreen()) return
  const el = document.documentElement as FsElement
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' })
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen()
  } catch {
    // The browser refused full screen (for example, no user click). Play in the window.
  }
}

function exitFullscreen() {
  const d = document as FsDocument
  try {
    if (d.exitFullscreen) void d.exitFullscreen()
    else if (d.webkitExitFullscreen) void d.webkitExitFullscreen()
  } catch {
    // Already out of full screen.
  }
}

function toggleFullscreen() {
  if (isFullscreen()) exitFullscreen()
  else void enterFullscreen()
}

fullBtn.addEventListener('click', () => {
  toggleFullscreen()
  fullBtn.blur()
})

for (const evt of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(evt, () => resize())
}

muteBtn.addEventListener('click', () => {
  toggleMute()
  muteBtn.blur()
})

pauseBtn.addEventListener('click', () => {
  togglePause()
  pauseBtn.blur()
})

// Big phone fire button: hold it to shoot at the nearest snack or Torta.
fireBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault()
  ensureAudio()
  if (phase !== 'playing' || paused) return
  fireHeld = true
  try {
    fireBtn.setPointerCapture(e.pointerId)
  } catch {
    // ignore
  }
})
const releaseFire = () => {
  fireHeld = false
}
fireBtn.addEventListener('pointerup', releaseFire)
fireBtn.addEventListener('pointercancel', releaseFire)
fireBtn.addEventListener('lostpointercapture', releaseFire)

overlayEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
  if (!btn) {
    // A click on the title screen wakes the sound, so the title music can play.
    if (phase === 'title') ensureAudio()
    return
  }
  if (btn.disabled) return
  ensureAudio()
  const diff = btn.dataset.diff as Difficulty | undefined
  if (diff && diff in DIFFICULTY) {
    if (diff === 'nightmare' && !hardWin) return
    difficulty = diff
    try {
      localStorage.setItem('tittar-diff', diff)
    } catch {
      // ignore storage failures
    }
    renderTitle()
    return
  }
  const st = btn.dataset.stage
  if (st === 'festival' || st === 'backstage') {
    stage = st
    try {
      localStorage.setItem('tittar-stage', stage)
    } catch {
      // ignore storage failures
    }
    renderTitle()
    return
  }
  if (btn.dataset.daily !== undefined) {
    dailyHunt = !dailyHunt
    renderTitle()
    return
  }
  if (btn.dataset.rush !== undefined) {
    rushMode = !rushMode
    try {
      localStorage.setItem('tittar-rush', rushMode ? '1' : '0')
    } catch {
      // ignore storage failures
    }
    renderTitle()
    return
  }
  if (btn.dataset.outfit) {
    if (outfitUnlocked(btn.dataset.outfit)) {
      outfitId = btn.dataset.outfit
      try {
        localStorage.setItem('tittar-outfit', outfitId)
      } catch {
        // ignore storage failures
      }
      renderTitle()
    }
    return
  }
  if (btn.id === 'options') {
    renderOptions()
    return
  }
  if (btn.id === 'options-back' || btn.id === 'scores-back') {
    renderTitle()
    return
  }
  if (btn.id === 'scores') {
    renderScores()
    return
  }
  if (btn.id === 'resume') {
    resumeGame()
    return
  }
  if (btn.id === 'restart') {
    startRun()
    return
  }
  if (btn.id === 'pause-title') {
    toTitle()
    return
  }
  if (btn.id === 'save-score') {
    saveScore()
    return
  }
  if (btn.id === 'share') {
    shareResult(btn)
    return
  }
  if (btn.id === 'back') {
    toTitle()
    return
  }
  startRun()
})

// Options sliders and the reduce-motion checkbox.
overlayEl.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.dataset.vol) {
    const key = el.dataset.vol as 'music' | 'voice' | 'sfx'
    settings[key] = clamp(Number(el.value) / 100, 0, 1)
    const label = overlayEl.querySelector(`[data-volval="${key}"]`)
    if (label) label.textContent = `${Math.round(settings[key] * 100)}%`
    saveSettings()
    applyVolumes()
  } else if (el.dataset.motion !== undefined) {
    settings.reduceMotion = el.checked
    saveSettings()
    applyVolumes()
    if (settings.reduceMotion) app.classList.remove('quake')
    else if (episodeT > 0 && phase === 'playing' && !paused) app.classList.add('quake')
  }
})

// Enter in the initials box saves the Top 10 score.
overlayEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'initials') {
    e.preventDefault()
    e.stopPropagation()
    saveScore()
  }
})

// Browsers block sound until the first click or tap, so wake the audio on any
// pointer press while the title screen is up (the title music starts with it).
window.addEventListener(
  'pointerdown',
  () => {
    if (phase === 'title') ensureAudio()
  },
  true,
)

// Announcer voice for the intro, using the speech built into the browser.
// Deep announcer voice: slow and low, the same sound as the intro.
function deepUtterance(text: string): SpeechSynthesisUtterance | null {
  try {
    const synth = window.speechSynthesis
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return null
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-US'
    u.rate = 0.85
    u.pitch = 0.3 // deep announcer voice (original intro sound)
    u.volume = settings.voice
    // Original pick: a deep male English voice when the system has one.
    const voices = synth.getVoices()
    if (voices.length) {
      const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'))
      const wanted = ['guy', 'david', 'alex', 'daniel', 'fred', 'albert', 'christopher', 'eric', 'roger', 'steffan', 'google uk english male', 'male']
      let pick: SpeechSynthesisVoice | undefined
      for (const key of wanted) {
        pick = en.find((v) => v.name.toLowerCase().includes(key))
        if (pick) break
      }
      if (!pick) pick = en[0] || voices[0]
      if (pick) u.voice = pick
    }
    return u
  } catch {
    return null
  }
}

function speakIntro() {
  if (muted) return
  cancelSpeech()
  if (queueVoiceClip('intro', 1)) return
  const u = deepUtterance(INTRO_LINE)
  if (!u) return
  introUtterance = u
  try {
    queueSpeak(u, 1)
  } catch {
    // Speech is optional; the intro still shows on screen.
  }
}

// TIT-TAR's line at his safe space: his own deep voice, but more natural
// than the slow announcer intro (natural male voice, gentler pitch and rate).
function speakDeep(text: string) {
  if (muted || bubblesMuted) return
  if (text === BARN_LINE && queueVoiceClip('tit-safe', 2)) return
  try {
    const synth = window.speechSynthesis
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
    const u = new SpeechSynthesisUtterance(text)
    const pick = pickVoice('tit')
    if (pick) {
      u.voice = pick
      u.lang = pick.lang
    } else {
      u.lang = 'en-US'
    }
    u.pitch = 0.7 // deep like the announcer, but closer to a real voice
    u.rate = 0.95
    u.volume = settings.voice
    // Let whoever is talking finish first.
    if (!queueSpeak(u, 2)) return
    bubbleUtterance = u
  } catch {
    // speech is optional
  }
}

// TIT-TAR touched one of THE CL@W OF DE@TH B@RN barns: he yells his line, spins
// happily, the snack timer jumps to 30 seconds, and every other sound is blocked
// so only his sounds are heard.
function touchBarn(b: Barn) {
  b.cool = 5
  barnJoyT = 3.6
  barnSpin = 0
  barnSoloHold = 8
  huntT = barnLimit
  cancelSpeech() // stop every other voice at once
  setBarnSolo(true) // silence the band, the Tortas and all other sounds
  spawnParticles(player.x, player.y - 34, ['#ff2d55', '#ff6b9d', '#ffd34d', '#ffffff'], 24, 230, true)
  addText(player.x, player.y - 132, 'AHHHH MY SAFE SPACE!', '#ff6b9d')
  sfx.safeSpace()
  speakDeep(BARN_LINE)
}

// Today's local date, e.g. 2026-12-21. The Daily Hunt seed comes from it.
function todayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// A stable seed for today's Daily Hunt: the same map for every player.
function dailySeed(): number {
  let h = 2166136261
  for (const ch of todayKey()) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function dailyLabel(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()
}

// One line that names the run: difficulty, rush, stage and Daily Hunt.
function modeLabel(sep = ' · '): string {
  return `${DIFFICULTY[difficulty].label}${rushMode ? `${sep}TORTA RUSH` : ''}${stage === 'backstage' ? `${sep}BACKSTAGE` : ''}${runDaily ? `${sep}DAILY HUNT ${todayKey()}` : ''}`
}

function medalHint(): string {
  return DAILY_MEDALS.map((m) => `${m.emoji} ${m.name.toLowerCase()} ≤ ${formatTime(m.max)}`).join(' · ')
}

function startRun() {
  const d = DIFFICULTY[difficulty]
  huntLimit = d.huntLimit
  barnLimit = d.barnLimit
  strokeTime = d.strokeTime
  kingStrokeTime = d.kingStroke
  kingRange = d.kingRange
  baconCount = d.baconCount
  tortaSpeedMul = d.tortaSpeed
  // Torta Rush: every Torta starts awake (resetWorld) and the snack timer is short.
  if (rushMode) {
    huntLimit = Math.max(5, Math.round(d.huntLimit * 0.5))
    tortaSpeedMul *= 1.15
  }
  runDaily = dailyHunt
  paused = false
  if (ac && ac.state === 'suspended') void ac.resume()
  resetWorld(runDaily ? dailySeed() : undefined)
  metalOn = true
  introT = INTRO_TIME
  phase = 'playing'
  overlayEl.classList.remove('on')
  overlayEl.innerHTML = ''
  hudEl.classList.add('on')
  hudEl.classList.add('intro')
  app.classList.add('playing')
  applyVolumes()
  // Start the sound first, while the click still counts as a user action.
  try {
    window.speechSynthesis?.resume()
  } catch {
    // speech is optional
  }
  sfx.intro()
  speakIntro()
  void enterFullscreen()
  lastHud.cheetos = -1
  lastHud.michelada = -1
  lastHud.tortas = -1
  lastHud.time = ''
  lastHud.combo = -1
  lastHud.powers = '-'
  updateHud()
  mouse.x = view.w / 2 + 120
  mouse.y = view.h / 2
  mouse.down = false
}

// ---------- input ----------

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
  if (phase === 'title') ensureAudio() // a key press wakes the sound on the title screen
  if (e.code === 'KeyM' && !e.repeat) toggleMute()
  if (e.code === 'KeyF' && !e.repeat) toggleFullscreen()
  // P or Esc pauses and resumes a hunt.
  if ((e.code === 'KeyP' || e.code === 'Escape') && phase === 'playing' && !e.repeat) {
    togglePause()
    return
  }
  if (paused) {
    if (e.code === 'Enter' && !e.repeat) resumeGame()
    return
  }
  keys.add(e.code)
  if (e.code === 'Enter' && phase !== 'playing' && (e.target as HTMLElement | null)?.tagName !== 'INPUT') {
    ensureAudio()
    startRun()
  }
})

window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
})

window.addEventListener('blur', () => {
  keys.clear()
  mouse.down = false
  touch.id = -1
  touch.dx = 0
  touch.dy = 0
  fireHeld = false
})

canvas.addEventListener('contextmenu', (e) => e.preventDefault())

canvas.addEventListener('pointerdown', (e) => {
  if (phase !== 'playing') return
  ensureAudio()
  if (e.pointerType === 'touch') {
    touch.id = e.pointerId
    touch.sx = e.clientX
    touch.sy = e.clientY
    touch.dx = 0
    touch.dy = 0
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  } else if (e.button === 0) {
    mouse.x = e.clientX
    mouse.y = e.clientY
    mouse.down = true
  }
})

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') {
    if (e.pointerId !== touch.id) return
    let dx = e.clientX - touch.sx
    let dy = e.clientY - touch.sy
    const len = Math.hypot(dx, dy)
    const max = 64
    if (len > max) {
      touch.sx = e.clientX - (dx / len) * max
      touch.sy = e.clientY - (dy / len) * max
      dx = (dx / len) * max
      dy = (dy / len) * max
    }
    touch.dx = dx / max
    touch.dy = dy / max
    return
  }
  mouse.x = e.clientX
  mouse.y = e.clientY
})

function endPointer(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    if (e.pointerId === touch.id) {
      touch.id = -1
      touch.dx = 0
      touch.dy = 0
    }
  } else {
    mouse.down = false
  }
}
canvas.addEventListener('pointerup', endPointer)
canvas.addEventListener('pointercancel', endPointer)
window.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') mouse.down = false
})

function resize() {
  view.w = window.innerWidth
  view.h = window.innerHeight
  view.dpr = Math.min(window.devicePixelRatio || 1, 2)
  view.zoom = clamp(Math.min(view.w / 1200, view.h / 780), 0.6, 1.1)
  canvas.width = Math.round(view.w * view.dpr)
  canvas.height = Math.round(view.h * view.dpr)
}
window.addEventListener('resize', resize)

// ---------- render + loop ----------

function render() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  ctx.fillStyle = '#0b0812'
  ctx.fillRect(0, 0, view.w, view.h)
  ctx.save()
  ctx.translate(view.w / 2, view.h / 2)
  if (episodeT > 0 && !settings.reduceMotion) ctx.translate((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16)
  ctx.scale(view.zoom, view.zoom)
  ctx.translate(-cam.x, -cam.y)
  const halfW = view.w / (2 * view.zoom) + 60
  const halfH = view.h / (2 * view.zoom) + 60
  const left = cam.x - halfW
  const right = cam.x + halfW
  const top = cam.y - halfH
  const bottom = cam.y + halfH

  drawGround(ctx, left, top, right, bottom)
  drawFestival(ctx, left, top, right, bottom, animTime)
  drawItems(ctx, animTime)
  drawTortas(ctx, animTime)
  ctx.save()
  for (const o of obstacles) {
    if (o.kind === 'barn') continue // drawn with its own art below
    if (o.x > right || o.x + o.w < left || o.y > bottom || o.y + o.h < top) continue
    drawObstacle(ctx, o, animTime)
  }
  ctx.restore()
  for (const b of barns) {
    if (b.x < right + 40 && b.x + b.w > left - 40 && b.y < bottom + 60 && b.y + b.h > top - 40) {
      drawBarn(ctx, b, animTime)
    }
  }
  for (const b of bacons) {
    if (b.x < left - 90 || b.x > right + 90 || b.y < top - 90 || b.y > bottom + 90) continue
    drawBacon(ctx, b)
  }
  drawChanclas(ctx)
  drawPlayer(ctx)
  for (const tc of tacos) {
    drawTaco(ctx, tc.x, tc.y, 1.08, tc.angle + Math.sin((TACO_LIFE - tc.life) * 16) * 0.3)
  }
  drawParticles(ctx)
  drawTexts(ctx)
  drawLighting(ctx, left, top, right, bottom)
  ctx.restore()
  drawEdgeMarkers(ctx)
  drawScreenFx(ctx)
}

function drawIntro(ctx: CanvasRenderingContext2D) {
  const w = view.w
  const h = view.h
  const t = INTRO_TIME - introT
  const fade = clamp(introT / 0.35, 0, 1)
  const p = clamp(t / 0.42, 0, 1)
  // Pop in with a small overshoot.
  const ease = (x: number) => {
    const c1 = 1.70158
    const c3 = c1 + 1
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
  }
  const scale = 0.55 + 0.45 * ease(p)

  ctx.save()
  ctx.globalAlpha = fade
  // Spotlight backdrop.
  const bg = ctx.createRadialGradient(w / 2, h * 0.44, 30, w / 2, h * 0.44, Math.max(w, h) * 0.8)
  bg.addColorStop(0, 'rgba(84,26,36,0.94)')
  bg.addColorStop(0.55, 'rgba(20,10,26,0.95)')
  bg.addColorStop(1, 'rgba(8,5,14,0.98)')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.translate(w / 2, h * 0.44)
  ctx.scale(scale, scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const big = clamp(w * 0.13, 46, 132)
  const mid = clamp(w * 0.042, 18, 44)
  const sub = clamp(w * 0.052, 22, 54)

  ctx.font = `900 italic ${mid}px "Arial Black", Impact, sans-serif`
  ctx.lineWidth = Math.max(5, mid * 0.28)
  ctx.strokeStyle = '#2a0510'
  ctx.fillStyle = '#ffe9a8'
  ctx.strokeText('THE GREAT', 0, -big * 0.72)
  ctx.fillText('THE GREAT', 0, -big * 0.72)

  ctx.font = `900 italic ${big}px "Arial Black", Impact, sans-serif`
  ctx.lineWidth = Math.max(8, big * 0.14)
  ctx.strokeStyle = '#3a0a0a'
  ctx.fillStyle = '#ffd34d'
  ctx.shadowColor = 'rgba(255,140,40,0.65)'
  ctx.shadowBlur = 36
  ctx.strokeText('TIT-TAR', 0, 0)
  ctx.fillText('TIT-TAR', 0, 0)
  ctx.shadowBlur = 0

  ctx.font = `900 italic ${sub}px "Arial Black", Impact, sans-serif`
  ctx.lineWidth = Math.max(5, sub * 0.22)
  ctx.strokeStyle = '#3a0a1e'
  ctx.fillStyle = '#ff9ccf'
  ctx.strokeText('TORTA HUNTER', 0, big * 0.66)
  ctx.fillText('TORTA HUNTER', 0, big * 0.66)
  ctx.restore()
}

function drawScreenFx(ctx: CanvasRenderingContext2D) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  if (phase !== 'playing') return
  if (introT > 0) {
    drawIntro(ctx)
    return
  }
  const ep = episodeT > 0
  const pulse = settings.reduceMotion ? 0.6 : 0.5 + 0.5 * Math.sin(animTime * 14)
  const showLow = !ep && winIn <= 0 && huntT > 0 && huntT <= LOW_WARN_TIME // last seconds before a stroke

  // Red danger vignette while he strokes out.
  if (ep) {
    const g = ctx.createRadialGradient(
      view.w / 2,
      view.h / 2,
      Math.min(view.w, view.h) * 0.22,
      view.w / 2,
      view.h / 2,
      Math.max(view.w, view.h) * 0.72,
    )
    g.addColorStop(0, 'rgba(255,30,30,0)')
    g.addColorStop(1, `rgba(255,30,30,${(0.3 + pulse * 0.24).toFixed(3)})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, view.w, view.h)
  }

  // Heart monitor panel at the bottom.
  const mw = Math.min(330, view.w - 24)
  const mh = 88
  const mx = (view.w - mw) / 2
  const my = view.h - mh - 16
  ctx.save()
  ctx.fillStyle = ep ? 'rgba(58,6,10,0.9)' : showLow ? 'rgba(52,10,14,0.88)' : 'rgba(10,10,18,0.78)'
  ctx.strokeStyle = ep
    ? `rgba(255,90,90,${(0.7 + pulse * 0.3).toFixed(3)})`
    : showLow
      ? `rgba(255,100,60,${(0.55 + pulse * 0.45).toFixed(3)})`
      : 'rgba(255,210,120,0.4)'
  ctx.lineWidth = 3
  roundRect(ctx, mx, my, mw, mh, 14)
  ctx.fill()
  ctx.stroke()
  // faint grid
  ctx.strokeStyle = ep ? 'rgba(255,90,90,0.18)' : 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 1
  for (let gx = mx + 20; gx < mx + mw - 8; gx += 24) {
    ctx.beginPath()
    ctx.moveTo(gx, my + 24)
    ctx.lineTo(gx, my + mh - 18)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(mx + 8, my + 54)
  ctx.lineTo(mx + mw - 8, my + 54)
  ctx.stroke()
  // trace
  const tx0 = mx + 12
  const tw = mw - 24
  const cy = my + 54
  const amp = ep ? 56 : 18
  ctx.save()
  ctx.beginPath()
  ctx.rect(mx + 6, my + 24, mw - 12, mh - 42)
  ctx.clip()
  ctx.beginPath()
  for (let i = 0; i < ecgSamples.length; i++) {
    const x = tx0 + (i / (ECG_LEN - 1)) * tw
    const y = cy - clamp(ecgSamples[i] * amp, -30, 34)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.shadowColor = ep ? '#ff4d4d' : '#6dff9a'
  ctx.shadowBlur = 10
  ctx.strokeStyle = ep ? '#ff5a5a' : '#6dff9a'
  ctx.lineWidth = 2.5
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
  // labels
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillStyle = ep ? '#ff9c9c' : showLow ? (pulse > 0.5 ? '#ff9c8a' : '#ffd34d') : '#9dffbf'
  ctx.fillText(
    kingAttack ? '♥ 310 BPM' : ep ? (episodeCause === 'pounder' ? '♥ 205 BPM' : '♥ 240 BPM') : showLow ? '♥ 150 BPM' : '♥ 72 BPM',
    mx + 14,
    my + 18,
  )
  ctx.textAlign = 'right'
  ctx.fillStyle = ep ? '#ffe0e0' : showLow ? (pulse > 0.5 ? '#ff6b5a' : '#ffd34d') : '#ffd34d'
  const nextLabel = kingAttack
    ? 'MASSIVE HEART ATTACK!'
    : ep
      ? episodeCause === 'pounder'
        ? 'POUNDED!'
        : 'STROKE!'
      : `${showLow ? 'EAT! ' : ''}NEXT SNACK IN ${Math.max(0, Math.ceil(huntT))}s`
  ctx.fillText(nextLabel, mx + mw - 14, my + 18)
  // hunt timer bar
  const bx = mx + 14
  const bw = mw - 28
  const by = my + mh - 15
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  roundRect(ctx, bx, by, bw, 6, 3)
  ctx.fill()
  const ratio = ep ? 0 : clamp(huntT / huntLimit, 0, 1)
  if (ratio > 0) {
    ctx.fillStyle = showLow ? (pulse > 0.5 ? '#ff5a5a' : '#ffb648') : ratio > 0.5 ? '#6dff9a' : ratio > 0.25 ? '#ffb648' : '#ff5a5a'
    roundRect(ctx, bx, by, Math.max(6, bw * ratio), 6, 3)
    ctx.fill()
  }
  ctx.restore()

  // Low-timer warning: a big flashing "getting hungry" above the heart monitor.
  if (showLow) {
    const size = clamp(view.w * 0.032, 15, 30)
    ctx.save()
    ctx.translate(view.w / 2, my - 26)
    const s = 1 + pulse * 0.06
    ctx.scale(s, s)
    ctx.font = `900 italic ${size}px "Arial Black", Impact, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = Math.max(4, size * 0.16)
    ctx.strokeStyle = '#2a0508'
    ctx.strokeText('TIT-TAR IS GETTING HUNGRY!', 0, 0)
    ctx.fillStyle = pulse > 0.5 ? '#ff5a5a' : '#ffd34d'
    ctx.fillText('TIT-TAR IS GETTING HUNGRY!', 0, 0)
    ctx.restore()
  }

  // Big warning banner.
  if (ep) {
    const size = clamp(view.w * 0.05, 19, 46)
    ctx.save()
    ctx.translate(view.w / 2, view.h * 0.34)
    const s = 1 + pulse * 0.05
    ctx.scale(s, s)
    if (!settings.reduceMotion) ctx.rotate(Math.sin(animTime * 30) * 0.015)
    ctx.font = `900 italic ${size}px "Arial Black", Impact, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = Math.max(5, size * 0.16)
    ctx.strokeStyle = '#2a0508'
    const banner = kingAttack ? 'MASSIVE HEART ATTACK!!!' : episodeCause === 'pounder' ? 'TIT-TAR GOT POUNDED!!!' : 'TIT-TAR is STROKING OUT!!!'
    ctx.strokeText(banner, 0, 0)
    ctx.fillStyle = pulse > 0.5 ? (kingAttack ? '#ff1f1f' : episodeCause === 'pounder' ? '#5fb0ff' : '#ff4747') : '#ffd34d'
    ctx.fillText(banner, 0, 0)
    ctx.restore()
  }
}

let last = performance.now()
function loop(now: number) {
  const dt = Math.min(0.033, (now - last) / 1000)
  last = now
  update(dt)
  render()
  if (phase === 'playing') updateHud()
  requestAnimationFrame(loop)
}

// ---------- boot ----------

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Could not load ${src}`))
    img.src = src
  })
}

async function boot() {
  resize()
  try {
    void preloadSamples()
    void preloadVoiceClips()
    const keysList = Object.keys(IMG_SRC) as ImgKey[]
    const loaded = await Promise.all(keysList.map((k) => loadImage(IMG_SRC[k])))
    keysList.forEach((k, i) => {
      images[k] = loaded[i]
    })
  } catch (err) {
    overlayEl.innerHTML = `<div class="card"><h1><span>UH OH</span></h1><p class="lede">The game art could not load. Refresh the page to try again.</p></div>`
    overlayEl.classList.add('on')
    console.error(err)
    return
  }
  applyVolumes()
  setMuteIcon()
  try {
    window.speechSynthesis?.getVoices() // warm up the voice list
  } catch {
    // speech is optional
  }
  // Offline play and home-screen install (not in the Vite dev server).
  if ('serviceWorker' in navigator && location.port !== '5173' && location.port !== '5192') {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // offline play is optional
    })
  }
  resetWorld()
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
    // Local-only handle for headless checks, same idea as the old jet sim.
    ;(window as unknown as Record<string, unknown>).__tittar = {
      player,
      inv,
      startRun,
      get tortas() {
        return tortas
      },
      get items() {
        return items
      },
      get bacons() {
        return bacons
      },
      get barns() {
        return barns
      },
      get barn() {
        return barns[0]
      },
      get barnSolo() {
        return barnSolo
      },
      get buses() {
        return {
          metal: metalBus ? metalBus.gain.value : -1,
          world: worldBus ? worldBus.gain.value : -1,
        }
      },
      get obstacles() {
        return obstacles
      },
      get joyT() {
        return barnJoyT
      },
      get tacos() {
        return tacos
      },
      cam,
      get score() {
        return score
      },
      get phase() {
        return phase
      },
      get caught() {
        return caughtCount
      },
      get episode() {
        return episodeT
      },
      get kingAttack() {
        return kingAttack
      },
      get kingSafeT() {
        return kingSafeT
      },
      get intro() {
        return introT
      },
      get huntT() {
        return huntT
      },
      setHunt(v: number) {
        huntT = v
      },
      // Local-only check helper: catch every remaining Torta with real hits.
      catchAll() {
        for (const t of tortas) {
          if (t.caught) continue
          inv.cheetos++
          inv.michelada++
          hitTorta(t)
        }
      },
      // Local-only check helpers: grab the next snack or catch one Torta.
      grab(kind: ItemKind) {
        const it = items.find((x) => !x.taken && x.kind === kind)
        if (it) collectItem(it)
      },
      catchTorta(i: number) {
        const t = tortas[i]
        if (!t || t.caught) return
        inv.cheetos++
        inv.michelada++
        hitTorta(t)
      },
      get elapsed() {
        return elapsed
      },
      get winIn() {
        return winIn
      },
      get view() {
        return view
      },
      get voiceBusy() {
        return voiceBusy
      },
      get voiceQueued() {
        return voiceQueued
      },
      get voiceClipCount() {
        return Object.keys(voiceClips).length
      },
      get voiceRawCount() {
        return Object.keys(rawVoiceClips).length
      },
      get chipStep() {
        return chipStepIdx
      },
      get audioState() {
        return ac ? ac.state : 'none'
      },
      get chanclas() {
        return chanclas
      },
      get chanclaSlowT() {
        return chanclaSlowT
      },
      get strokes() {
        return strokes
      },
      get episodeCause() {
        return episodeCause
      },
      get lowWarned() {
        return lowWarned
      },
      get difficulty() {
        return difficulty
      },
      get daily() {
        return runDaily
      },
      get huntLimit() {
        return huntLimit
      },
      get bestTime() {
        return bestTime
      },
      get paused() {
        return paused
      },
      get combo() {
        return combo
      },
      get comboT() {
        return comboT
      },
      get bestCombo() {
        return bestCombo
      },
      get spicyT() {
        return spicyT
      },
      get boostT() {
        return boostT
      },
      get shieldT() {
        return shieldT
      },
      get radarT() {
        return radarT
      },
      get stage() {
        return stage
      },
      get rush() {
        return rushMode
      },
      get hardWin() {
        return hardWin
      },
      get justUnlocked() {
        return justUnlocked
      },
      get scores() {
        return scores
      },
      get pendingScore() {
        return pendingScore
      },
      get lastMedal() {
        return lastMedal
      },
      get dailyMedals() {
        return dailyMedals
      },
      get settings() {
        return settings
      },
      get outfit() {
        return outfitId
      },
      get lastBonusTotal() {
        return lastBonusTotal
      },
      get bonusFlags() {
        return { kingBonus, pounderBonus, noStrokeBonus }
      },
      get fireHeld() {
        return fireHeld
      },
      get musicGain() {
        return musicGain ? musicGain.gain.value : -1
      },
      get sfxGain() {
        return sfxGain ? sfxGain.gain.value : -1
      },
      togglePause,
    }
  }
  renderTitle()
  requestAnimationFrame((now) => {
    last = now
    requestAnimationFrame(loop)
  })
}

void boot()
