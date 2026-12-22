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
const FREEZE_TIME = 3 // Churros power-up: every Torta freezes in place
const SALSA_TIME = 6 // Salsa power-up: wide tacos hit a bigger area
const AGUA_BONUS = 5 // Agua fresca: extra seconds above the full snack timer
const LOCA_RANGE = 380 // Torta Loca starts running when TIT-TAR gets this close
const LOCA_SPEED = 235
const PINATA_COUNT = 2 // piñatas on each map: shoot one for a free snack
const TIME_ATTACK_TIME = 90 // Time Attack run length in seconds
const NIGHTMARE_MIN_HUNT = 4 // Nightmare endless rounds: lowest snack timer
const LIGHTNING_SPAN = 10 // achievement: all Tortas caught within this many seconds
const BARN_LINE = 'AHHHH, my safe space! I am the Great TIT-TAR Torta Hunter!'
const PIN_SPEED = 250 // Torta Abuela's rolling pin: slower than a chancla but bigger
const PIN_LIFE = 2.4
const PIN_SLOW_TIME = 2.6 // TIT-TAR is slowed after a rolling pin hit
const ABUELA_RANGE = 520 // Torta Abuela throws her rolling pin from farther away
const GOLDEN_BONUS = 250 // hidden golden taco on each map
const FINAL_SLOW_TIME = 1.05 // slow-motion finish after the last Torta is caught
const BOSS_SPAWN_DELAY = 1.5 // Boss Rush: pause before the Torta Pounder arrives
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

type Obstacle = Rect & { kind: 'tower' | 'car' | 'tree' | 'barn' | 'wall' | 'stand'; tone: number }
interface Barn extends Rect {
  cool: number // pause before this barn can trigger again
}

type ItemKind = 'cheetos' | 'michelada' | 'churros' | 'salsa' | 'agua'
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
  abuela: boolean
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
  loca: boolean // Torta Loca: runs away when TIT-TAR gets close, even with snacks
  twins: boolean // Torta Twins: splits into two small Tortas on the first taco hit
  small: boolean // a small Torta born from the Twins split
  split: boolean // true after Torta Twins split: she is gone and her two Twins take over
  respawnT: number // Time Attack: seconds until a caught Torta comes back
}

interface Pinata {
  x: number
  y: number
  phase: number
  tone: number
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
  wide: boolean // Salsa power-up: a bigger taco that hits a wider area
}

interface Chancla {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  life: number
  pin?: boolean // Torta Abuela's rolling pin: bigger and slower than a chancla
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
  confetti?: boolean
  spin?: number
}

interface FloatText {
  x: number
  y: number
  text: string
  color: string
  life: number
  max: number
  big?: boolean
}

type Phase = 'title' | 'playing' | 'won'
type Difficulty = 'relaxed' | 'normal' | 'hard' | 'nightmare'
type Stage = 'festival' | 'backstage' | 'mercado' | 'afterparty'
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
interface BoardRow {
  name: string
  score: number
  time: number
  mode: string
  day: string
  ts: number
}
interface DailyRecord {
  time: number
  score: number
  medal: MedalKey | ''
  diff: Difficulty
}
type KeyAction = 'shoot' | 'pause' | 'mute' | 'full'
type KeyBinds = Record<KeyAction, string>
interface Settings {
  music: number
  voice: number
  sfx: number
  reduceMotion: boolean
  captions: boolean
  keys: KeyBinds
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
const OUTFITS: { id: string; name: string; frame: string; edge: string; glow: string; need: number; hard?: boolean; gold?: boolean; backstage?: boolean; golden?: boolean; mission?: boolean }[] = [
  { id: 'classic', name: 'CLASSIC', frame: '#ffe9a8', edge: '#2a1c12', glow: '#ffd34d', need: 0 },
  { id: 'neon', name: 'NEON', frame: '#5fe0e0', edge: '#0b3a44', glow: '#5fe0e0', need: 2500 },
  { id: 'fiesta', name: 'FIESTA', frame: '#ff8cc6', edge: '#4a1030', glow: '#ff8cc6', need: 5000 },
  { id: 'metal', name: 'HEAVY METAL', frame: '#ff4d4d', edge: '#160608', glow: '#ff2d3d', need: 0, hard: true },
  { id: 'lucha', name: 'LUCHA', frame: '#ffd34d', edge: '#0e3d2c', glow: '#3dff9a', need: 0, gold: true },
  { id: 'mariachi', name: 'MARIACHI', frame: '#ff6b3c', edge: '#3a1408', glow: '#ffb648', need: 0, backstage: true },
  { id: 'golden', name: 'GOLDEN', frame: '#ffe066', edge: '#5a3a00', glow: '#ffd700', need: 0, golden: true },
  { id: 'campeon', name: 'CAMPEON', frame: '#7fe08a', edge: '#0e3d2c', glow: '#9dffbf', need: 0, mission: true },
]
const UNLOCK_LABELS: Record<string, string> = {
  neon: 'NEON OUTFIT',
  fiesta: 'FIESTA OUTFIT',
  metal: 'HEAVY METAL OUTFIT',
  lucha: 'LUCHA OUTFIT',
  mariachi: 'MARIACHI OUTFIT',
  golden: 'GOLDEN OUTFIT',
  campeon: 'CAMPEON OUTFIT',
  nightmare: 'NIGHTMARE MODE',
}

// Achievements: saved on this device (tittar-ach) and listed in the TOP 10 card.
const ACH_DEFS: { id: string; name: string; desc: string }[] = [
  { id: 'first', name: 'FIRST CATCH', desc: 'Win a hunt.' },
  { id: 'nostroke', name: 'CLEAN HEART', desc: 'Win a hunt with zero strokes.' },
  { id: 'combo5', name: 'COMBO MASTER', desc: 'Reach a x5 combo.' },
  { id: 'speed', name: 'SPEED DEMON', desc: 'Win a hunt in 60 seconds or less.' },
  { id: 'lightning', name: 'LIGHTNING HUNT', desc: `Catch every Torta within ${LIGHTNING_SPAN} seconds of the first catch.` },
  { id: 'top10', name: 'BOARD CRASHER', desc: 'Place a score in the Top 10.' },
  { id: 'allmodes', name: 'ALL ROUNDS', desc: 'Place in the Top 10 on Relaxed, Normal, Hard and Nightmare.' },
  { id: 'gold', name: 'GOLDEN DAY', desc: 'Earn a gold Daily Hunt medal.' },
  { id: 'nightmare', name: 'NIGHTMARE CLEARED', desc: 'Win a hunt on Nightmare.' },
  { id: 'mercado', name: 'MARKET RUN', desc: 'Win a hunt on El Mercado.' },
  { id: 'backstage', name: 'BACKSTAGE PASS', desc: 'Win a hunt on Backstage.' },
  { id: 'afterparty', name: 'AFTERPARTY ANIMAL', desc: 'Win a hunt on Afterparty.' },
  { id: 'bossrush', name: 'BOSS RUSH CHAMP', desc: 'Win a Boss Rush.' },
  { id: 'endless', name: 'ENDLESS HUNTER', desc: 'Finish an Endless Hunt.' },
  { id: 'goldentaco', name: 'GOLDEN TACO', desc: 'Find the hidden golden taco on a map.' },
  { id: 'missions', name: 'DAILY HERO', desc: 'Finish all 3 daily missions in one day.' },
]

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
const TORTA_DEFS: { name: string; img: ImgKey; color: string; king?: boolean; pounder?: boolean; loca?: boolean; twins?: boolean; abuela?: boolean; voice?: string }[] = [
  { name: 'ROSITA', img: 'torta1', color: '#ff8cc6' },
  { name: 'VERÓNICA', img: 'torta2', color: '#7fe08a' },
  { name: 'DORITA', img: 'torta1', color: '#ffb648' },
  { name: 'VIOLETA', img: 'torta2', color: '#b48cff' },
  { name: 'CELESTE', img: 'torta1', color: '#5fe0e0' },
  { name: 'KING TORTA', img: 'king', color: '#ffd34d', king: true, voice: 'king' },
  { name: 'TORTA POUNDER', img: 'pounder', color: '#5fb0ff', pounder: true, voice: 'pounder' },
  { name: 'TORTA LOCA', img: 'torta2', color: '#ff5a3c', loca: true, voice: 'torta3' },
  { name: 'TORTA TWINS', img: 'torta1', color: '#b8ff5c', twins: true, voice: 'torta2' },
  { name: 'TORTA ABUELA', img: 'torta2', color: '#e6b07a', abuela: true, voice: 'torta3' },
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

// Torta Abuela: uses the torta3 clips with a lower, slower voice.
const ABUELA_VOICE = { pitch: 0.78, rate: 0.88 }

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

// Daily missions: three small tasks each day, the same for everyone.
interface MissionDef {
  id: string
  text: string
  target: number
  reward: number
}
const MISSION_DEFS: MissionDef[] = [
  { id: 'catches', text: 'Catch 5 Tortas', target: 5, reward: 150 },
  { id: 'snacks', text: 'Grab 8 snacks', target: 8, reward: 150 },
  { id: 'tacos', text: 'Shoot 30 tacos', target: 30, reward: 150 },
  { id: 'combo3', text: 'Reach a x3 combo', target: 1, reward: 150 },
  { id: 'bacon2', text: 'Shoot 2 bacon slices', target: 2, reward: 150 },
  { id: 'pinata', text: 'Break a piñata', target: 1, reward: 150 },
  { id: 'nostroke', text: 'Win with no strokes', target: 1, reward: 200 },
  { id: 'fast', text: 'Win in 1:30 or less', target: 1, reward: 200 },
]

const TOWER_ACCENTS = ['#ff2d3d', '#ff9d2e', '#ffd34d', '#b44dff']
const CAR_TONES = ['#c8402f', '#2f8f8a', '#e3b23c', '#3e5fa8', '#d6d6d6', '#7b4a9e']
const ITEM_COLORS: Record<ItemKind, string[]> = {
  cheetos: ['#ff9d2e', '#e33b2e', '#ffd84d', '#ff6a1e'],
  michelada: ['#3a7bd5', '#ff6b2c', '#ffd84d', '#e8f1ff'],
  churros: ['#c9802e', '#ffe9a8', '#8a4b22', '#fff3c4'],
  salsa: ['#d9382b', '#5eb130', '#ffe066', '#f2e2c4'],
  agua: ['#6ed0ff', '#bfe4ff', '#7fe08a', '#ffffff'],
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
let pinatas: Pinata[] = [] // shoot one and it drops a free snack
let particles: Particle[] = []
let texts: FloatText[] = []
const inv: Record<ItemKind, number> = { cheetos: 0, michelada: 0, churros: 0, salsa: 0, agua: 0 }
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
// In-app browsers such as Facebook and Messenger on a phone can keep the page
// in portrait when the phone turns. In those apps the game turns its own
// screen 90 degrees for play so it still fills the phone held sideways.
let sideways = false
const IN_APP_UA = /FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|; wv\)/i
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
let freezeT = 0 // Churros: Tortas frozen in place
let salsaT = 0 // Salsa: wide tacos
let firstCatchAt = -1 // elapsed time of the first Torta catch in a run
let catchSpan = 0 // seconds between the first catch and catching every Torta
let tutorialDoneT = 0 // short pause after the tutorial catch before going back to the title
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
let backWin = false // true after a win on Backstage: unlocks the MARIACHI outfit
let nightmareRound = 1 // Nightmare endless rounds: each next round adds a Torta and less time
let extraTortas = 0 // extra classic Tortas added to the current Nightmare round
let timeAttack = false // Time Attack toggle on the title screen
let runTimeAttack = false // true if the current run is Time Attack
let taTime = TIME_ATTACK_TIME // seconds left in a Time Attack run
let tutorial = false // true during the practice run
let tutorialStep = 0
let tutorialMoved = 0
let tutorialLastX = 0
let tutorialLastY = 0
let achievements: Record<string, boolean> = {}
let justAch: string[] = []
let nextTortaId = 100 // id for small Tortas born from the Twins split
let captionT = 0
let goldenTaco: { x: number; y: number; taken: boolean; phase: number } | null = null
let goldenFound = false // found the hidden golden taco once: unlocks the GOLDEN outfit
let missionWin = false // finished all 3 daily missions once: unlocks the CAMPEON outfit
let bossRush = false // Boss Rush toggle on the title screen
let endlessHunt = false // Endless Hunt toggle on the title screen
let runBossRush = false // true if the current run is Boss Rush
let runEndless = false // true if the current run is Endless Hunt
let bossStage = 0 // Boss Rush: 0 = King only, 1 = Pounder arrived, 2 = both caught
let bossPending = false
let bossSpawnT = 0
let finalSlowT = 0 // slow-motion finish timer
let finalFocus = { x: 0, y: 0 }
let runId = '' // id of this run, so the world board replaces a re-saved name
let runStartUnlocked: string[] = []
let lastRunSeed = 0
let challenge: { seed: number; by: string; score: number; timeMs: number } | null = null
let runChallenge = false
let challengeWon: boolean | null = null
let missions: { day: string; progress: Record<string, number>; done: Record<string, boolean> } = { day: '', progress: {}, done: {} }
let justMissions: string[] = []
let worldBoard: { top: BoardRow[]; today: BoardRow[]; wins: number; players: number } | null = null
let worldBoardState: 'idle' | 'loading' | 'ok' | 'off' = 'idle'
let worldRank = 0
const settings: Settings = {
  music: 1,
  voice: 1,
  sfx: 1,
  reduceMotion: false,
  captions: false,
  keys: { shoot: 'Space', pause: 'KeyP', mute: 'KeyM', full: 'KeyF' },
}
try {
  best = Number(localStorage.getItem('tittar-best') ?? 0) || 0
  bestTime = Number(localStorage.getItem('tittar-best-time') ?? 0) || 0
  hardWin = localStorage.getItem('tittar-hardwin') === '1'
  const savedDiff = localStorage.getItem('tittar-diff')
  if (savedDiff === 'relaxed' || savedDiff === 'normal' || savedDiff === 'hard') difficulty = savedDiff
  else if (savedDiff === 'nightmare' && hardWin) difficulty = 'nightmare'
  const savedStage = localStorage.getItem('tittar-stage')
  if (savedStage === 'festival' || savedStage === 'backstage' || savedStage === 'mercado' || savedStage === 'afterparty') stage = savedStage
  rushMode = localStorage.getItem('tittar-rush') === '1'
  timeAttack = localStorage.getItem('tittar-timeattack') === '1'
  bossRush = localStorage.getItem('tittar-bossrush') === '1'
  endlessHunt = localStorage.getItem('tittar-endless') === '1'
  goldenFound = localStorage.getItem('tittar-golden') === '1'
  missionWin = localStorage.getItem('tittar-campeon') === '1'
  if (timeAttack) {
    rushMode = false
    bossRush = false
    endlessHunt = false
  } else if (bossRush) {
    rushMode = false
    endlessHunt = false
  } else if (endlessHunt) {
    rushMode = false
    bossRush = false
  }
  try {
    const rawMissions = JSON.parse(localStorage.getItem('tittar-missions') || '{}') as { day?: unknown; progress?: unknown; done?: unknown }
    if (rawMissions && typeof rawMissions === 'object') {
      missions = {
        day: typeof rawMissions.day === 'string' ? rawMissions.day : '',
        progress: rawMissions.progress && typeof rawMissions.progress === 'object' ? (rawMissions.progress as Record<string, number>) : {},
        done: rawMissions.done && typeof rawMissions.done === 'object' ? (rawMissions.done as Record<string, boolean>) : {},
      }
    }
  } catch {
    // ignore bad mission data
  }
  backWin = localStorage.getItem('tittar-backwin') === '1'
  nightmareRound = Math.max(1, Math.floor(Number(localStorage.getItem('tittar-nmround') || '1')) || 1)
  const savedOutfit = localStorage.getItem('tittar-outfit')
  if (savedOutfit && OUTFITS.some((o) => o.id === savedOutfit)) outfitId = savedOutfit
  lastName = (localStorage.getItem('tittar-name') || 'TIT').slice(0, 3).toUpperCase()
  const rawScores: unknown = JSON.parse(localStorage.getItem('tittar-scores') || '[]')
  if (Array.isArray(rawScores)) scores = rawScores.filter((r) => r && typeof (r as ScoreRow).score === 'number').slice(0, 10)
  const rawDaily: unknown = JSON.parse(localStorage.getItem('tittar-daily') || '{}')
  if (rawDaily && typeof rawDaily === 'object' && !Array.isArray(rawDaily)) dailyMedals = rawDaily as Record<string, DailyRecord>
  const rawAch: unknown = JSON.parse(localStorage.getItem('tittar-ach') || '{}')
  if (rawAch && typeof rawAch === 'object' && !Array.isArray(rawAch)) {
    for (const [k, v] of Object.entries(rawAch as Record<string, unknown>)) if (v === true) achievements[k] = true
  }
  const rawOpts = JSON.parse(localStorage.getItem('tittar-opts') || '{}') as Partial<Settings>
  if (typeof rawOpts.music === 'number') settings.music = Math.min(1, Math.max(0, rawOpts.music))
  if (typeof rawOpts.voice === 'number') settings.voice = Math.min(1, Math.max(0, rawOpts.voice))
  if (typeof rawOpts.sfx === 'number') settings.sfx = Math.min(1, Math.max(0, rawOpts.sfx))
  if (typeof rawOpts.reduceMotion === 'boolean') settings.reduceMotion = rawOpts.reduceMotion
  if (typeof rawOpts.captions === 'boolean') settings.captions = rawOpts.captions
  if (rawOpts.keys && typeof rawOpts.keys === 'object') {
    const rk = rawOpts.keys as Partial<Record<KeyAction, unknown>>
    for (const action of ['shoot', 'pause', 'mute', 'full'] as KeyAction[]) {
      if (typeof rk[action] === 'string' && rk[action]) settings.keys[action] = rk[action] as string
    }
  }
} catch {
  best = 0
}
if (!outfitUnlocked(outfitId)) outfitId = 'classic'
ensureMissions()

// True when a gold Daily Hunt medal has been earned (unlocks the LUCHA outfit).
function goldMedalEarned(): boolean {
  return Object.values(dailyMedals).some((r) => r && r.medal === 'gold')
}

// Is this outfit unlocked by best score, a Hard win, a gold medal or a Backstage win?
function outfitUnlocked(id: string, scoreBest = best, wonHard = hardWin, hasGold = goldMedalEarned(), wonBack = backWin, hasGolden = goldenFound, hasMission = missionWin): boolean {
  const o = OUTFITS.find((x) => x.id === id)
  if (!o) return false
  if (o.hard) return wonHard
  if (o.gold) return hasGold
  if (o.backstage) return wonBack
  if (o.golden) return hasGolden
  if (o.mission) return hasMission
  return scoreBest >= o.need
}

// All unlock keys for a given best score, Hard win, gold medal, Backstage, golden taco and missions.
function unlockedKeys(scoreBest = best, wonHard = hardWin, hasGold = goldMedalEarned(), wonBack = backWin, hasGolden = goldenFound, hasMission = missionWin): string[] {
  const keys = OUTFITS.filter((o) => (o.hard ? wonHard : o.gold ? hasGold : o.backstage ? wonBack : o.golden ? hasGolden : o.mission ? hasMission : scoreBest >= o.need)).map((o) => o.id)
  if (wonHard) keys.push('nightmare')
  return keys
}

// Achievements: mark one as earned and remember it for the win card.
function unlockAch(id: string): void {
  if (achievements[id]) return
  achievements[id] = true
  justAch.push(id)
  try {
    localStorage.setItem('tittar-ach', JSON.stringify(achievements))
  } catch {
    // ignore storage failures
  }
}

// Short label for a key code, e.g. KeyQ -> Q, Space -> Space.
function keyLabel(code: string): string {
  if (code === 'Space') return 'Space'
  if (code === 'ArrowUp') return '↑'
  if (code === 'ArrowDown') return '↓'
  if (code === 'ArrowLeft') return '←'
  if (code === 'ArrowRight') return '→'
  if (code === 'Escape') return 'Esc'
  if (code === 'Enter') return 'Enter'
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift'
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl'
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt'
  return code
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

let audioHidden = false

function ensureAudio() {
  // iPhone Safari can keep an old AudioContext silent after the page was hidden
  // (lock screen, app switch). Build a fresh one on the next tap.
  if (ac && audioHidden) {
    audioHidden = false
    resetAudioContext()
  }
  if (!ac) {
    try {
      ac = new AudioContext()
    } catch {
      ac = null
    }
  }
  if (ac) {
    // iPhone Safari also uses 'interrupted' (not only 'suspended') after a call or lock.
    const state = ac.state as string
    if (state !== 'running' && state !== 'closed' && !paused) {
      try {
        const p = ac.resume()
        if (p && typeof p.catch === 'function') p.catch(() => undefined)
      } catch {
        // audio resume is optional
      }
    }
  }
  ensureBuses()
  decodeSamples()
  prefetchVoiceClips()
}

// Throw away an audio context that iPhone Safari left silent, keeping the
// decoded voice clips (AudioBuffers work in any context).
function resetAudioContext() {
  const old = ac
  ac = null
  cancelSpeech()
  metalBus = null
  worldBus = null
  musicGain = null
  sfxGain = null
  voiceTitGain = null
  voiceWorldGain = null
  outBus = null
  musicTarget = -1
  try {
    void old?.close()
  } catch {
    // already closed
  }
}

// Real recordings for the Tortas' pig oinks and burps (CC0, see README).
const samples: { oink: AudioBuffer | null; burp: AudioBuffer | null } = { oink: null, burp: null }
const rawSamples: { oink: ArrayBuffer | null; burp: ArrayBuffer | null } = { oink: null, burp: null }
const samplePending: { oink: boolean; burp: boolean } = { oink: false, burp: false }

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
    if (!data || samples[key] || samplePending[key]) return
    samplePending[key] = true
    try {
      const copy = data.slice(0)
      ac!.decodeAudioData(copy, (buf) => {
        samples[key] = buf
        samplePending[key] = false
      }, () => {
        samplePending[key] = false
        // keep the synth fallback
      })
    } catch {
      samplePending[key] = false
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
const VOICE_CLIP_SET = new Set(VOICE_CLIP_IDS)
const voiceDecodeQueue: string[] = []
const voiceDecodeWaiters = new Map<string, { promise: Promise<AudioBuffer | null>; resolve: (buf: AudioBuffer | null) => void }>()
let voiceDecoding = false
let voicePrefetchStarted = false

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
  prefetchVoiceClips()
}

// Decode one clip. iPhone Safari fails or crashes when many clips decode at
// once, so every clip goes through one queue, one file at a time.
async function decodeClipBuffer(id: string): Promise<AudioBuffer | null> {
  if (voiceClips[id]) return voiceClips[id]
  if (!ac) return null
  let raw = rawVoiceClips[id]
  if (!raw) {
    try {
      const res = await fetch(`/audio/voice/${id}.mp3`)
      if (!res.ok) return null
      raw = await res.arrayBuffer()
      rawVoiceClips[id] = raw
    } catch {
      return null
    }
  }
  const data = raw
  const ctx = ac
  return new Promise((resolve) => {
    let settled = false
    const finish = (buf: AudioBuffer | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      if (buf) voiceClips[id] = buf
      resolve(buf)
    }
    // Some iPhone versions never call back after an audio interruption.
    const timer = window.setTimeout(() => finish(null), 4000)
    try {
      ctx.decodeAudioData(data.slice(0), (buf) => finish(buf), () => finish(null))
    } catch {
      finish(null)
    }
  })
}

async function pumpVoiceDecode() {
  if (voiceDecoding) return
  voiceDecoding = true
  while (voiceDecodeQueue.length) {
    const id = voiceDecodeQueue.shift()!
    const entry = voiceDecodeWaiters.get(id)
    if (!entry) continue
    let buf: AudioBuffer | null = null
    try {
      buf = await decodeClipBuffer(id)
    } catch {
      buf = null
    }
    if (voiceDecodeWaiters.get(id) === entry) voiceDecodeWaiters.delete(id)
    entry.resolve(buf)
    // Let the phone breathe between decodes.
    await new Promise((r) => window.setTimeout(r, 15))
  }
  voiceDecoding = false
}

// Decode a clip. `urgent` clips (the line that is about to play) go to the front.
function decodeVoiceClip(id: string, urgent = false): Promise<AudioBuffer | null> {
  if (voiceClips[id]) return Promise.resolve(voiceClips[id])
  if (!ac) return Promise.resolve(null)
  let entry = voiceDecodeWaiters.get(id)
  if (!entry) {
    let resolve!: (buf: AudioBuffer | null) => void
    const promise = new Promise<AudioBuffer | null>((res) => {
      resolve = res
    })
    entry = { promise, resolve }
    voiceDecodeWaiters.set(id, entry)
    voiceDecodeQueue.push(id)
  }
  if (urgent) {
    const at = voiceDecodeQueue.indexOf(id)
    if (at > 0) {
      voiceDecodeQueue.splice(at, 1)
      voiceDecodeQueue.unshift(id)
    }
  }
  void pumpVoiceDecode()
  return entry.promise
}

// Decode all voice clips in the background, one at a time.
function prefetchVoiceClips() {
  if (!ac || voicePrefetchStarted) return
  voicePrefetchStarted = true
  for (const id of VOICE_CLIP_IDS) {
    if (!voiceClips[id]) void decodeVoiceClip(id)
  }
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
let metalStepLen = METAL_STEP // Afterparty plays the same band faster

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
// AFTERPARTY: a second, brighter riff in A for the afterparty stage.
const AFTERPARTY_RIFF: [number, MetalNote, number, boolean][] = [
  [0, 'A', 1, false], [1, 'A', 1, false], [2, 'A', 1, false], [3, 'A', 1, false],
  [4, 'A', 2, true], [6, 'C', 2, true],
  [8, 'D', 1, false], [9, 'D', 1, false], [10, 'D', 1, false], [11, 'D', 1, false],
  [12, 'C', 2, true], [14, 'A', 2, true],
  [16, 'A', 1, false], [17, 'A', 1, false], [18, 'A', 1, false], [19, 'A', 1, false],
  [20, 'G', 2, true], [22, 'F', 2, true],
  [24, 'G', 2, true], [26, 'A', 2, true], [28, 'C', 2, true], [30, 'E', 2, true],
]
const AFTERPARTY_RIFF_BY_STEP = new Map<number, [MetalNote, number, boolean]>()
for (const [step, chord, len, accent] of AFTERPARTY_RIFF) AFTERPARTY_RIFF_BY_STEP.set(step, [chord, len, accent])

function metalTick() {
  const s = metalStepIdx
  // Blast beat: alternate kick and snare on every 16th note.
  if (s % 2 === 0) metalKick(0.2 * METAL_GAIN)
  else metalSnare(0.16 * METAL_GAIN)
  // Ride cymbal on every 8th note, crash cymbal at the top of each bar.
  if (s % 2 === 0) metalHat((s % 4 === 0 ? 0.055 : 0.04) * METAL_GAIN, 0.05)
  if (s === 0 || s === 16) metalCrash(0.14 * METAL_GAIN)
  // Guitar riff.
  const n = (stage === 'afterparty' ? AFTERPARTY_RIFF_BY_STEP : METAL_RIFF_BY_STEP).get(s)
  if (n) {
    const dur = n[1] * metalStepLen * (n[2] ? 0.92 : 0.62)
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
  metalStepLen = stage === 'afterparty' ? 60 / 206 / 4 : METAL_STEP
  let guard = 0
  withBus(metalBus, () => {
    while (metalAcc >= metalStepLen && guard < 6) {
      metalAcc -= metalStepLen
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
  // A piñata breaks open and drops a free snack.
  pinata: () => {
    if (barnSolo) return
    withBus(worldBus, () => {
      noiseBurst(0.14, 0.1, 0, 2600, 1.0)
      tone(660, 1320, 0.16, 'triangle', 0.12, 0.03)
      tone(990, 1480, 0.14, 'triangle', 0.09, 0.14)
    })
  },
  // Churros: a cold icy shimmer.
  freeze: () => {
    tone(1500, 880, 0.2, 'sine', 0.1)
    noiseBurst(0.12, 0.04, 0, 6200, 2.2)
  },
  // Torta Twins split into two.
  twin: () => {
    if (barnSolo) return
    withBus(worldBus, () => {
      tone(520, 900, 0.12, 'square', 0.06)
      tone(720, 1100, 0.14, 'square', 0.06, 0.1)
    })
  },
  // Last Torta caught: a big rising cheer under the slow motion.
  finalCatch: () => {
    ;[392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.17, i * 0.07))
    noiseBurst(0.5, 0.08, 0.1, 5200, 0.4)
  },
  // Hidden golden taco: bright coin-like sparkle.
  golden: () => {
    ;[1046, 1318, 1568, 2093].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.16, i * 0.07))
  },
  // Torta Abuela throws her heavy rolling pin.
  rodilloThrow: () => {
    if (barnSolo) return
    withBus(worldBus, () => {
      noiseBurst(0.18, 0.06, 0, 700, 1.2)
      tone(320, 180, 0.12, 'triangle', 0.06)
    })
  },
}

// ---------- world generation ----------

function resetWorld(seed?: number) {
  // Daily Hunt and challenge links pass a seed here, so every player gets the same map.
  lastRunSeed = seed ?? ((Math.random() * 1e9) | 0)
  const rng = mulberry32(lastRunSeed)
  obstacles = []
  items = []
  tacos = []
  chanclas = []
  pinatas = []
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
  goldenTaco = null
  finalSlowT = 0
  finalFocus = { x: player.x, y: player.y }
  bossStage = 0
  bossPending = false
  bossSpawnT = 0
  justMissions = []
  worldRank = 0
  challengeWon = null
  spicyT = 0
  boostT = 0
  shieldT = 0
  radarT = 0
  freezeT = 0
  salsaT = 0
  firstCatchAt = -1
  catchSpan = 0
  combo = 0
  comboT = 0
  bestCombo = 0
  kingBonus = false
  pounderBonus = false
  noStrokeBonus = false
  lastBonusTotal = 0
  justUnlocked = []
  justAch = []
  lastMedal = null
  lastMedalNew = false
  pendingScore = null
  lastSavedName = ''
  fireHeld = false
  inv.cheetos = 0
  inv.michelada = 0
  inv.churros = 0
  inv.salsa = 0
  inv.agua = 0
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
  } else if (stage === 'mercado') {
    // EL MERCADO: snack stands act as walls and split the floor into narrow aisles.
    for (let i = 0; i < 9; i++) {
      const vertical = rng() < 0.32
      if (vertical) tryPlace('stand', 64, 220 + rng() * 120, 10, i)
      else tryPlace('stand', 250 + rng() * 150, 64, 10, i)
    }
    for (let i = 0; i < 4; i++) {
      tryPlace('tower', 150 + rng() * 80, 108 + rng() * 56, 10, Math.floor(rng() * TOWER_ACCENTS.length))
    }
    for (let i = 0; i < 4; i++) {
      const vertical = rng() < 0.5
      tryPlace('car', vertical ? 58 : 112, vertical ? 112 : 58, 4, Math.floor(rng() * CAR_TONES.length))
    }
    for (let i = 0; i < 6; i++) {
      tryPlace('tree', 54, 54, 0, Math.floor(rng() * 3))
    }
  } else if (stage === 'afterparty') {
    // AFTERPARTY: neon bar stands and glowing lanes around the dance floor.
    for (let i = 0; i < 7; i++) {
      const vertical = rng() < 0.35
      if (vertical) tryPlace('wall', 58, 210 + rng() * 130, 10, i)
      else tryPlace('wall', 240 + rng() * 150, 58, 10, i)
    }
    for (let i = 0; i < 6; i++) {
      const vertical = rng() < 0.3
      if (vertical) tryPlace('stand', 64, 200 + rng() * 110, 10, i)
      else tryPlace('stand', 230 + rng() * 140, 64, 10, i)
    }
    for (let i = 0; i < 4; i++) {
      tryPlace('tower', 150 + rng() * 80, 108 + rng() * 56, 10, Math.floor(rng() * TOWER_ACCENTS.length))
    }
    for (let i = 0; i < 4; i++) {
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
  // Nightmare endless rounds add one extra classic Torta for each round after the first.
  // Boss Rush starts with the King Torta only; the Torta Pounder comes next.
  const defs = runBossRush ? [TORTA_DEFS.find((d) => d.king) ?? TORTA_DEFS[5]] : [...TORTA_DEFS]
  if (!runBossRush) {
    for (let e = 0; e < extraTortas; e++) {
      const base = TORTA_DEFS[e % 5]
      defs.push({ name: base.name, img: base.img, color: base.color, voice: `torta${(e % 5) + 1}` })
    }
  }
  const tortaSpots: { x: number; y: number }[] = []
  for (let i = 0; i < defs.length; i++) {
    for (let tries = 0; tries < 900; tries++) {
      const x = 140 + rng() * (WORLD_W - 280)
      const y = 140 + rng() * (WORLD_H - 280)
      const dStart = Math.hypot(x - player.x, y - player.y)
      if (dStart < 560 || dStart > 1750) continue
      if (hitsObstacle(x, y, 52)) continue
      if (tortaSpots.some((s) => Math.hypot(s.x - x, s.y - y) < 420)) continue
      tortaSpots.push({ x, y })
      break
    }
    if (tortaSpots.length <= i) {
      // Fallback: any free spot away from the other Tortas.
      for (let tries = 0; tries < 500 && tortaSpots.length <= i; tries++) {
        const x = 140 + rng() * (WORLD_W - 280)
        const y = 140 + rng() * (WORLD_H - 280)
        if (hitsObstacle(x, y, 52)) continue
        if (tortaSpots.some((s) => Math.hypot(s.x - x, s.y - y) < 200)) continue
        tortaSpots.push({ x, y })
      }
      if (tortaSpots.length <= i) tortaSpots.push({ x: 200 + (i % 8) * 280, y: 200 + Math.floor(i / 8) * 280 })
    }
  }
  defs.forEach((def, i) => {
    const s = tortaSpots[i]
    const voice = def.king ? KING_VOICE : def.pounder ? POUNDER_VOICE : def.abuela ? ABUELA_VOICE : TORTA_VOICES[i % TORTA_VOICES.length]
    tortas.push({
      id: i,
      name: def.name,
      img: def.img,
      king: !!def.king,
      pounder: !!def.pounder,
      abuela: !!def.abuela,
      loca: !!def.loca,
      twins: !!def.twins,
      small: false,
      split: false,
      respawnT: 0,
      voiceKey: def.voice ?? `torta${(i % TORTA_VOICES.length) + 1}`,
      x: s.x,
      y: s.y,
      tx: s.x,
      ty: s.y,
      caught: false,
      discovered: rushMode && !timeAttack && !tutorial, // Torta Rush: every Torta starts awake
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

  // Snacks: 12 Cheetos, 12 Micheladas and 4 each of Churros, Salsa and Agua fresca.
  const spots: { x: number; y: number }[] = []
  const pickSpot = (minFromStart: number) => {
    for (let tries = 0; tries < 500; tries++) {
      const x = 90 + rng() * (WORLD_W - 180)
      const y = 90 + rng() * (WORLD_H - 180)
      if (Math.hypot(x - player.x, y - player.y) < minFromStart) continue
      if (hitsObstacle(x, y, 48)) continue
      if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 155)) continue
      spots.push({ x, y })
      return
    }
    spots.push({ x: 120 + rng() * (WORLD_W - 240), y: 120 + rng() * (WORLD_H - 240) })
  }
  // Shuffle kinds so all snacks are spread evenly.
  const kinds: ItemKind[] = []
  for (let i = 0; i < ITEMS_PER_KIND; i++) kinds.push('cheetos', 'michelada')
  for (let i = 0; i < 4; i++) kinds.push('churros', 'salsa', 'agua')
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
  }
  for (let i = 0; i < kinds.length; i++) pickSpot(i < 3 ? 340 : 220)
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

  // Piñatas: shoot one and it drops a free random snack.
  for (let i = 0; i < PINATA_COUNT; i++) {
    for (let tries = 0; tries < 400; tries++) {
      const x = 160 + rng() * (WORLD_W - 320)
      const y = 160 + rng() * (WORLD_H - 320)
      if (Math.hypot(x - player.x, y - player.y) < 520) continue
      if (hitsObstacle(x, y, 60)) continue
      if (pinatas.some((p) => Math.hypot(p.x - x, p.y - y) < 420)) continue
      if (tortas.some((t) => Math.hypot(t.x - x, t.y - y) < 140)) continue
      pinatas.push({ x, y, phase: rng() * TAU, tone: i })
      break
    }
  }

  // Hidden golden taco: one per map, away from the start. Walk into it or shoot it.
  if (!tutorial) {
    for (let tries = 0; tries < 600; tries++) {
      const x = 140 + rng() * (WORLD_W - 280)
      const y = 140 + rng() * (WORLD_H - 280)
      if (Math.hypot(x - player.x, y - player.y) < 520) continue
      if (hitsObstacle(x, y, 36)) continue
      if (tortas.some((t) => Math.hypot(t.x - x, t.y - y) < 140)) continue
      if (pinatas.some((p) => Math.hypot(p.x - x, p.y - y) < 180)) continue
      goldenTaco = { x, y, taken: false, phase: rng() * TAU }
      break
    }
  }

  // Tutorial: a calm practice world with one Torta and two snacks close to TIT-TAR.
  if (tutorial) {
    goldenTaco = null
    tortas.splice(1)
    const t0 = tortas[0]
    if (t0) {
      t0.x = clamp(player.x + 300, 160, WORLD_W - 160)
      t0.y = clamp(player.y - 130, 160, WORLD_H - 160)
      resolveObstacles(t0, 32)
      t0.tx = t0.x
      t0.ty = t0.y
      t0.discovered = true
      t0.caught = false
      t0.split = false
      t0.specialT = 999
    }
    const nearCheetos = items.find((it) => it.kind === 'cheetos')
    const nearMichelada = items.find((it) => it.kind === 'michelada')
    const near: [Item | undefined, number, number][] = [
      [nearCheetos, -230, 60],
      [nearMichelada, 150, 200],
    ]
    for (const [it, dx, dy] of near) {
      if (!it) continue
      it.x = clamp(player.x + dx, 100, WORLD_W - 100)
      it.y = clamp(player.y + dy, 100, WORLD_H - 100)
      if (hitsObstacle(it.x, it.y, 34)) {
        it.x = player.x + dx * 0.45
        it.y = player.y + dy * 0.45
      }
    }
    bacons = bacons.filter((b) => Math.hypot(b.x - player.x, b.y - player.y) > 650)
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

// Confetti burst: bright paper bits that fall for a moment.
function spawnConfetti(x: number, y: number, n = 36) {
  const colors = ['#ffd34d', '#ff5fd2', '#5fe0e0', '#7fe08a', '#ff8cc6', '#ffffff', '#ff9d2e']
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU
    const v = 140 + Math.random() * 240
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 130,
      life: 0.9 + Math.random() * 0.8,
      max: 1.7,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 4 + Math.random() * 5,
      confetti: true,
      spin: Math.random() * TAU,
    })
  }
}

function addText(x: number, y: number, text: string, color: string, big = false) {
  texts.push({ x, y, text, color, life: big ? 1.6 : 1.2, max: big ? 1.6 : 1.2, big })
}

// Captions option: show each spoken line as text at the bottom of the screen.
function showCaption(text: string, sec?: number) {
  if (!settings.captions) return
  captionsEl.textContent = text
  captionsEl.classList.add('on')
  captionT = sec ?? clamp(1.2 + text.length * 0.05, 1.6, 5)
}

function updateCaptions(dt: number) {
  if (captionT > 0) {
    captionT -= dt
    if (captionT <= 0) captionsEl.classList.remove('on')
  }
}

function shoot() {
  player.cool = FIRE_COOLDOWN
  // Spicy tacos split into three shots for a few seconds. Salsa makes each taco wide.
  const angles = spicyT > 0 ? [-0.17, 0, 0.17] : [0]
  const wide = salsaT > 0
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
      wide,
    })
  }
  missionAdd('tacos', angles.length)
  const dx = Math.cos(player.aim)
  const dy = Math.sin(player.aim)
  spawnParticles(player.x + dx * 48, player.y - 12 + dy * 46, spicyT > 0 ? ['#ff6b2c', '#ffd84d', '#ff2d2d'] : ['#ffe066', '#f7b733'], 3, 70)
  sfx.shoot()
}

function speakTitTar(text: string) {
  if (muted || bubblesMuted) return
  showCaption(text)
  const id = text === '¡Cheetos! ¡Sí!' ? 'tit-cheetos' : 'tit-michelada'
  if (queueVoiceClip(id, 2)) return
  bubbleSpeak(text, 0.6, 1.0) // browser voice fallback
}

// A recorded TIT-TAR line for key moments (low timer, catch, stroke, win).
// It plays even while the other chatter is paused, and uses the browser voice
// only when the recorded clip is missing.
function speakTitClip(id: string, text: string, pitch = 0.62, rate = 1.0, maxQueued = 2) {
  if (muted) return
  showCaption(text)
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
  showCaption(text)
  if (queueVoiceClip(`${t.voiceKey}-${suffix}`, maxQueued)) return
  bubbleSpeak(text, t.voicePitch, t.voiceRate)
}

function collectItem(item: Item) {
  item.taken = true
  inv[item.kind]++
  missionAdd('snacks', 1)
  score += 50
  // Every snack gives a power-up and resets the hunt timer.
  if (item.kind === 'cheetos') spicyT = SPICY_TIME
  else if (item.kind === 'michelada') boostT = BOOST_TIME
  else if (item.kind === 'churros') freezeT = FREEZE_TIME
  else if (item.kind === 'salsa') salsaT = SALSA_TIME
  if (item.kind === 'agua') {
    // Agua fresca adds 5 seconds above the full snack timer (or to the Time Attack clock).
    if (runTimeAttack) taTime += AGUA_BONUS
    else huntT = huntLimit + AGUA_BONUS
  } else if (!runTimeAttack) {
    huntT = huntLimit
  }
  radarT = RADAR_TIME
  const snackText: Record<ItemKind, [string, string, string]> = {
    cheetos: ['+50 ¡CHEETOS!', '🌶 TRIPLE TACO!', '#ff9d2e'],
    michelada: ['+50 ¡MICHELADA!', '⚡ SPEED BOOST!', '#6ed0ff'],
    churros: ['+50 ¡CHURROS!', '❄ FREEZE TORTAS!', '#bfe4ff'],
    salsa: ['+50 ¡SALSA!', '🥣 WIDE TACO!', '#ff6b6b'],
    agua: ['+50 ¡AGUA FRESCA!', '💧 +5 SECONDS!', '#6ed0ff'],
  }
  const [mainText, powerText, powerColor] = snackText[item.kind]
  spawnParticles(item.x, item.y, ITEM_COLORS[item.kind], 12, 210)
  addText(item.x, item.y - 28, mainText, '#fff3c4')
  addText(item.x, item.y - 54, powerText, powerColor)
  addText(item.x, item.y - 80, '📡 TORTA RADAR!', '#b48cff')
  bumpStat(item.kind)
  sfx.collect()
  sfx.power()
  if (item.kind === 'churros') sfx.freeze()
  if (item.kind === 'cheetos') speakTitTar('¡Cheetos! ¡Sí!')
  else if (item.kind === 'michelada') speakTitTar('¡Michelada! ¡Órale!')
}

// Number of Tortas still needed to win: Torta Twins removed from the count after she splits.
function catchTotal(): number {
  if (runBossRush) return 2 // Boss Rush: King Torta, then Torta Pounder
  let n = 0
  for (const t of tortas) if (!t.split) n++
  return n
}

// Torta Twins: the first taco hit splits her into two small TWIN Tortas.
function splitTwins(t: Torta) {
  t.split = true
  t.bubbleT = 0
  spawnParticles(t.x, t.y - 20, ['#b8ff5c', '#ffffff', '#ffd34d', '#ff6fb5'], 22, 240, true)
  addText(t.x, t.y - 96, '¡TWINS! ¡SE DIVIDEN!', '#b8ff5c')
  sfx.twin()
  for (const side of [-1, 1]) {
    const c: Torta = {
      ...t,
      id: nextTortaId++,
      name: 'TWIN',
      small: true,
      twins: false,
      loca: false,
      king: false,
      pounder: false,
      abuela: false,
      split: false,
      caught: false,
      discovered: true,
      x: t.x + side * 44,
      y: t.y + 12,
      tx: t.x + side * 44,
      ty: t.y + 12,
      bubble: '',
      bubbleT: 0,
      tauntT: 2.5 + Math.random() * 2,
      lastLine: -1,
      excitedT: 0,
      specialT: 999,
      chargeT: 999,
      chargeTime: 0,
      chargeVx: 0,
      chargeVy: 0,
      respawnT: 0,
    }
    resolveObstacles(c, 28)
    c.tx = c.x
    c.ty = c.y
    tortas.push(c)
  }
}

// Time Attack: a caught Torta comes back at a new spot after a short pause.
function respawnTorta(t: Torta) {
  for (let tries = 0; tries < 400; tries++) {
    const x = 140 + Math.random() * (WORLD_W - 280)
    const y = 140 + Math.random() * (WORLD_H - 280)
    const d = Math.hypot(x - player.x, y - player.y)
    if (d < 520 || d > 1700) continue
    if (hitsObstacle(x, y, 52)) continue
    t.x = x
    t.y = y
    break
  }
  resolveObstacles(t, t.small ? 26 : 32)
  t.tx = t.x
  t.ty = t.y
  t.caught = false
  t.discovered = rushMode && !runTimeAttack
  t.bubble = ''
  t.bubbleT = 0
  t.excitedT = 0
  t.respawnT = 0
  t.tauntT = 1 + Math.random()
  t.specialT = 2.5 + Math.random() * 2
  t.chargeT = 3 + Math.random() * 2
  t.chargeTime = 0
  spawnParticles(t.x, t.y - 30, [t.color, '#ffffff'], 12, 190, true)
  addText(t.x, t.y - 96, '¡OTRA VEZ!', t.color)
}

// A taco hit a piñata: it breaks and drops a random snack on the ground.
function breakPinata(index: number) {
  const p = pinatas[index]
  if (!p) return
  pinatas.splice(index, 1)
  const drops: ItemKind[] = ['cheetos', 'michelada', 'churros', 'salsa', 'agua']
  const kind = drops[Math.floor(Math.random() * drops.length)]
  items.push({ kind, x: p.x, y: p.y, taken: false, phase: Math.random() * TAU })
  spawnParticles(p.x, p.y - 10, ['#ff2d55', '#ffd34d', '#5fe0e0', '#b8ff5c', '#ff9ccf'], 26, 250)
  addText(p.x, p.y - 60, '¡PIÑATA ROTA!', '#ffd34d')
  addText(p.x, p.y - 88, 'FREE SNACK!', '#fff3c4')
  score += 100
  missionAdd('pinata', 1)
  sfx.pinata()
}

// Slow-motion finish: the last catch zooms in and slows the world for a moment.
function startFinalSlow(x: number, y: number) {
  finalSlowT = FINAL_SLOW_TIME
  finalFocus = { x, y }
  addText(player.x, player.y - 150, 'SLOW-MO FINISH!', '#ffd34d', true)
  sfx.finalCatch()
  spawnConfetti(x, y - 20, 46)
}

// The hidden golden taco: +250 and a short timer boost. The first find unlocks the GOLDEN outfit.
function collectGoldenTaco() {
  const g = goldenTaco
  if (!g || g.taken) return
  g.taken = true
  score += GOLDEN_BONUS
  if (runTimeAttack) taTime += 8
  else huntT = Math.max(huntT, huntLimit)
  spawnParticles(g.x, g.y - 10, ['#ffd700', '#ffe066', '#fff3c4', '#ffb648'], 26, 250, true)
  spawnConfetti(g.x, g.y - 20, 44)
  addText(g.x, g.y - 76, `¡TACO DORADO! +${GOLDEN_BONUS}`, '#ffd84d', true)
  if (!goldenFound) {
    goldenFound = true
    try {
      localStorage.setItem('tittar-golden', '1')
    } catch {
      // ignore storage failures
    }
    unlockAch('goldentaco')
    addText(g.x, g.y - 116, 'SECRET UNLOCKED: GOLDEN OUTFIT!', '#ffe066')
  } else {
    addText(g.x, g.y - 116, 'SECRET FOUND!', '#fff3c4')
  }
  sfx.golden()
}

// Boss Rush round 2: the Torta Pounder arrives at a free spot.
function spawnBossTorta() {
  const def = TORTA_DEFS.find((d) => d.pounder) ?? TORTA_DEFS[6]
  let x = WORLD_W / 2 + 420
  let y = WORLD_H / 2
  for (let tries = 0; tries < 500; tries++) {
    const tx = 160 + Math.random() * (WORLD_W - 320)
    const ty = 160 + Math.random() * (WORLD_H - 320)
    const dist = Math.hypot(tx - player.x, ty - player.y)
    if (dist < 520 || dist > 1500) continue
    if (hitsObstacle(tx, ty, 52)) continue
    x = tx
    y = ty
    break
  }
  const t: Torta = {
    id: nextTortaId++,
    name: def.name,
    img: def.img,
    color: def.color,
    king: false,
    pounder: true,
    abuela: false,
    voiceKey: 'pounder',
    x,
    y,
    tx: x,
    ty: y,
    caught: false,
    discovered: true,
    wanderT: 0,
    bubble: POUNDER_LINES[1],
    bubbleT: 2,
    tauntT: 2 + Math.random(),
    lastLine: 1,
    bob: Math.random() * TAU,
    voicePitch: POUNDER_VOICE.pitch,
    voiceRate: POUNDER_VOICE.rate,
    excitedT: 0,
    specialT: 999,
    chargeT: 1.8,
    chargeTime: 0,
    chargeVx: 0,
    chargeVy: 0,
    loca: false,
    twins: false,
    small: false,
    split: false,
    respawnT: 0,
  }
  resolveObstacles(t, 32)
  t.tx = t.x
  t.ty = t.y
  tortas.push(t)
  spawnParticles(t.x, t.y - 30, ['#5fb0ff', '#bfe4ff', '#ffd34d'], 26, 250, true)
  spawnConfetti(t.x, t.y - 20, 36)
  addText(t.x, t.y - 104, '¡TORTA POUNDER!', '#5fb0ff', true)
  sfx.pound()
  speakTorta(t, 'taunt-1', POUNDER_LINES[1])
}

function hitTorta(t: Torta) {
  if (t.caught || t.split) return
  // Torta Twins: the first taco hit splits her into two small TWIN Tortas.
  if (t.twins && !t.small) {
    splitTwins(t)
    return
  }
  if (inv.cheetos > 0 && inv.michelada > 0) {
    inv.cheetos--
    inv.michelada--
    t.caught = true
    t.discovered = true
    t.bubbleT = 0
    if (firstCatchAt < 0) firstCatchAt = elapsed
    caughtCount++
    missionAdd('catches', 1)
    if (!runTimeAttack && !runEndless) huntT = huntLimit
    // Combo: catch Tortas within COMBO_WINDOW seconds of each other.
    combo = comboT > 0 ? combo + 1 : 1
    comboT = COMBO_WINDOW
    bestCombo = Math.max(bestCombo, combo)
    if (combo >= 5) unlockAch('combo5')
    const mult = Math.min(combo, COMBO_MAX)
    if (combo >= 3) missionAdd('combo3', 1)
    const pts = 500 * mult
    score += pts
    // Catch reward: a short shield and a little speed boost.
    shieldT = Math.max(shieldT, SHIELD_TIME)
    boostT = Math.max(boostT, 2.5)
    // King and Pounder bonuses are added once in finishRun.
    if (t.king) kingBonus = true
    if (t.pounder) pounderBonus = true
    spawnParticles(t.x, t.y - 10, ['#ff6fb5', '#ff9ccf', '#ffd34d', '#ff4757'], 18, 230, true)
    spawnConfetti(t.x, t.y - 24, 34)
    addText(t.x, t.y - 72, `¡TORTA ATRAPADA! +${pts}`, '#ff9ccf', true)
    if (mult > 1) addText(t.x, t.y - 108, `COMBO x${mult}!`, '#ffd34d')
    if (t.king) addText(t.x, t.y - 140, `KING BONUS +${KING_BONUS}`, '#ffd34d')
    else if (t.pounder) addText(t.x, t.y - 140, `POUNDER BONUS +${POUNDER_BONUS}`, '#5fb0ff')
    bumpStat('tortas')
    sfx.catchTorta()
    speakTorta(t, 'aypapi', '¡Ay, papi!')
    speakTitClip('tit-catch', '¡Torta Atrapada! ¡Sí!', 0.64, 1.05)
    if (runEndless) {
      // Endless Hunt: she comes back after a short pause. The hunt ends when the snack timer runs out.
      t.respawnT = 1.6
    } else if (runTimeAttack) {
      // Time Attack: no win; she comes back after a short pause.
      t.respawnT = 2.4
    } else if (tutorial) {
      // Tutorial complete after the first catch.
      tutorialStep = 4
      tutorialDoneT = 1.9
      renderTutorialHint()
    } else if (runBossRush) {
      // Boss Rush: catch the King Torta first, then the Torta Pounder arrives.
      if (t.king && bossStage === 0) {
        bossStage = 1
        bossPending = true
        bossSpawnT = BOSS_SPAWN_DELAY
        addText(t.x, t.y - 150, 'ROUND 2: TORTA POUNDER!', '#5fb0ff', true)
        spawnConfetti(t.x, t.y - 30, 44)
        sfx.power()
      } else if (t.pounder) {
        bossStage = 2
        catchSpan = elapsed - firstCatchAt
        winIn = 1.4
        startFinalSlow(t.x, t.y)
      }
    } else if (caughtCount >= catchTotal()) {
      catchSpan = elapsed - firstCatchAt
      winIn = 1.4
      startFinalSlow(t.x, t.y)
    }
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
    for (const t of tortas) if (!t.caught && !t.split) consider(t.x, t.y, -140)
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
    if (p.confetti) p.vy += 190 * dt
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
    showCaption(KING_LINE)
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
  missionAdd('bacon2', 1)
  exciteTortas()
}

function exciteTortas() {
  let n = 0
  for (const t of tortas) {
    if (t.caught || t.split) continue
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
let voiceAudioEl: HTMLAudioElement | null = null
let voiceElementPlays = 0

// The Torta who owns a voice clip id: torta1-taunt-3 -> torta1, king-starving -> king...
function voiceSource(id: string): Torta | undefined {
  if (id.startsWith('tit-') || id === 'intro') return undefined
  const key = id.split('-')[0]
  // Torta Loca and Torta Abuela share the torta3 clips: prefer the nearest one still in play.
  const live = tortas.filter((t) => t.voiceKey === key && !t.caught && !t.split)
  if (live.length === 1) return live[0]
  if (live.length > 1) {
    return live.reduce((a, b) =>
      Math.hypot(a.x - player.x, a.y - player.y) <= Math.hypot(b.x - player.x, b.y - player.y) ? a : b,
    )
  }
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
  if (!VOICE_CLIP_SET.has(id)) return false // no file: use the browser voice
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

function stopVoiceElement() {
  const el = voiceAudioEl
  voiceAudioEl = null
  if (!el) return
  el.onended = null
  el.onerror = null
  try {
    el.pause()
  } catch {
    // already stopped
  }
}

// Fallback for phones where Web Audio cannot decode a clip: play the mp3 with
// an Audio element instead (Safari plays mp3 files this way very well).
function playVoiceElement(id: string, nonce: number): boolean {
  try {
    stopVoiceElement()
    voiceElementPlays++
    const el = new Audio(`/audio/voice/${id}.mp3`)
    el.preload = 'auto'
    const owner = voiceSource(id)
    try {
      el.volume = clamp((owner ? voiceDistanceGain(owner) : 1) * settings.voice, 0, 1)
    } catch {
      // volume is read-only on some phones
    }
    voiceAudioEl = el
    let done = false
    let timer = 0
    const finish = () => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      if (voiceAudioEl === el) voiceAudioEl = null
      finishVoiceClip(nonce)
    }
    timer = window.setTimeout(finish, 15000)
    el.onended = finish
    el.onerror = finish
    const p = el.play()
    if (p && typeof p.catch === 'function') p.catch(finish)
    return true
  } catch {
    return false
  }
}

async function playVoiceClip(id: string, nonce: number) {
  const buf = await decodeVoiceClip(id, true)
  if (nonce !== voiceNonce) return
  if (muted) {
    finishVoiceClip(nonce)
    return
  }
  const ctx = ac
  if (!buf || !ctx) {
    // Could not decode or start the Web Audio clip: try the mp3 in an Audio element.
    if (!playVoiceElement(id, nonce)) finishVoiceClip(nonce)
    return
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const gain = ctx.createGain()
  const owner = voiceSource(id)
  gain.gain.value = owner ? voiceDistanceGain(owner) : 1 // TIT-TAR stays at full volume
  src.connect(gain)
  // TIT-TAR's lines stay on the speakers; other voices go through the world
  // bus so a safe-space solo can silence them at once.
  gain.connect(id.startsWith('tit-') ? voiceTitGain ?? ctx.destination : voiceWorldGain ?? worldBus ?? ctx.destination)
  voiceSrc = src
  voiceGainNode = gain
  voiceClipId = id
  let done = false
  let timer = 0
  const finish = () => {
    if (done) return
    done = true
    window.clearTimeout(timer)
    src.onended = null
    finishVoiceClip(nonce)
  }
  src.onended = finish
  // Safety net: on iPhone, onended can be lost after a lock or an audio interruption.
  timer = window.setTimeout(finish, Math.max(800, buf.duration * 1000 + 900))
  try {
    src.start()
  } catch {
    finish()
  }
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
  stopVoiceElement()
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
      if (t.caught || t.split) continue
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

function update(rawDt: number) {
  if (paused) return
  // Final slow motion: the world runs at about a quarter speed for a moment while the camera zooms in.
  const slow = finalSlowT > 0
  if (slow) finalSlowT = Math.max(0, finalSlowT - rawDt)
  const dt = slow ? rawDt * 0.22 : rawDt
  animTime += dt
  updateFx(dt)
  updateCaptions(dt)
  updateEcg(dt)
  updateChip(dt)
  if (phase !== 'playing') return

  for (const b of barns) if (b.cool > 0) b.cool -= dt
  if (barnSoloHold > 0) barnSoloHold -= dt
  if (chanclaSlowT > 0) chanclaSlowT -= dt
  if (kingSafeT > 0) kingSafeT -= dt
  if (bossPending) {
    bossSpawnT -= dt
    if (bossSpawnT <= 0) {
      bossPending = false
      spawnBossTorta()
    }
  }
  // Power-up timers and the combo window.
  if (spicyT > 0) spicyT -= dt
  if (boostT > 0) boostT -= dt
  if (shieldT > 0) shieldT -= dt
  if (radarT > 0) radarT -= dt
  if (freezeT > 0) freezeT -= dt
  if (salsaT > 0) salsaT -= dt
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

  // Tutorial finishes shortly after the first catch, then goes back to the title.
  if (tutorialDoneT > 0) {
    tutorialDoneT -= dt
    if (tutorialDoneT <= 0) {
      endTutorial()
      return
    }
  }

  // Time Attack: 90 seconds on the clock, no hunt timer; the run ends at zero.
  if (runTimeAttack) {
    taTime -= dt
    if (taTime <= 0) {
      taTime = 0
      finishRun()
      return
    }
  }

  if (runTimeAttack || runEndless || caughtCount < catchTotal()) elapsed += dt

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
  } else if (winIn <= 0 && !runTimeAttack && !tutorial) {
    huntT -= dt
    if (huntT <= 0) {
      if (runEndless) {
        // Endless Hunt: the snack timer running out ends the hunt.
        finishRun()
        return
      }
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

  // Tutorial hints: move a little, shoot a snack, grab both snacks, catch the Torta.
  if (tutorial) {
    if (tutorialStep === 0) {
      tutorialMoved += Math.hypot(player.x - tutorialLastX, player.y - tutorialLastY)
      tutorialLastX = player.x
      tutorialLastY = player.y
      if (tutorialMoved > 90) {
        tutorialStep = 1
        renderTutorialHint()
      }
    } else if (tutorialStep === 1 && inv.cheetos + inv.michelada + inv.churros + inv.salsa + inv.agua >= 1) {
      tutorialStep = 2
      renderTutorialHint()
    } else if (tutorialStep === 2 && inv.cheetos > 0 && inv.michelada > 0) {
      tutorialStep = 3
      renderTutorialHint()
    }
  }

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

  // --- hidden golden taco: walk into it to grab it ---
  if (goldenTaco && !goldenTaco.taken && episodeT <= 0 && winIn <= 0) {
    if (Math.hypot(player.x - goldenTaco.x, player.y - goldenTaco.y - 8) < player.r + 28) collectGoldenTaco()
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
  // Touch drag on the canvas only moves TIT-TAR. On a phone he shoots only while
  // the FIRE button is held (fireHeld), never by dragging.
  const wantFire = episodeT <= 0 && chanclaSlowT <= 1.0 && tutorialDoneT <= 0 && (mouse.down || keys.has(settings.keys.shoot) || fireHeld)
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
    const wideMul = tc.wide ? 1.75 : 1
    if (!dead) {
      for (const it of items) {
        if (it.taken) continue
        if (Math.hypot(it.x - tc.x, it.y - tc.y) < 30 * wideMul) {
          collectItem(it)
          dead = true
          break
        }
      }
    }
    if (!dead && goldenTaco && !goldenTaco.taken && Math.hypot(goldenTaco.x - tc.x, goldenTaco.y - tc.y) < 34 * wideMul) {
      collectGoldenTaco()
      dead = true
    }
    if (!dead) {
      for (const t of tortas) {
        if (t.caught || t.split) continue
        if (Math.hypot(t.x - tc.x, t.y - tc.y) < (t.small ? 30 : 40) * wideMul) {
          hitTorta(t)
          dead = true
          break
        }
      }
    }
    if (!dead) {
      for (let pi = pinatas.length - 1; pi >= 0; pi--) {
        if (Math.hypot(pinatas[pi].x - tc.x, pinatas[pi].y - tc.y) < 46 * wideMul) {
          breakPinata(pi)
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
    c.rot += dt * (c.pin ? 9 : 14)
    c.life -= dt
    let dead = c.life <= 0 || c.x < 20 || c.y < 20 || c.x > WORLD_W - 20 || c.y > WORLD_H - 20 || hitsObstacle(c.x, c.y, 9)
    // The barn is the safe space: a chancla cannot hit TIT-TAR there.
    if (!dead && episodeT <= 0 && winIn <= 0 && barnJoyT <= 0) {
      if (Math.hypot(player.x - c.x, player.y - c.y - 12) < player.r + (c.pin ? 24 : 14)) {
        dead = true
        if (shieldT > 0) {
          shieldT = 0
          spawnParticles(player.x, player.y - 30, ['#6ed0ff', '#bfe4ff', '#ffffff'], 14, 200, true)
          addText(player.x, player.y - 126, '¡SHIELD! ¡ESCUDO!', '#6ed0ff')
          sfx.shieldBreak()
        } else {
          chanclaSlowT = c.pin ? PIN_SLOW_TIME : CHANCLA_SLOW_TIME
          if (c.pin) {
            spawnParticles(player.x, player.y - 30, ['#e6b07a', '#8a4b22', '#ffd34d'], 12, 190)
            addText(player.x, player.y - 126, '¡RODILLAZO!', '#e6b07a')
          } else {
            spawnParticles(player.x, player.y - 30, ['#ffd34d', '#f7b733', '#ff6b6b'], 10, 170)
            addText(player.x, player.y - 126, '¡AY, LA CHANCLA!', '#ffd34d')
          }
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
    if (t.caught) {
      // Time Attack: a caught Torta comes back after a short pause for more points.
      if ((runTimeAttack || runEndless) && t.respawnT > 0) {
        t.respawnT -= dt
        if (t.respawnT <= 0) respawnTorta(t)
      }
      continue
    }
    if (t.split) continue
    // Excited by the smell of shot bacon: hop, squeal, and stay put for a moment.
    if (t.excitedT > 0) {
      t.excitedT -= dt
      if (Math.random() < dt * 10) spawnParticles(t.x + (Math.random() - 0.5) * 54, t.y - 46, ['#ff6fb5', '#ff9ccf'], 1, 110, true)
      resolveObstacles(t, 32)
      continue
    }
    const d = Math.hypot(player.x - t.x, player.y - t.y)
    if (d < DISCOVER_RANGE) t.discovered = true
    // Churros: frozen Tortas cannot move, taunt or attack.
    if (freezeT > 0) {
      resolveObstacles(t, t.small ? 26 : 32)
      continue
    }
    // The King Torta is starving: get too close and she gives TIT-TAR a massive heart attack.
    if (t.king && !tutorial && episodeT <= 0 && winIn <= 0 && kingSafeT <= 0 && d < kingRange) kingHeartAttack(t)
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
      if (t.chargeT <= 0 && t.discovered && d < POUNDER_RANGE && d > 40 && episodeT <= 0 && winIn <= 0 && barnJoyT <= 0 && !tutorial && !freezeT) {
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

    // Classic Tortas throw a chancla; TORTA ABUELA throws a heavy rolling pin from farther away.
    if (!t.king && !t.pounder && !t.loca && !t.twins && !t.small && !tutorial) {
      t.specialT -= dt
      const pin = t.abuela
      if (t.specialT <= 0) {
        if (t.discovered && d < (pin ? ABUELA_RANGE : 430) && d > 60 && episodeT <= 0 && winIn <= 0 && barnJoyT <= 0 && !barnSolo) {
          const cl = Math.hypot(player.x - t.x, player.y - t.y) || 1
          const sx = t.x + ((player.x - t.x) / cl) * 26
          const sy = t.y - 20 + ((player.y - t.y) / cl) * 26
          const sp = pin ? PIN_SPEED : CHANCLA_SPEED
          chanclas.push({
            x: sx,
            y: sy,
            vx: ((player.x - t.x) / cl) * sp,
            vy: ((player.y - t.y) / cl) * sp,
            rot: Math.random() * TAU,
            life: pin ? PIN_LIFE : CHANCLA_LIFE,
            pin,
          })
          addText(t.x, t.y - 94, pin ? '¡TOMA RODILLO!' : '¡TOMA CHANCLA!', t.color)
          if (pin) sfx.rodilloThrow()
          else sfx.chanclaThrow()
          t.specialT = pin ? 5.4 + Math.random() * 2.6 : 4.2 + Math.random() * 2.4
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
    // Torta Loca runs away when TIT-TAR gets close, even when he has both snacks.
    const locaFlee = t.loca && d < LOCA_RANGE && d > 1 && episodeT <= 0 && winIn <= 0
    const fleeing = (!canCatch && d < 330 && d > 1) || locaFlee
    if (fleeing) {
      const sp = (locaFlee && canCatch ? LOCA_SPEED : t.king ? 120 : t.small ? 175 : 150) * tortaSpeedMul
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
    if (episodeT <= 0 && winIn <= 0 && baconSafeT <= 0 && !tutorial) {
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
    winIn -= rawDt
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
  // Daily missions for a finished hunt: clean heart and fast win.
  if (!runTimeAttack && !runEndless && !tutorial) {
    if (strokes === 0) missionAdd('nostroke', 1)
    if (elapsed <= 90) missionAdd('fast', 1)
  }
  // A Backstage win unlocks the MARIACHI outfit. A gold Daily medal unlocks LUCHA (below).
  if (stage === 'backstage' && !backWin) {
    backWin = true
    try {
      localStorage.setItem('tittar-backwin', '1')
    } catch {
      // ignore storage failures
    }
  }
  // Bonuses: time bonus, no-stroke run, King and Pounder catches.
  // Time Attack and Endless Hunt have no time bonus: they are pure score chases.
  if (runTimeAttack || runEndless) {
    lastBonus = 0
    noStrokeBonus = false
    lastBonusTotal = (kingBonus ? KING_BONUS : 0) + (pounderBonus ? POUNDER_BONUS : 0)
  } else {
    lastBonus = Math.max(0, 900 - Math.floor(elapsed) * 5)
    noStrokeBonus = strokes === 0
    lastBonusTotal = (noStrokeBonus ? NO_STROKE_BONUS : 0) + (kingBonus ? KING_BONUS : 0) + (pounderBonus ? POUNDER_BONUS : 0)
  }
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
  if (!runTimeAttack && !runEndless && (!bestTime || elapsed < bestTime)) {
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
  // Achievements for this run (Time Attack and Endless Hunt do not earn hunt achievements).
  if (!runTimeAttack && !runEndless) {
    unlockAch('first')
    if (strokes === 0) unlockAch('nostroke')
    if (elapsed <= 60) unlockAch('speed')
    if (firstCatchAt >= 0 && catchSpan <= LIGHTNING_SPAN) unlockAch('lightning')
    if (difficulty === 'nightmare') unlockAch('nightmare')
    if (stage === 'mercado') unlockAch('mercado')
    if (stage === 'backstage') unlockAch('backstage')
    if (stage === 'afterparty') unlockAch('afterparty')
    if (runBossRush) unlockAch('bossrush')
    if (lastMedal && lastMedal.key === 'gold') unlockAch('gold')
  }
  if (runEndless) unlockAch('endless')
  justUnlocked = unlockedKeys().filter((k) => !runStartUnlocked.includes(k))
  // Challenge link: compare this run with the friend's score.
  challengeWon = null
  if (runChallenge && challenge) {
    challengeWon = score > challenge.score || (score === challenge.score && Math.round(elapsed * 100) < challenge.timeMs)
  }
  // Top 10 score table: ask for initials when the score qualifies.
  lastSavedName = ''
  pendingScore = scores.length < 10 || score > scores[scores.length - 1].score ? { score, time: elapsed, mode: modeLabel(), date: todayKey() } : null
  // World leaderboard on the shared link: every completed hunt (not Time Attack or Endless).
  if (!runTimeAttack && !runEndless && !tutorial) void submitWorldWin(lastName, score, elapsed, modeLabel())
  sfx.win()
  speakTitClip('tit-win', '¡Tortas Cazadas! I Am The Greatest!', 0.62, 1.0, 1)
  captionT = 0
  captionsEl.classList.remove('on')
  hudEl.classList.remove('on')
  app.classList.remove('playing')
  renderWin()
  overlayEl.classList.add('on')
}

// ---------- drawing ----------

function drawGround(ctx: CanvasRenderingContext2D, left: number, top: number, right: number, bottom: number) {
  const backstage = stage === 'backstage'
  const mercado = stage === 'mercado'
  const afterparty = stage === 'afterparty'
  ctx.fillStyle = afterparty ? '#17122b' : backstage ? '#1c1b27' : mercado ? '#30261f' : '#29242b' // afterparty, backstage, market or festival field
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
      if (afterparty) {
        // neon dance-floor tiles and glowing strips
        ctx.fillStyle = h < 0.5 ? '#221a40' : '#120e24'
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(h * 1.6)
        ctx.fillRect(-18, -2, 36, 4)
        ctx.restore()
      } else if (backstage) {
        ctx.fillStyle = h < 0.3 ? '#262435' : '#15141f'
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(h * 2.2)
        ctx.fillRect(-16 - h * 10, -3, 32 + h * 20, 6)
        ctx.restore()
      } else if (mercado) {
        // cobblestone tiles and straw scraps on the market floor
        ctx.fillStyle = h < 0.5 ? '#3a2e25' : '#261e19'
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(h * 1.4)
        ctx.fillRect(-20, -8, 40, 16)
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
    ctx.fillStyle = afterparty ? '#2b2250' : backstage ? '#2a2c3c' : mercado ? '#4a4036' : '#3a3f49'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }
  ctx.strokeStyle = afterparty ? '#7b5cff' : backstage ? '#55587a' : mercado ? '#8a7a5c' : '#5d626c'
  ctx.lineWidth = 4
  ctx.strokeRect(-6, WORLD_H / 2 - ROAD / 2, WORLD_W + 12, ROAD)
  ctx.strokeRect(WORLD_W / 2 - ROAD / 2, -6, ROAD, WORLD_H + 12)

  // Dashed center lines.
  ctx.strokeStyle = afterparty ? 'rgba(255,95,210,0.8)' : backstage ? 'rgba(255,180,72,0.8)' : mercado ? 'rgba(255,220,160,0.65)' : 'rgba(232,195,65,0.75)'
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
  ctx.fillStyle = afterparty ? '#3a2a66' : backstage ? '#463b55' : mercado ? '#7a5a3a' : '#7c6850'
  ctx.beginPath()
  ctx.arc(px, py, PLAZA_R, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = afterparty ? '#ff7ad9' : backstage ? '#d9c7ff' : mercado ? '#f0d29a' : '#d9c39a'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(px, py, PLAZA_R - 8, 0, TAU)
  ctx.stroke()
  ctx.strokeStyle = afterparty ? 'rgba(255,122,217,0.35)' : backstage ? 'rgba(217,199,255,0.35)' : mercado ? 'rgba(240,210,154,0.35)' : 'rgba(217,195,154,0.35)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(px, py, PLAZA_R * 0.58, 0, TAU)
  ctx.stroke()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const bx = px + Math.cos(a) * (PLAZA_R - 34)
    const by = py + Math.sin(a) * (PLAZA_R - 34)
    ctx.fillStyle = afterparty ? (i % 2 ? '#5fe0e0' : '#ff5fd2') : backstage ? (i % 2 ? '#6ed0ff' : '#ff8cc6') : mercado ? (i % 2 ? '#ffd34d' : '#7fe08a') : i % 2 ? '#ffcf5e' : '#ff8c5a'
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
  const backstage = stage === 'backstage'
  const mercado = stage === 'mercado'
  const afterparty = stage === 'afterparty'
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
    arcText(
      afterparty ? 'AFTERPARTY' : backstage ? 'BACKSTAGE BASH' : mercado ? 'EL MERCADO' : 'HEAVY METAL FESTIVAL',
      PLAZA_R - 48,
      22,
      afterparty ? 'rgba(110,224,255,0.95)' : backstage ? 'rgba(110,208,255,0.92)' : mercado ? 'rgba(255,214,120,0.92)' : 'rgba(255,120,60,0.92)',
    )
    ctx.font = '900 28px "Arial Black", Impact, sans-serif'
    ctx.fillStyle = afterparty ? 'rgba(255,140,220,0.92)' : backstage ? 'rgba(255,140,200,0.9)' : mercado ? 'rgba(255,170,120,0.9)' : 'rgba(255,211,77,0.85)'
    ctx.strokeStyle = 'rgba(16,6,10,0.85)'
    ctx.lineWidth = 4.5
    const lowLabel = afterparty ? 'NEON ALLEY' : backstage ? 'CREW ONLY' : mercado ? 'SNACK ALLEYS' : 'MOSH PIT'
    ctx.strokeText(lowLabel, px, py + PLAZA_R * 0.62)
    ctx.fillText(lowLabel, px, py + PLAZA_R * 0.62)
    ctx.restore()
    // crowd moshing around the pit ring (the festival only)
    if (stage === 'festival') {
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
      if (mercado) {
        if (h < 0.34) drawFestTent(ctx, x, y, h)
        else if (h < 0.44) drawTorch(ctx, x, y, time, h)
      } else if (afterparty) {
        if (h < 0.3) drawSpeakerStack(ctx, x, y, time)
        else if (h < 0.56) drawTorch(ctx, x, y, time, h)
        else if (h < 0.66) drawBannerPole(ctx, x, y, h)
      } else if (h < 0.16) {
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
  } else if (o.kind === 'stand') {
    // EL MERCADO snack stand: striped awning over a wooden counter with fruit.
    const vertical = o.h > o.w
    if (vertical) {
      ctx.translate(o.w, 0)
      ctx.rotate(Math.PI / 2)
    }
    const w = vertical ? o.h : o.w
    const h = vertical ? o.w : o.h
    const palette: [string, string][] = [
      ['#ff4d6d', '#fff3c4'],
      ['#ffb648', '#3a2340'],
      ['#3dff9a', '#123c2a'],
      ['#5fb0ff', '#fff3c4'],
    ]
    const cols = palette[o.tone % palette.length]
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    roundRect(ctx, 8, 10, w, h, 10)
    ctx.fill()
    ctx.fillStyle = '#6b4423'
    ctx.strokeStyle = '#2c180a'
    ctx.lineWidth = 3
    roundRect(ctx, 0, 0, w, h, 10)
    ctx.fill()
    ctx.stroke()
    const stripes = Math.max(4, Math.round(w / 34))
    const sw = (w - 12) / stripes
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? cols[0] : cols[1]
      const sx = 6 + i * sw
      ctx.beginPath()
      ctx.moveTo(sx, 6)
      ctx.lineTo(sx + sw, 6)
      ctx.lineTo(sx + sw - 3, h * 0.6)
      ctx.lineTo(sx + 3, h * 0.6)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = cols[0]
    for (let i = 0; i < stripes; i++) {
      ctx.beginPath()
      ctx.arc(6 + i * sw + sw / 2, h * 0.6, Math.max(4, sw / 2 - 2), 0, Math.PI)
      ctx.fill()
    }
    const fruit = ['#ff4d4d', '#ffd34d', '#7fe08a', '#ff9d2e']
    for (let i = 0; i < 5; i++) {
      const fx = 20 + ((w - 40) * i) / 4
      ctx.fillStyle = fruit[(i + o.tone) % fruit.length]
      ctx.strokeStyle = '#2c180a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(fx, h * 0.79, Math.min(10, h * 0.14), 0, TAU)
      ctx.fill()
      ctx.stroke()
    }
    ctx.save()
    ctx.font = '900 13px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#2c180a'
    ctx.strokeText('ANTOJITOS', w / 2, h * 0.36)
    ctx.fillStyle = '#fff3c4'
    ctx.fillText('ANTOJITOS', w / 2, h * 0.36)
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

// Draw one snack at (x, y): photos for Cheetos and Michelada, canvas art for the new snacks.
function drawSnackArt(ctx: CanvasRenderingContext2D, kind: ItemKind, x: number, y: number, bob: number) {
  if (kind === 'cheetos') {
    ctx.drawImage(images.cheetos, x - 27, y - 46 + bob, 54, 54)
    return
  }
  if (kind === 'michelada') {
    ctx.drawImage(images.michelada, x - 18, y - 46 + bob, 36, 72)
    return
  }
  ctx.save()
  ctx.translate(x, y - 4 + bob)
  if (kind === 'churros') {
    ctx.rotate(-0.45)
    for (const [ox, oy] of [[-8, 4], [8, -4]] as [number, number][]) {
      ctx.fillStyle = '#c9802e'
      ctx.strokeStyle = '#6b3d12'
      ctx.lineWidth = 3
      roundRect(ctx, ox - 7, oy - 26, 14, 52, 7)
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = '#ffe9a8'
      ctx.lineWidth = 2
      for (let ly = -16; ly <= 16; ly += 8) {
        ctx.beginPath()
        ctx.moveTo(ox - 5, oy + ly)
        ctx.lineTo(ox + 5, oy + ly)
        ctx.stroke()
      }
    }
  } else if (kind === 'salsa') {
    // tortilla chip behind the bowl
    ctx.fillStyle = '#ffe066'
    ctx.strokeStyle = '#8a5416'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(2, -30)
    ctx.lineTo(22, -12)
    ctx.lineTo(4, -2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // bowl
    ctx.fillStyle = '#f2e2c4'
    ctx.strokeStyle = '#6b3d12'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.ellipse(0, 4, 28, 14, 0, 0, Math.PI)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#d9382b'
    ctx.beginPath()
    ctx.ellipse(0, 2, 24, 12, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#5eb130'
    ctx.beginPath()
    ctx.arc(-7, -2, 3, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#ffe066'
    ctx.beginPath()
    ctx.arc(-2, -6, 2.4, 0, TAU)
    ctx.fill()
  } else {
    // agua fresca: blue cup with a lime slice
    ctx.fillStyle = '#bfe4ff'
    ctx.strokeStyle = '#2f6fb0'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(-16, -22)
    ctx.lineTo(16, -22)
    ctx.lineTo(12, 26)
    ctx.lineTo(-12, 26)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#6ed0ff'
    ctx.fillRect(-13, -12, 26, 24)
    ctx.fillStyle = '#7fe08a'
    ctx.strokeStyle = '#2e6b3f'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(14, -24, 9, 0, TAU)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function drawItems(ctx: CanvasRenderingContext2D, time: number) {
  const ring: Record<ItemKind, { rgb: string; glow: string }> = {
    cheetos: { rgb: '255,150,40', glow: '#ff8a1e' },
    michelada: { rgb: '110,175,255', glow: '#ff5a3c' },
    churros: { rgb: '191,228,255', glow: '#c9802e' },
    salsa: { rgb: '255,107,107', glow: '#d9382b' },
    agua: { rgb: '110,208,255', glow: '#6ed0ff' },
  }
  for (const it of items) {
    if (it.taken) continue
    const bob = Math.sin(time * 3 + it.phase) * 5
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 + it.phase)
    ctx.save()
    // ground ring
    const r = ring[it.kind]
    ctx.strokeStyle = `rgba(${r.rgb},${(0.35 + pulse * 0.35).toFixed(2)})`
    ctx.lineWidth = 3
    ctx.setLineDash([8, 7])
    ctx.beginPath()
    ctx.ellipse(it.x, it.y + 22, 30 + pulse * 4, 12, 0, 0, TAU)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.shadowColor = r.glow
    ctx.shadowBlur = 28
    drawSnackArt(ctx, it.kind, it.x, it.y, bob)
    ctx.restore()
  }
}

// The hidden golden taco: a glowing gold taco with sparkles.
function drawGoldenTaco(ctx: CanvasRenderingContext2D, time: number) {
  const g = goldenTaco
  if (!g || g.taken) return
  const bob = Math.sin(time * 3 + g.phase) * 4
  const pulse = 0.5 + 0.5 * Math.sin(time * 5 + g.phase)
  ctx.save()
  ctx.strokeStyle = `rgba(255,215,0,${(0.35 + pulse * 0.35).toFixed(2)})`
  ctx.lineWidth = 3
  ctx.setLineDash([8, 7])
  ctx.beginPath()
  ctx.ellipse(g.x, g.y + 24, 34 + pulse * 4, 13, 0, 0, TAU)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.shadowColor = '#ffd700'
  ctx.shadowBlur = 26 + pulse * 14
  ctx.translate(g.x, g.y + bob)
  ctx.rotate(Math.sin(time * 2 + g.phase) * 0.16)
  ctx.fillStyle = '#ffd84d'
  ctx.strokeStyle = '#8a5a00'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 2, 22, 0, Math.PI)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#7fe08a'
  ctx.fillRect(-14, 0, 7, 5)
  ctx.fillStyle = '#d9382b'
  ctx.fillRect(-3, -1, 7, 6)
  ctx.fillStyle = '#fff3c4'
  ctx.fillRect(8, 1, 6, 5)
  ctx.fillStyle = '#fffbe0'
  for (let i = 0; i < 4; i++) {
    const a = time * 1.8 + g.phase + i * 1.57
    const r = 32 + pulse * 5
    ctx.beginPath()
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r * 0.6 - 4, 2 + (i % 2), 0, TAU)
    ctx.fill()
  }
  ctx.restore()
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
    if (t.split) continue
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
    const small = t.small
    const w = small ? 46 : king ? 104 : 64
    const h = small ? 82 : king ? 158 : 116
    const frame = t.color
    const x = t.x - w / 2
    const y = t.y - h / 2 + bob - 14
    ctx.save()
    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.beginPath()
    ctx.ellipse(t.x, t.y + (king ? 62 : small ? 30 : 40), king ? 50 : small ? 23 : 34, king ? 20 : small ? 9 : 14, 0, 0, TAU)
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

    // Churros: a frozen Torta gets an icy blue coat and a snowflake.
    if (freezeT > 0 && !t.caught) {
      ctx.save()
      ctx.globalAlpha = 0.42
      ctx.fillStyle = '#bfe4ff'
      roundRect(ctx, x, y, w, h, 16)
      ctx.fill()
      ctx.restore()
      ctx.save()
      ctx.font = '900 22px "Trebuchet MS", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#e8f7ff'
      ctx.strokeStyle = 'rgba(20,40,70,0.8)'
      ctx.lineWidth = 4
      ctx.strokeText('❄', t.x, y - (king ? 54 : 24))
      ctx.fillText('❄', t.x, y - (king ? 54 : 24))
      ctx.restore()
    }

    // A little bow in her color, so the classic Tortas look different.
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
    ctx.font = king ? '900 17px "Arial Black", Impact, sans-serif' : small ? '900 12px "Arial Black", Impact, sans-serif' : '900 15px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(20,8,20,0.9)'
    ctx.fillStyle = t.caught ? '#ffd34d' : t.color
    const nameY = king ? t.y + h / 2 + 18 : small ? t.y + 46 : t.y + 62
    ctx.strokeText(t.name, t.x, nameY)
    ctx.fillText(t.name, t.x, nameY)

    if (t.caught) {
      ctx.font = '900 17px "Arial Black", Impact, sans-serif'
      ctx.fillStyle = '#ffd34d'
      ctx.strokeText('¡CAZADA!', t.x, y - 12)
      ctx.fillText('¡CAZADA!', t.x, y - 12)
    } else {
      // what she wants: bright = in the bag, dim = still missing
      const iy = y - (king ? 48 : small ? 10 : 20)
      const ix = small ? 16 : 18
      drawSnackIcon(ctx, 'cheetos', t.x - ix, iy, inv.cheetos > 0 ? 1 : 0.35)
      drawSnackIcon(ctx, 'michelada', t.x + ix, iy, inv.michelada > 0 ? 1 : 0.35)
    }

    // speech bubble (wraps long taunts onto more lines)
    if (t.bubbleT > 0 && !t.caught) {
      const maxW = king ? 236 : small ? 150 : 196
      ctx.font = king ? 'bold 15px "Trebuchet MS", sans-serif' : small ? 'bold 12px "Trebuchet MS", sans-serif' : 'bold 14px "Trebuchet MS", sans-serif'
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

function drawPinata(ctx: CanvasRenderingContext2D, p: Pinata, time: number) {
  const bob = Math.sin(time * 3 + p.phase) * 6
  const sway = Math.sin(time * 2 + p.phase) * 0.12
  const colors = ['#ff2d55', '#ffd34d', '#3dd6ff', '#7fe08a', '#b48cff']
  ctx.save()
  ctx.translate(p.x, p.y + bob)
  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(0, 46 - bob, 34, 12, 0, 0, TAU)
  ctx.fill()
  ctx.rotate(sway)
  ctx.shadowColor = '#ffd34d'
  ctx.shadowBlur = 26
  // body oval
  ctx.fillStyle = colors[p.tone % colors.length]
  ctx.strokeStyle = '#2a1020'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(0, 0, 38, 30, 0, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.shadowBlur = 0
  // paper fringe rows
  for (let row = -1; row <= 1; row++) {
    ctx.strokeStyle = colors[(row + 2 + p.tone) % colors.length]
    ctx.lineWidth = 7
    ctx.beginPath()
    for (let i = -3; i <= 3; i++) {
      const fx = i * 11
      const fy = row * 14 + Math.sin(time * 5 + i + row) * 2
      if (i === -3) ctx.moveTo(fx, fy)
      else ctx.lineTo(fx, fy)
      ctx.lineTo(fx + 5, fy + 6)
    }
    ctx.stroke()
  }
  // donkey ears
  ctx.fillStyle = colors[(p.tone + 2) % colors.length]
  ctx.strokeStyle = '#2a1020'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(-26, -22)
  ctx.lineTo(-34, -46)
  ctx.lineTo(-14, -28)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(26, -22)
  ctx.lineTo(34, -46)
  ctx.lineTo(14, -28)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // side tassels
  for (const side of [-1, 1]) {
    ctx.fillStyle = colors[(p.tone + 4) % colors.length]
    ctx.beginPath()
    ctx.moveTo(side * 38, -6)
    ctx.lineTo(side * 50, 4)
    ctx.lineTo(side * 38, 10)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  // star mark
  ctx.fillStyle = '#fff3c4'
  ctx.font = '900 22px "Trebuchet MS", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('★', 0, 0)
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
    if (c.pin) {
      // Torta Abuela's heavy wooden rolling pin
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.beginPath()
      ctx.ellipse(3, 6, 30, 10, 0, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#c98a4b'
      ctx.strokeStyle = '#5a3410'
      ctx.lineWidth = 3
      ctx.fillRect(-20, -9, 40, 18)
      ctx.strokeRect(-20, -9, 40, 18)
      ctx.fillStyle = '#f2c14e'
      ctx.fillRect(-32, -4, 12, 8)
      ctx.strokeRect(-32, -4, 12, 8)
      ctx.fillRect(20, -4, 12, 8)
      ctx.strokeRect(20, -4, 12, 8)
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(-12, -3)
      ctx.lineTo(12, -3)
      ctx.stroke()
      ctx.restore()
      continue
    }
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
    if (p.confetti) {
      ctx.translate(p.x, p.y)
      ctx.rotate((p.spin ?? 0) + (p.max - p.life) * 9)
      ctx.fillStyle = p.color
      const s = p.size
      ctx.fillRect(-s, -s * 0.45, s * 2, s * 0.9)
    } else if (p.heart) {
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
  for (const t of texts) {
    const a = clamp(t.life / t.max, 0, 1)
    ctx.globalAlpha = Math.min(1, a * 1.8)
    ctx.font = `900 ${t.big ? 30 : 19}px "Arial Black", Impact, sans-serif`
    ctx.lineWidth = t.big ? 8 : 5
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
    if (t.caught || t.split || (!t.discovered && radarT <= 0)) continue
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
  <div id="captions" aria-live="polite"></div>
  <div id="tutorial"></div>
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
const captionsEl = document.getElementById('captions')!
const tutorialEl = document.getElementById('tutorial')!
let rebindAction: KeyAction | null = null
const comboStatEl = document.getElementById('stat-combo')!
const comboValEl = document.getElementById('v-combo')!
const valEls = {
  cheetos: document.getElementById('v-cheetos')!,
  michelada: document.getElementById('v-michelada')!,
  tortas: document.getElementById('v-tortas')!,
  time: document.getElementById('v-time')!,
}
const lastHud = { cheetos: -1, michelada: -1, tortas: -1 as number | string, time: '', combo: -1, powers: '-' }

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
  // Time Attack counts caught Tortas; other modes show caught / total (Twins add two small Tortas).
  const tortaText = runTimeAttack || runEndless ? `${caughtCount}` : `${caughtCount}/${catchTotal()}`
  if (lastHud.tortas !== tortaText) {
    lastHud.tortas = tortaText
    valEls.tortas.textContent = tortaText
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
  if (freezeT > 0) chips.push(`<span class="pw freeze">❄ FREEZE ${Math.ceil(freezeT)}s</span>`)
  if (salsaT > 0) chips.push(`<span class="pw salsa">🥣 WIDE TACO ${Math.ceil(salsaT)}s</span>`)
  const powerHtml = phase === 'playing' ? chips.join('') : ''
  if (lastHud.powers !== powerHtml) {
    lastHud.powers = powerHtml
    powersEl.innerHTML = powerHtml
  }
}

function renderTitle() {
  ensureMissions()
  const D = DIFFICULTY[difficulty]
  const diffs: Difficulty[] = ['relaxed', 'normal', 'hard']
  if (hardWin) diffs.push('nightmare')
  const todayMedal = dailyMedals[todayKey()]?.medal
  const outfitBtns = OUTFITS.map((o) => {
    const ok = outfitUnlocked(o.id)
    const on = outfitId === o.id
    const tip = ok ? o.name : `Locked: ${o.hard ? 'win on Hard' : o.gold ? 'earn a gold Daily medal' : o.backstage ? 'win on Backstage' : o.golden ? 'find the hidden golden taco' : o.mission ? 'finish all 3 daily missions' : `reach ${o.need} best score`}`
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
      ${challenge ? `<p class="challenge">⚔ CHALLENGE from <b>${escHtml(challenge.by)}</b>: ${challenge.score} points in ${formatTime(challenge.timeMs / 1000)} on this map. Beat it!</p>` : ''}
      <p class="lede">${TORTA_DEFS.length} <b class="pink">TORTAS</b> hide in the festival. Grab <b>Flaming Hot Cheetos</b> and <b>Micheladas</b> with tacos, then hit each <b class="pink">TORTA</b> with a taco to win her over.</p>
      <div class="how">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows: move &nbsp;·&nbsp; <kbd>Mouse</kbd> aim &nbsp;·&nbsp; <kbd>Click</kbd> or <kbd>${keyLabel(settings.keys.shoot)}</kbd>: shoot</div>
        <div><kbd>${keyLabel(settings.keys.mute)}</kbd> mute &nbsp;·&nbsp; <kbd>${keyLabel(settings.keys.full)}</kbd> full screen &nbsp;·&nbsp; <kbd>${keyLabel(settings.keys.pause)}</kbd> or <kbd>Esc</kbd> pause</div>
        <div><b class="warn">Hurry:</b> a snack every ${D.huntLimit}s or TIT-TAR strokes out for ${D.strokeTime}s. The last ${LOW_WARN_TIME}s beep and flash.</div>
        <div><b class="warn">Power-ups:</b> Cheetos = 3 tacos · Michelada = speed · Churros = freeze · Salsa = wide taco · Agua = +5s · any snack = radar · a caught Torta = shield.</div>
        <div><b class="warn">Combo &amp; scores:</b> catch Tortas within ${COMBO_WINDOW}s for up to x${COMBO_MAX}. King +${KING_BONUS} · Pounder +${POUNDER_BONUS} · no-stroke +${NO_STROKE_BONUS}. Top 10 saved here.</div>
        <div><b class="warn">Danger:</b> chanclas and TORTA ABUELA's rolling pin slow TIT-TAR and block tacos. Bacon: touch = stroke out; shoot = Tortas hop.</div>
        <div><b class="warn">Bosses:</b> KING TORTA gives a ${D.kingStroke}s heart attack up close. TORTA POUNDER charges and pounds for ${POUNDER_STROKE_TIME}s. Shoot from far.</div>
        <div><b class="warn">Safe space:</b> touch THE CL@W OF DE@TH B@RN to spin, block other sounds and refill the timer to ${D.barnLimit}s.</div>
        <div><b class="warn">Modes:</b> Relaxed, Normal, Hard${hardWin ? ', Nightmare' : ' (Nightmare after a Hard win)'} · Daily Hunt (${medalHint()}) · Torta Rush · Time Attack (90s) · Boss Rush · Endless Hunt.</div>
        <div><b class="warn">Maps:</b> Festival, Backstage, El Mercado, Afterparty (neon) · piñata = free snack · find the hidden golden taco · phone: sideways, drag, hold 🌮 FIRE.</div>
        <div class="missions" aria-label="Daily missions">${missionsHtml()}</div>
      </div>
      <div class="modes">
        <div class="mode-group" role="group" aria-label="Difficulty">
          ${diffs
            .map((d) => `<button type="button" class="mode-btn${difficulty === d ? ' on' : ''}" data-diff="${d}" aria-pressed="${difficulty === d}">${DIFFICULTY[d].label}</button>`)
            .join('')}
        </div>
        <div class="mode-group" role="group" aria-label="Stage">
          ${(['festival', 'backstage', 'mercado', 'afterparty'] as Stage[])
            .map((s) => `<button type="button" class="mode-btn${stage === s ? ' on' : ''}" data-stage="${s}" aria-pressed="${stage === s}">${s === 'festival' ? 'FESTIVAL' : s === 'backstage' ? 'BACKSTAGE' : s === 'mercado' ? 'EL MERCADO' : 'AFTERPARTY'}</button>`)
            .join('')}
        </div>
        <button type="button" class="mode-btn daily${dailyHunt ? ' on' : ''}" data-daily="1" aria-pressed="${dailyHunt}">📅 DAILY HUNT · ${dailyLabel()}${todayMedal ? ` ${MEDAL_EMOJI[todayMedal] ?? ''}` : ''}</button>
        <button type="button" class="mode-btn rush${rushMode ? ' on' : ''}" data-rush="1" aria-pressed="${rushMode}">⚡ TORTA RUSH</button>
        <button type="button" class="mode-btn rush${bossRush ? ' on' : ''}" data-boss="1" aria-pressed="${bossRush}">👑 BOSS RUSH</button>
        <button type="button" class="mode-btn rush${endlessHunt ? ' on' : ''}" data-endless="1" aria-pressed="${endlessHunt}">♾ ENDLESS HUNT</button>
      </div>
      <div class="modes outfit-row">
        <span class="modes-label">TIT-TAR OUTFIT</span>
        <div class="mode-group" role="group" aria-label="TIT-TAR outfit">${outfitBtns}</div>
      </div>
      <div class="tools">
        <button type="button" class="mode-btn time-attack${timeAttack ? ' on' : ''}" data-ta="1" aria-pressed="${timeAttack}">⏱ TIME ATTACK</button>
        <button type="button" class="mode-btn" id="guide">📖 FIELD GUIDE</button>
        <button type="button" class="mode-btn" id="tutorial-btn">🎓 TUTORIAL</button>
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
  fitTitleCard()
  requestAnimationFrame(fitTitleCard)
  // The card opening animation uses transform; fit again when it ends.
  overlayEl.querySelector('.title-card')?.addEventListener('animationend', fitTitleCard, { once: true })
}

// Fit the start card inside a phone frame (landscape or upright). Desktop keeps its size.
// The phone styles already fit most screens; this only scales the card down if the
// browser bars or a smaller phone leave it no room.
function fitTitleCard() {
  if (!overlayEl.classList.contains('on')) return
  const card = overlayEl.querySelector('.title-card') as HTMLElement | null
  if (!card) return
  card.style.zoom = ''
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const phoneShape = window.innerWidth <= 520 || window.innerHeight <= 500
  if (!coarse || !phoneShape) return
  const cs = getComputedStyle(overlayEl)
  const availW = overlayEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const availH = overlayEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  if (availW <= 0 || availH <= 0) return
  let zoom = 1
  for (let i = 0; i < 3; i++) {
    const r = card.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) break
    const over = Math.min(availW / r.width, availH / r.height)
    if (over >= 0.995) break
    const next = Math.max(0.5, zoom * over * 0.995)
    if (next === zoom) break
    card.style.zoom = String(next)
    const r2 = card.getBoundingClientRect()
    if (r2.width > r.width * 0.995 && r2.height > r.height * 0.995) {
      // This browser ignores zoom; put the card back.
      card.style.zoom = zoom > 1 ? String(zoom) : ''
      break
    }
    zoom = next
  }
}

// Field guide: who is in the barrio, how she moves and what the snacks do.
function renderGuide() {
  const tortaRows = [
    { name: 'ROSITA · VERÓNICA · DORITA · VIOLETA · CELESTE', img: 'torta1', color: '#ff8cc6', tip: 'Classic Tortas. They throw a chancla when you get close. It slows TIT-TAR and blocks tacos briefly.' },
    { name: 'KING TORTA', img: 'king', color: '#ffd34d', tip: 'Starving and royal. Get close and she gives TIT-TAR a long massive heart attack. Shoot her from far away.' },
    { name: 'TORTA POUNDER', img: 'pounder', color: '#5fb0ff', tip: 'Gets close, shouts ¡CHARGE! and rushes at TIT-TAR. A hit pounds him for 3 seconds. Step aside and shoot.' },
    { name: 'TORTA LOCA', img: 'torta2', color: '#ff5a3c', tip: 'Wild and fast. She runs away when TIT-TAR gets close, even when he carries both snacks. Corner her and shoot.' },
    { name: 'TORTA TWINS', img: 'torta1', color: '#b8ff5c', tip: 'The first taco hit splits her into two small TWIN Tortas. Catch both of them to finish the job.' },
    { name: 'TORTA ABUELA', img: 'torta2', color: '#e6b07a', tip: 'Sweet and dangerous. She throws a heavy rolling pin from far away. A hit slows TIT-TAR and blocks tacos. Dodge or freeze her.' },
  ]
  const snackRows: [string, string, string][] = [
    ['🌶', 'Cheetos', 'Spicy triple taco for 8 seconds.'],
    ['⚡', 'Michelada', 'Speed boost for 5 seconds.'],
    ['❄', 'Churros', 'Freezes every Torta for 3 seconds.'],
    ['🥣', 'Salsa', 'Wide taco: a bigger shot that hits a wider area for 6 seconds.'],
    ['💧', 'Agua fresca', 'Adds 5 seconds to the timer (above full), or to the Time Attack clock.'],
    ['📡', 'Any snack', 'Torta radar ping for 4 seconds.'],
    ['🛡', 'Catch a Torta', 'Shield for 6 seconds that blocks one bad hit.'],
    ['🪅', 'Piñata', 'Shoot it and it drops a free random snack.'],
    ['✨', 'Golden taco', 'Hidden on each map. Find it for +250 and the secret GOLDEN outfit.'],
  ]
  overlayEl.innerHTML = `
    <div class="card guide-card">
      <h1><span>FIELD GUIDE</span></h1>
      <p class="lede">Who hides in the barrio, how she moves, and what the snacks do.</p>
      <div class="guide-list">
        ${tortaRows
          .map((r) => `<div class="guide-row" style="--c:${r.color}"><img src="${IMG_SRC[r.img as ImgKey]}" alt="${r.name}" /><div><b>${r.name}</b><span>${r.tip}</span></div></div>`)
          .join('')}
      </div>
      <h2 class="table-title">SNACKS &amp; POWER-UPS</h2>
      <div class="snack-list">
        ${snackRows.map(([icon, name, desc]) => `<div><span>${icon}</span><b>${name}</b><span>${desc}</span></div>`).join('')}
      </div>
      <div class="win-btns"><button class="btn btn-alt" id="guide-back" type="button">BACK</button></div>
    </div>
  `
  overlayEl.classList.add('on')
}

function renderWin() {
  const mode = modeLabel()
  const faces = tortas
    .filter((t) => !t.split)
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
  const winTitle = runTimeAttack || runEndless ? "TIME'S UP!" : '¡TORTAS CAZADAS!'
  const extraNotes: string[] = []
  if (runTimeAttack) extraNotes.push(`TIME ATTACK: ${caughtCount} TORTAS IN ${TIME_ATTACK_TIME} SECONDS`)
  if (runEndless) extraNotes.push(`ENDLESS HUNT: ${caughtCount} TORTAS CAUGHT`)
  if (runBossRush) extraNotes.push('BOSS RUSH CLEARED! KING TORTA AND TORTA POUNDER DOWN')
  if (runChallenge && challenge && challengeWon !== null) {
    extraNotes.push(
      challengeWon
        ? `⚔ CHALLENGE BEAT! YOU BEAT ${escHtml(challenge.by.toUpperCase())}'S ${challenge.score}!`
        : `${escHtml(challenge.by.toUpperCase())} STILL LEADS WITH ${challenge.score}. TRY AGAIN!`,
    )
  }
  if (difficulty === 'nightmare' && !runTimeAttack && !runEndless && !runBossRush) extraNotes.push(`NIGHTMARE ROUND ${nightmareRound} CLEARED! NEXT ROUND: +1 TORTA, LESS TIME`)
  const achHtml = justAch.length
    ? `<p class="ach-new">🏅 NEW ACHIEVEMENT${justAch.length > 1 ? 'S' : ''}: ${justAch.map((id) => ACH_DEFS.find((a) => a.id === id)?.name ?? id).join(' · ')}</p>`
    : ''
  const missionHtml = justMissions.length
    ? `<p class="ach-new">🎯 DAILY MISSION${justMissions.length > 1 ? 'S' : ''} DONE: ${justMissions.map((id) => MISSION_DEFS.find((m) => m.id === id)?.text ?? id).join(' · ')}</p>`
    : ''
  const worldRankHtml = `<p class="world-rank" id="world-rank">${worldRank > 0 ? `🌍 WORLD TOP 10 RANK #${worldRank}!` : ''}</p>`
  const nightmareNext = difficulty === 'nightmare' && !runTimeAttack && !runEndless && !runBossRush && !tutorial
  overlayEl.innerHTML = `
    <div class="card win-card">
      <h1><span>${winTitle}</span></h1>
      ${extraNotes.map((n) => `<p class="unlock">${n}</p>`).join('')}
      <div class="win-faces">
        <div class="win-pick tit" style="--c:#ffd34d"><img src="/images/tit-tar.jpg" alt="TIT-TAR" /><span>TIT-TAR</span></div>
        ${faces}
      </div>
      ${strokes === 0 ? '<p class="flawless">★ NO STROKE RUN! ★</p>' : ''}
      ${medalHtml}
      ${unlockHtml}
      ${achHtml}
      ${missionHtml}
      ${worldRankHtml}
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
      <p class="lede">${runTimeAttack ? `Time Attack is over: ${caughtCount} Tortas caught in ${TIME_ATTACK_TIME} seconds. Good shooting, TIT-TAR.` : runEndless ? `Endless Hunt is over: TIT-TAR caught ${caughtCount} Tortas. Good hunting, TIT-TAR.` : runBossRush ? 'Boss Rush cleared: the King Torta and the Torta Pounder are caught. The barrio is safe tonight.' : 'TIT-TAR got his Cheetos, his Micheladas and his Tortas. The barrio is safe tonight.'}</p>
      ${hsHtml}
      <div class="win-btns">
        ${nightmareNext ? '<button class="btn" id="next-round" type="button">NEXT ROUND ▶</button>' : ''}
        <button class="btn${nightmareNext ? ' btn-alt' : ''}" id="play" type="button">HUNT AGAIN</button>
        <button class="btn btn-alt" id="save-card" type="button">SAVE SCORE CARD</button>
        <button class="btn btn-alt" id="share" type="button">SHARE MY SCORE</button>
        <button class="btn btn-alt" id="challenge" type="button">⚔ CHALLENGE A FRIEND</button>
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

// Share a challenge link: the friend gets the same map and tries to beat this score.
function shareChallenge(btn: HTMLButtonElement) {
  const tm = Math.round(elapsed * 100)
  const base =
    /^https?:$/.test(location.protocol) && !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)
      ? `${location.origin}${location.pathname}`
      : 'https://dcminer80.dpdns.org/'
  const url = `${base}?ch=${lastRunSeed}&by=${encodeURIComponent(lastName)}&sc=${score}&tm=${tm}`
  const text = `TIT-TAR THE TORTA HUNTER — I scored ${score} in ${formatTime(elapsed)} on this map (${modeLabel()}). Same map, can you beat me? ${url}`
  const done = (label: string) => {
    btn.textContent = label
    setTimeout(() => {
      if (btn.isConnected) btn.textContent = '⚔ CHALLENGE A FRIEND'
    }, 1800)
  }
  const copy = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => done('LINK COPIED!')).catch(fallback)
    } else fallback()
  }
  const fallback = () => {
    const box = document.getElementById('share-fallback')
    if (box) box.innerHTML = `<p class="copy-box">${escHtml(text)}</p>`
    done('COPY THE TEXT BELOW')
  }
  if (typeof navigator.share === 'function') {
    navigator.share({ title: 'TIT-TAR THE TORTA HUNTER', text, url }).then(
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

// Draw the social score card (1200x630) with the run result and the Torta faces.
function drawScoreCard(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 1200
  c.height = 630
  const g = c.getContext('2d')!
  const bg = g.createLinearGradient(0, 0, 0, 630)
  bg.addColorStop(0, '#3a1638')
  bg.addColorStop(1, '#140a1a')
  g.fillStyle = bg
  g.fillRect(0, 0, 1200, 630)
  g.strokeStyle = '#ffb648'
  g.lineWidth = 10
  roundRect(g, 22, 22, 1156, 586, 34)
  g.stroke()
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.font = 'italic 900 46px "Arial Black", Impact, sans-serif'
  g.fillStyle = '#ffd34d'
  g.shadowColor = 'rgba(255,150,40,0.5)'
  g.shadowBlur = 18
  g.fillText('TIT-TAR', 600, 86)
  g.shadowBlur = 0
  g.font = 'italic 900 24px "Arial Black", Impact, sans-serif'
  g.fillStyle = '#ff9ccf'
  g.fillText('THE TORTA HUNTER', 600, 120)
  // faces: TIT-TAR and every Torta in this run
  const list: { img: HTMLImageElement; color: string }[] = [{ img: images.titTar, color: '#ffd34d' }]
  for (const t of tortas) if (!t.split) list.push({ img: images[t.img], color: t.color })
  const fh = 86
  const gapX = 12
  const fw = Math.min(fh * 0.85, Math.floor((1040 - (list.length - 1) * gapX) / list.length))
  let fx = 600 - (list.length * fw + (list.length - 1) * gapX) / 2
  for (const f of list) {
    g.save()
    roundRect(g, fx, 142, fw, fh, 14)
    g.clip()
    g.drawImage(f.img, fx, 142, fw, fh)
    g.restore()
    g.strokeStyle = f.color
    g.lineWidth = 5
    roundRect(g, fx, 142, fw, fh, 14)
    g.stroke()
    fx += fw + gapX
  }
  g.font = 'italic 900 116px "Arial Black", Impact, sans-serif'
  g.fillStyle = '#ffffff'
  g.fillText(String(score), 600, 372)
  g.font = 'bold 24px "Trebuchet MS", sans-serif'
  g.fillStyle = '#ffc98a'
  g.fillText(runTimeAttack ? 'TIME ATTACK SCORE' : 'FINAL SCORE', 600, 408)
  g.fillStyle = '#f6e6d2'
  g.fillText(`TIME ${formatTime(elapsed)}  ·  BEST COMBO x${Math.max(1, Math.min(bestCombo, COMBO_MAX))}  ·  ${todayKey()}`, 600, 462)
  g.font = 'italic 900 25px "Arial Black", Impact, sans-serif'
  g.fillStyle = '#ffd34d'
  const mode = modeLabel(' · ')
  g.fillText(mode.length > 58 ? `${mode.slice(0, 56)}…` : mode, 600, 508)
  if (lastMedal) {
    g.font = '900 22px "Arial Black", Impact, sans-serif'
    g.fillStyle = lastMedal.key === 'gold' ? '#ffd34d' : lastMedal.key === 'silver' ? '#d9e2ef' : '#e0955a'
    g.fillText(`${lastMedal.emoji} ${lastMedal.name} MEDAL!`, 600, 540)
  }
  g.font = 'bold 20px "Trebuchet MS", sans-serif'
  g.fillStyle = '#8fd3ff'
  g.fillText('dcminer80.dpdns.org', 600, 580)
  return c
}

// Save the score card as a PNG image for social media.
function saveScoreCard(btn: HTMLButtonElement) {
  const done = (label: string) => {
    btn.textContent = label
    setTimeout(() => {
      if (btn.isConnected) btn.textContent = 'SAVE SCORE CARD'
    }, 1800)
  }
  const finish = (url: string | null) => {
    if (!url) {
      done('SAVE FAILED')
      return
    }
    const a = document.createElement('a')
    a.href = url
    a.download = `tittar-score-${score}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1500)
    done('CARD SAVED!')
  }
  try {
    const c = drawScoreCard()
    if (typeof c.toBlob === 'function') {
      c.toBlob((blob) => finish(blob ? URL.createObjectURL(blob) : c.toDataURL('image/png')), 'image/png')
    } else {
      finish(c.toDataURL('image/png'))
    }
  } catch {
    done('SAVE FAILED')
  }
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
  unlockAch('top10')
  const baseModes = new Set(scores.map((r) => r.mode.split(' · ')[0]))
  if (['RELAXED', 'NORMAL', 'HARD', 'NIGHTMARE'].every((m) => baseModes.has(m))) unlockAch('allmodes')
  // World leaderboard: send the win again under the chosen initials (same run id replaces the old row).
  worldRank = 0
  if (!runTimeAttack && !runEndless && !tutorial) void submitWorldWin(lastName, score, elapsed, modeLabel())
  renderWin()
}

// Remember the mode toggles on this device.
function saveModeFlags(): void {
  try {
    localStorage.setItem('tittar-timeattack', timeAttack ? '1' : '0')
    localStorage.setItem('tittar-rush', rushMode ? '1' : '0')
    localStorage.setItem('tittar-bossrush', bossRush ? '1' : '0')
    localStorage.setItem('tittar-endless', endlessHunt ? '1' : '0')
  } catch {
    // ignore storage failures
  }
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
  const keyBtn = (action: KeyAction, label: string) => {
    const listening = rebindAction === action
    return `<div class="opt key"><span>${label}</span><button type="button" class="key-btn${listening ? ' listening' : ''}" data-rebind="${action}">${listening ? 'PRESS A KEY…' : keyLabel(settings.keys[action])}</button></div>`
  }
  return `<div class="opts">
    ${row('music', 'Music')}
    ${row('voice', 'Voices')}
    ${row('sfx', 'Sound effects')}
    <label class="opt check"><input type="checkbox" data-motion="1"${settings.reduceMotion ? ' checked' : ''} /><span>Reduce motion (less shake and flashing)</span></label>
    <label class="opt check"><input type="checkbox" data-captions="1"${settings.captions ? ' checked' : ''} /><span>Captions (show spoken lines as text)</span></label>
  </div>
  <h2 class="table-title">KEYS</h2>
  <div class="opts keys">
    ${keyBtn('shoot', 'Shoot')}
    ${keyBtn('pause', 'Pause (Esc always works)')}
    ${keyBtn('mute', 'Mute')}
    ${keyBtn('full', 'Full screen')}
  </div>
  <p class="medal-note">Move stays W A S D or the arrow keys. Click a key, then press the new key. Esc cancels.</p>`
}

function renderOptions() {
  overlayEl.innerHTML = `
    <div class="card">
      <h1><span>OPTIONS</span></h1>
      <p class="lede">Set the volume, motion, captions and keys. The game saves these on this device.</p>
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
  const achUnlocked = ACH_DEFS.filter((a) => achievements[a.id]).length
  const achHtml = `<h2 class="table-title">ACHIEVEMENTS ${achUnlocked}/${ACH_DEFS.length}</h2>
    <div class="ach-grid">${ACH_DEFS.map((a) => `<div class="ach${achievements[a.id] ? ' on' : ''}"><b>${achievements[a.id] ? '✅' : '🔒'} ${a.name}</b><span>${a.desc}</span></div>`).join('')}</div>`
  if (worldBoardState === 'idle') worldBoardState = 'loading'
  overlayEl.innerHTML = `
    <div class="card">
      <h1><span>TOP 10</span></h1>
      <h2 class="table-title">🌍 WORLD TOP 10 &amp; TODAY'S WINNERS</h2>
      <div id="world-board">${worldBoardHtml()}</div>
      <h2 class="table-title">THIS DEVICE TOP 10</h2>
      ${scoresTableHtml()}
      <p class="medal-note">Daily Hunt medals: ${medalHint()}</p>
      ${dailyHtml}
      ${achHtml}
      <div class="win-btns"><button class="btn btn-alt" id="scores-back" type="button">BACK</button></div>
    </div>
  `
  overlayEl.classList.add('on')
  void fetchWorldBoard()
}

// Pause card: shown over the frozen hunt.
function renderPause() {
  overlayEl.innerHTML = `
    <div class="card pause-card">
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
  captionT = 0
  captionsEl.classList.remove('on')
  powersEl.innerHTML = ''
  lastHud.combo = -1
  lastHud.powers = '-'
  resize() // back to the upright title in portrait-locked in-app browsers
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
  showCaption(text)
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
fireBtn.addEventListener('contextmenu', (e) => e.preventDefault())

// Tutorial hint bar: the SKIP button ends the practice run.
tutorialEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#tut-skip')) {
    ensureAudio()
    endTutorial()
  }
})

overlayEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
  if (!btn) {
    // A click on the title screen wakes the sound, so the title music can play.
    if (phase === 'title') ensureAudio()
    return
  }
  if (btn.disabled) return
  ensureAudio()
  if (rebindAction && !btn.dataset.rebind) rebindAction = null
  if (btn.dataset.rebind) {
    rebindAction = btn.dataset.rebind as KeyAction
    renderOptions()
    return
  }
  const diff = btn.dataset.diff as Difficulty | undefined
  if (diff && diff in DIFFICULTY) {
    if (diff === 'nightmare' && !hardWin) return
    difficulty = diff
    if (diff !== 'nightmare' && nightmareRound !== 1) {
      nightmareRound = 1
      try {
        localStorage.setItem('tittar-nmround', '1')
      } catch {
        // ignore storage failures
      }
    }
    try {
      localStorage.setItem('tittar-diff', diff)
    } catch {
      // ignore storage failures
    }
    renderTitle()
    return
  }
  const st = btn.dataset.stage
  if (st === 'festival' || st === 'backstage' || st === 'mercado' || st === 'afterparty') {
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
    if (dailyHunt) {
      timeAttack = false
      rushMode = false
      bossRush = false
      endlessHunt = false
    }
    saveModeFlags()
    renderTitle()
    return
  }
  if (btn.dataset.rush !== undefined) {
    rushMode = !rushMode
    if (rushMode) {
      timeAttack = false
      dailyHunt = false
      bossRush = false
      endlessHunt = false
    }
    saveModeFlags()
    renderTitle()
    return
  }
  if (btn.dataset.ta !== undefined) {
    timeAttack = !timeAttack
    if (timeAttack) {
      dailyHunt = false
      rushMode = false
      bossRush = false
      endlessHunt = false
    }
    saveModeFlags()
    renderTitle()
    return
  }
  if (btn.dataset.boss !== undefined) {
    bossRush = !bossRush
    if (bossRush) {
      timeAttack = false
      rushMode = false
      dailyHunt = false
      endlessHunt = false
    }
    saveModeFlags()
    renderTitle()
    return
  }
  if (btn.dataset.endless !== undefined) {
    endlessHunt = !endlessHunt
    if (endlessHunt) {
      timeAttack = false
      rushMode = false
      dailyHunt = false
      bossRush = false
    }
    saveModeFlags()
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
  if (btn.id === 'options-back' || btn.id === 'scores-back' || btn.id === 'guide-back') {
    renderTitle()
    return
  }
  if (btn.id === 'scores') {
    renderScores()
    return
  }
  if (btn.id === 'guide') {
    renderGuide()
    return
  }
  if (btn.id === 'tutorial-btn') {
    startTutorial()
    return
  }
  if (btn.id === 'next-round') {
    nightmareRound++
    try {
      localStorage.setItem('tittar-nmround', String(nightmareRound))
    } catch {
      // ignore storage failures
    }
    startRun()
    return
  }
  if (btn.id === 'save-card') {
    saveScoreCard(btn)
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
  if (btn.id === 'challenge') {
    shareChallenge(btn)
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
  } else if (el.dataset.captions !== undefined) {
    settings.captions = el.checked
    saveSettings()
    if (!settings.captions) {
      captionT = 0
      captionsEl.classList.remove('on')
    }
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
  showCaption(INTRO_LINE, INTRO_TIME)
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
  showCaption(text)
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

// ---------- daily missions ----------

// Today's three missions: picked from the pool by the date, so every player gets the same three.
function missionDaySeed(): number {
  let h = 2166136261
  for (const ch of todayKey() + 'missions') {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function dailyMissions(): MissionDef[] {
  const rng = mulberry32(missionDaySeed())
  const pool = [...MISSION_DEFS]
  const picks: MissionDef[] = []
  for (let i = 0; i < 3 && pool.length; i++) picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
  return picks
}

function saveMissions(): void {
  try {
    localStorage.setItem('tittar-missions', JSON.stringify(missions))
  } catch {
    // ignore storage failures
  }
}

// A new day starts a new mission list with empty progress.
function ensureMissions(): void {
  if (missions.day === todayKey()) return
  missions = { day: todayKey(), progress: {}, done: {} }
  justMissions = []
  saveMissions()
}

// Add progress to a daily mission. When it finishes, add its reward to the score.
function missionAdd(id: string, n = 1): void {
  if (tutorial) return
  ensureMissions()
  const def = dailyMissions().find((m) => m.id === id)
  if (!def || missions.done[id]) return
  const cur = Number(missions.progress[id]) || 0
  if (cur >= def.target) return
  const next = Math.min(def.target, cur + n)
  missions.progress[id] = next
  if (next >= def.target) {
    missions.done[id] = true
    score += def.reward
    justMissions.push(id)
    if (phase === 'playing') {
      addText(player.x, player.y - 176, `🎯 MISSION DONE! +${def.reward}`, '#7fe08a', true)
      sfx.power()
    }
    if (dailyMissions().every((m) => missions.done[m.id])) {
      if (!missionWin) {
        missionWin = true
        try {
          localStorage.setItem('tittar-campeon', '1')
        } catch {
          // ignore storage failures
        }
      }
      unlockAch('missions')
      if (phase === 'playing') addText(player.x, player.y - 204, 'ALL MISSIONS! CAMPEON OUTFIT UNLOCKED!', '#ffd34d', true)
    }
  }
  saveMissions()
}

function missionsHtml(): string {
  return dailyMissions()
    .map((m) => {
      const done = !!missions.done[m.id]
      const p = Math.min(m.target, Number(missions.progress[m.id]) || 0)
      return `<span class="mission${done ? ' done' : ''}">${done ? '✅' : '🎯'} ${m.text}${m.target > 1 ? ` ${p}/${m.target}` : ''}</span>`
    })
    .join('')
}

// ---------- world leaderboard (shared link only) ----------

function worldBoardHtml(): string {
  if (worldBoardState === 'loading' || worldBoardState === 'idle') return '<p class="no-scores">Loading world scores…</p>'
  if (!worldBoard) return '<p class="no-scores">World board is offline here. It works on the shared link while the host computer is on.</p>'
  const b = worldBoard
  const table = (title: string, rows: BoardRow[], empty: string) =>
    rows.length
      ? `<h3 class="wb-title">${title}</h3><table class="score-table"><thead><tr><th>#</th><th>Name</th><th>Score</th><th>Time</th><th>Mode</th></tr></thead><tbody>${rows
          .map((r, i) => `<tr><td>${i + 1}</td><td class="nm">${escHtml(r.name)}</td><td>${r.score}</td><td>${formatTime(r.time)}</td><td class="md">${escHtml(r.mode)}</td></tr>`)
          .join('')}</tbody></table>`
      : `<h3 class="wb-title">${title}</h3><p class="no-scores">${empty}</p>`
  return `${table('🌍 WORLD TOP 10', b.top, 'No world scores yet. Win a hunt to be the first!')}${table("🔥 TODAY'S WINNERS", b.today, 'No winners yet today.')}<p class="medal-note">🌍 ${b.wins} wins from ${b.players} players on the shared link.</p>`
}

async function fetchWorldBoard(): Promise<void> {
  if (typeof fetch !== 'function') {
    worldBoardState = 'off'
    return
  }
  if (worldBoardState === 'idle') worldBoardState = 'loading'
  try {
    const res = await fetch(`/api/leaderboard?day=${todayKey()}`, { cache: 'no-store' })
    if (!res.ok) throw new Error('offline')
    const data = (await res.json()) as { ok?: boolean; top?: BoardRow[]; today?: BoardRow[]; wins?: number; players?: number }
    if (!data || data.ok !== true) throw new Error('offline')
    worldBoard = {
      top: Array.isArray(data.top) ? data.top : [],
      today: Array.isArray(data.today) ? data.today : [],
      wins: Number(data.wins) || 0,
      players: Number(data.players) || 0,
    }
    worldBoardState = 'ok'
  } catch {
    worldBoardState = worldBoard ? 'ok' : 'off'
  }
  const el = document.getElementById('world-board')
  if (el) el.innerHTML = worldBoardHtml()
}

async function submitWorldWin(name: string, runScore: number, runElapsed: number, mode: string): Promise<void> {
  if (typeof fetch !== 'function') return
  try {
    const res = await fetch('/api/win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score: runScore, time: Number(runElapsed.toFixed(2)), mode, day: todayKey(), run: runId }),
    })
    if (!res.ok) return
    const data = (await res.json()) as { ok?: boolean; rank?: number }
    if (!data || data.ok !== true) return
    worldRank = Number(data.rank) || 0
    const el = document.getElementById('world-rank')
    if (el) el.textContent = worldRank > 0 ? `🌍 WORLD TOP 10 RANK #${worldRank}!` : ''
    void fetchWorldBoard()
  } catch {
    // offline or local file: no world board
  }
}

// One line that names the run: difficulty, rush, stage and Daily Hunt.
function modeLabel(sep = ' · '): string {
  const base = DIFFICULTY[difficulty].label
  const nm = difficulty === 'nightmare' && nightmareRound > 1 && !runTimeAttack && !runEndless && !runBossRush ? `${sep}ROUND ${nightmareRound}` : ''
  const ta = runTimeAttack ? `${sep}TIME ATTACK` : ''
  const rush = rushMode && !runTimeAttack && !runEndless && !runBossRush ? `${sep}TORTA RUSH` : ''
  const boss = runBossRush ? `${sep}BOSS RUSH` : ''
  const endless = runEndless ? `${sep}ENDLESS HUNT` : ''
  const st = stage === 'backstage' ? `${sep}BACKSTAGE` : stage === 'mercado' ? `${sep}EL MERCADO` : stage === 'afterparty' ? `${sep}AFTERPARTY` : ''
  const daily = runDaily ? `${sep}DAILY HUNT ${todayKey()}` : ''
  return `${base}${nm}${ta}${rush}${boss}${endless}${st}${daily}`
}

function medalHint(): string {
  return DAILY_MEDALS.map((m) => `${m.emoji} ${m.name.toLowerCase()} ≤ ${formatTime(m.max)}`).join(' · ')
}

function startRun() {
  tutorial = false
  tutorialDoneT = 0
  tutorialStep = 0
  tutorialEl.classList.remove('on')
  tutorialEl.innerHTML = ''
  runTimeAttack = timeAttack
  runBossRush = bossRush && !runTimeAttack
  runEndless = endlessHunt && !runTimeAttack && !runBossRush
  runDaily = dailyHunt && !runTimeAttack && !runBossRush && !runEndless
  runChallenge = challenge !== null && !runDaily
  runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  worldRank = 0
  justMissions = []
  const d = DIFFICULTY[difficulty]
  huntLimit = d.huntLimit
  barnLimit = d.barnLimit
  strokeTime = d.strokeTime
  kingStrokeTime = d.kingStroke
  kingRange = d.kingRange
  baconCount = d.baconCount
  tortaSpeedMul = d.tortaSpeed
  // Nightmare endless rounds: one more Torta and 1 second less snack time per round.
  if (difficulty === 'nightmare' && !runTimeAttack && !runBossRush && !runEndless) {
    huntLimit = Math.max(NIGHTMARE_MIN_HUNT, d.huntLimit - (nightmareRound - 1))
  }
  // Torta Rush: every Torta starts awake (resetWorld) and the snack timer is short.
  if (rushMode && !runTimeAttack && !runEndless && !runBossRush) {
    huntLimit = Math.max(5, Math.round(huntLimit * 0.5))
    tortaSpeedMul *= 1.15
  }
  extraTortas = difficulty === 'nightmare' && !runTimeAttack && !runBossRush && !runEndless ? nightmareRound - 1 : 0
  taTime = TIME_ATTACK_TIME
  paused = false
  if (ac && (ac.state as string) !== 'running') {
    try {
      void ac.resume()
    } catch {
      // audio resume is optional
    }
  }
  resetWorld(runDaily ? dailySeed() : runChallenge && challenge ? challenge.seed : undefined)
  runStartUnlocked = unlockedKeys()
  metalOn = true
  introT = INTRO_TIME
  phase = 'playing'
  captionT = 0
  captionsEl.classList.remove('on')
  overlayEl.classList.remove('on')
  overlayEl.innerHTML = ''
  hudEl.classList.add('on')
  hudEl.classList.add('intro')
  app.classList.add('playing')
  resize() // may turn the game sideways in a portrait-locked in-app browser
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

// ---------- tutorial ----------

function renderTutorialHint() {
  if (!tutorial) {
    tutorialEl.classList.remove('on')
    tutorialEl.innerHTML = ''
    return
  }
  if (tutorialStep >= 4) {
    tutorialEl.innerHTML = '<span class="tut-tag">TUTORIAL COMPLETE!</span><span class="tut-text">Nice shooting, TIT-TAR!</span>'
    tutorialEl.classList.add('on')
    return
  }
  const steps = [
    'MOVE: press <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys',
    `SHOOT A SNACK: aim with the mouse, then click or press <kbd>${keyLabel(settings.keys.shoot)}</kbd>`,
    'GRAB BOTH SNACKS: one Cheetos and one Michelada',
    'CATCH THE TORTA: hit her with a taco while you carry both snacks',
  ]
  tutorialEl.innerHTML = `<span class="tut-tag">TUTORIAL ${tutorialStep + 1}/4</span><span class="tut-text">${steps[tutorialStep]}</span><button type="button" class="mode-btn" id="tut-skip">SKIP (X)</button>`
  tutorialEl.classList.add('on')
}

// Practice run: a calm world with one Torta and two snacks close by, with hints.
function startTutorial() {
  tutorial = true
  runTimeAttack = false
  runDaily = false
  runBossRush = false
  runEndless = false
  runChallenge = false
  paused = false
  extraTortas = 0
  if (ac && (ac.state as string) !== 'running') {
    try {
      void ac.resume()
    } catch {
      // audio resume is optional
    }
  }
  huntLimit = 999
  barnLimit = 30
  strokeTime = 4
  kingStrokeTime = 7
  kingRange = 112
  baconCount = 6
  tortaSpeedMul = 0.75
  resetWorld()
  tutorialStep = 0
  tutorialMoved = 0
  tutorialLastX = player.x
  tutorialLastY = player.y
  tutorialDoneT = 0
  metalOn = true
  introT = 0
  phase = 'playing'
  captionT = 0
  captionsEl.classList.remove('on')
  overlayEl.classList.remove('on')
  overlayEl.innerHTML = ''
  hudEl.classList.add('on')
  hudEl.classList.remove('intro')
  app.classList.add('playing')
  resize() // may turn the game sideways in a portrait-locked in-app browser
  applyVolumes()
  try {
    window.speechSynthesis?.resume()
  } catch {
    // speech is optional
  }
  keys.clear()
  mouse.down = false
  lastHud.cheetos = -1
  lastHud.michelada = -1
  lastHud.tortas = -1
  lastHud.time = ''
  lastHud.combo = -1
  lastHud.powers = '-'
  updateHud()
  renderTutorialHint()
  mouse.x = view.w / 2 + 120
  mouse.y = view.h / 2
}

function endTutorial() {
  tutorial = false
  tutorialStep = 0
  tutorialDoneT = 0
  tutorialEl.classList.remove('on')
  tutorialEl.innerHTML = ''
  app.classList.remove('playing')
  toTitle()
}

// ---------- input ----------

window.addEventListener('keydown', (e) => {
  // Options key rebinding: the next key pressed becomes that action's key.
  if (rebindAction) {
    e.preventDefault()
    e.stopPropagation()
    if (e.code === 'Escape') {
      rebindAction = null
      renderOptions()
      return
    }
    const modifiers = ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock', 'Tab']
    if (modifiers.includes(e.code)) return
    const act = rebindAction
    settings.keys[act] = e.code
    rebindAction = null
    saveSettings()
    renderOptions()
    return
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
  if (phase === 'title') ensureAudio() // a key press wakes the sound on the title screen
  const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT'
  if (typing) return // let the initials box take the letters
  if (e.code === settings.keys.mute && !e.repeat) toggleMute()
  if (e.code === settings.keys.full && !e.repeat) toggleFullscreen()
  // Escape skips the tutorial; the pause key (or Esc in a hunt) pauses and resumes.
  if (tutorial && e.code === 'Escape' && !e.repeat) {
    endTutorial()
    return
  }
  if ((e.code === settings.keys.pause || e.code === 'Escape') && phase === 'playing' && !e.repeat) {
    togglePause()
    return
  }
  if (paused) {
    if (e.code === 'Enter' && !e.repeat) resumeGame()
    return
  }
  if (tutorial && e.code === 'KeyX' && !e.repeat) {
    endTutorial()
    return
  }
  keys.add(e.code)
  if (e.code === 'Enter' && phase !== 'playing') {
    ensureAudio()
    startRun()
  }
})

window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
})

function clearHeldInput() {
  keys.clear()
  mouse.down = false
  touch.id = -1
  touch.dx = 0
  touch.dy = 0
  fireHeld = false
}
window.addEventListener('blur', clearHeldInput)

// On iPhone, locking the phone or switching apps stops the audio and can leave
// the old AudioContext silent. On the next tap, ensureAudio() builds a new one.
// Also drop any held touch so TIT-TAR does not keep moving or firing.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (ac) audioHidden = true
    clearHeldInput()
  }
})

canvas.addEventListener('contextmenu', (e) => e.preventDefault())

// Pointer position in game pixels. In sideways mode the app is rotated 90 degrees
// clockwise inside the upright window, so the window axes swap.
function pointerPos(e: PointerEvent) {
  if (sideways) return { x: e.clientY, y: view.h - e.clientX }
  return { x: e.clientX, y: e.clientY }
}

canvas.addEventListener('pointerdown', (e) => {
  if (phase !== 'playing') return
  ensureAudio()
  const p = pointerPos(e)
  if (e.pointerType === 'touch') {
    touch.id = e.pointerId
    touch.sx = p.x
    touch.sy = p.y
    touch.dx = 0
    touch.dy = 0
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  } else if (e.button === 0) {
    mouse.x = p.x
    mouse.y = p.y
    mouse.down = true
  }
})

canvas.addEventListener('pointermove', (e) => {
  const p = pointerPos(e)
  if (e.pointerType === 'touch') {
    if (e.pointerId !== touch.id) return
    let dx = p.x - touch.sx
    let dy = p.y - touch.sy
    const len = Math.hypot(dx, dy)
    const max = 64
    if (len > max) {
      touch.sx = p.x - (dx / len) * max
      touch.sy = p.y - (dy / len) * max
      dx = (dx / len) * max
      dy = (dy / len) * max
    }
    touch.dx = dx / max
    touch.dy = dy / max
    return
  }
  mouse.x = p.x
  mouse.y = p.y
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
  // Sideways play: only while a run is on, in an in-app browser, on a touch
  // screen held upright. If the app can rotate and the phone does turn, the
  // normal landscape layout comes back by itself.
  const wantSideways =
    app.classList.contains('playing') &&
    window.innerWidth < window.innerHeight &&
    window.matchMedia('(pointer: coarse)').matches &&
    IN_APP_UA.test(navigator.userAgent || '')
  if (wantSideways !== sideways) {
    sideways = wantSideways
    app.classList.toggle('sideways', sideways)
    touch.id = -1
    touch.dx = 0
    touch.dy = 0
    mouse.down = false
  }
  if (sideways) {
    app.style.width = `${window.innerHeight}px`
    app.style.height = `${window.innerWidth}px`
  } else {
    app.style.width = ''
    app.style.height = ''
  }
  view.w = sideways ? window.innerHeight : window.innerWidth
  view.h = sideways ? window.innerWidth : window.innerHeight
  view.dpr = Math.min(window.devicePixelRatio || 1, 2)
  view.zoom = clamp(Math.min(view.w / 1200, view.h / 780), 0.6, 1.1)
  canvas.width = Math.round(view.w * view.dpr)
  canvas.height = Math.round(view.h * view.dpr)
  fitTitleCard()
}
window.addEventListener('resize', resize)
window.addEventListener('orientationchange', () => requestAnimationFrame(fitTitleCard))
window.visualViewport?.addEventListener('resize', () => requestAnimationFrame(fitTitleCard))

// ---------- render + loop ----------

function render() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  ctx.fillStyle = '#0b0812'
  ctx.fillRect(0, 0, view.w, view.h)
  // Slow-motion finish: zoom toward the last caught Torta while the world slows down.
  const winningCatch = winIn > 0 && !runTimeAttack && !runEndless && caughtCount >= catchTotal()
  const zoomK = finalSlowT > 0 ? clamp(1 - finalSlowT / FINAL_SLOW_TIME, 0, 1) : winningCatch ? 1 : 0
  const docZoom = 1 + zoomK * 0.38
  const camX = cam.x + (finalFocus.x - cam.x) * zoomK * 0.55
  const camY = cam.y + (finalFocus.y - cam.y) * zoomK * 0.55
  ctx.save()
  ctx.translate(view.w / 2, view.h / 2)
  if (episodeT > 0 && !settings.reduceMotion) ctx.translate((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16)
  ctx.scale(view.zoom * docZoom, view.zoom * docZoom)
  ctx.translate(-camX, -camY)
  const halfW = view.w / (2 * view.zoom * docZoom) + 60
  const halfH = view.h / (2 * view.zoom * docZoom) + 60
  const left = camX - halfW
  const right = camX + halfW
  const top = camY - halfH
  const bottom = camY + halfH

  drawGround(ctx, left, top, right, bottom)
  drawFestival(ctx, left, top, right, bottom, animTime)
  drawItems(ctx, animTime)
  drawGoldenTaco(ctx, animTime)
  for (const p of pinatas) {
    if (p.x < left - 80 || p.x > right + 80 || p.y < top - 80 || p.y > bottom + 80) continue
    drawPinata(ctx, p, animTime)
  }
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
    drawTaco(ctx, tc.x, tc.y, tc.wide ? 1.65 : 1.08, tc.angle + Math.sin((TACO_LIFE - tc.life) * 16) * 0.3)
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
  const showLow = !ep && winIn <= 0 && huntT > 0 && huntT <= LOW_WARN_TIME && !runTimeAttack && !tutorial // last seconds before a stroke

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
  const nextLabel = runTimeAttack
    ? `TIME ATTACK ${Math.ceil(taTime)}s`
    : kingAttack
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
  const ratio = ep ? 0 : runTimeAttack ? clamp(taTime / TIME_ATTACK_TIME, 0, 1) : clamp(huntT / huntLimit, 0, 1)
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
  // Challenge link: ?ch=<seed>&by=<name>&sc=<score>&tm=<time in 1/100 s>
  try {
    const q = new URLSearchParams(location.search)
    const chSeed = Number(q.get('ch'))
    if (Number.isFinite(chSeed) && chSeed > 0) {
      const by = (q.get('by') || 'A FRIEND').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 12) || 'A FRIEND'
      const sc = Math.max(0, Math.floor(Number(q.get('sc')) || 0))
      const tm = Math.max(0, Math.floor(Number(q.get('tm')) || 0))
      challenge = { seed: Math.floor(chSeed), by, score: sc, timeMs: tm }
    }
  } catch {
    // ignore bad challenge links
  }
  ensureMissions()
  resetWorld()
  void fetchWorldBoard()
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
      setIntro(v: number) {
        introT = v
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
      get voiceElementPlays() {
        return voiceElementPlays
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
      get pinatas() {
        return pinatas
      },
      get freezeT() {
        return freezeT
      },
      get salsaT() {
        return salsaT
      },
      get tutorial() {
        return tutorial
      },
      get tutorialStep() {
        return tutorialStep
      },
      get timeAttack() {
        return timeAttack
      },
      get runTimeAttack() {
        return runTimeAttack
      },
      get taTime() {
        return taTime
      },
      setTa(v: number) {
        taTime = v
      },
      get nightmareRound() {
        return nightmareRound
      },
      get backWin() {
        return backWin
      },
      get achievements() {
        return achievements
      },
      get justAch() {
        return justAch
      },
      get catchTotal() {
        return catchTotal()
      },
      get extraTortas() {
        return extraTortas
      },
      get captionT() {
        return captionT
      },
      hitPinata() {
        breakPinata(0)
      },
      drawCard() {
        return drawScoreCard().toDataURL('image/png')
      },
      get goldenTaco() {
        return goldenTaco
      },
      get goldenFound() {
        return goldenFound
      },
      get bossRush() {
        return bossRush
      },
      get endlessHunt() {
        return endlessHunt
      },
      get runBossRush() {
        return runBossRush
      },
      get runEndless() {
        return runEndless
      },
      get bossStage() {
        return bossStage
      },
      get bossPending() {
        return bossPending
      },
      get finalSlowT() {
        return finalSlowT
      },
      get worldRank() {
        return worldRank
      },
      get worldBoard() {
        return worldBoard
      },
      get worldBoardState() {
        return worldBoardState
      },
      get lastRunSeed() {
        return lastRunSeed
      },
      get runId() {
        return runId
      },
      get missions() {
        return missions
      },
      get todayMissions() {
        return dailyMissions()
      },
      get missionWin() {
        return missionWin
      },
      get challenge() {
        return challenge
      },
      get runChallenge() {
        return runChallenge
      },
      collectGolden() {
        collectGoldenTaco()
      },
      addMission(id: string, n = 1) {
        missionAdd(id, n)
      },
      finishRun,
      fetchWorldBoard,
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
