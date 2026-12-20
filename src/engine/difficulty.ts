// Campaign difficulty: one table of everything Easy, Normal and Hard change. The arena modes
// (Open Sky, Squadron) always fly by ARENA_AI so their leaderboards stay comparable.

export type DifficultyId = 'easy' | 'normal' | 'hard'

export const DIFFICULTY_IDS: readonly DifficultyId[] = ['easy', 'normal', 'hard']

export interface DifficultySpec {
  id: DifficultyId
  label: string
  /** Player's hull: multiplier on the airframe's max HP (armour). */
  playerHpMult: number
  /** Multiplier on every hit the player takes. */
  damageTakenMult: number
  /** How close an enemy round must pass to hit the player, in metres (the arena uses 20). */
  playerHitRadius: number
  /** Enemy guns: spread (radians) of rounds aimed at the player, and how well lined up they must be to fire. */
  enemyGunSpread: number
  enemyGunConeDeg: number
  /** Enemy guns fire in bursts at the player: seconds on, then seconds off. */
  enemyBurstSec: number
  enemyBurstPauseSec: number
  /** Seconds between an enemy pilot's fresh looks at the fight (reaction time). */
  enemyReactionSec: number
  /** Enemy turn rate and cruise speed, as multipliers (the player's jet out-turns Easy enemies). */
  enemyAgility: number
  enemySpeedMult: number
  /** Seconds an enemy circles the player without a shot before it extends and offers one. */
  enemyStalemateSec: number
  /** Enemy aircraft hull (fighters, bombers, aces) as a multiplier: longer fights on harder settings. */
  enemyHpMult: number
  /** Enemy missile lock on the player takes this many times longer: the warning before a launch. */
  enemyLockTimeMult: number
  /** At least this long between enemy missile launches at the player, and at most this many in flight. */
  enemyMissileGapSec: number
  enemyMissilesInFlight: number
  /** Enemy pilots allowed to attack the player at once; the rest hold off or fight wingmen. */
  maxAttackers: number
  /** Seconds an enemy keeps an attack on the player before it breaks off and lets another try. */
  attackWindowSec: number
  /** Flares carried, seconds to reload one, and the least chance a flare pulls a missile off. */
  playerFlares: number
  flareReloadSec: number
  playerFlareChance: number
  /** Untouchable seconds at the mission start and after a respawn. */
  spawnShieldSec: number
  respawnShieldSec: number
  /**
   * Seconds after the start (and a third of it after a respawn) when only one enemy may attack the
   * player, enemy missiles come half as often and hits do this share of their damage: nobody is
   * overwhelmed while finding their feet.
   */
  graceSec: number
  graceDamageMult: number
  /** Lives in a campaign mission (respawning at the last checkpoint); null = unlimited. */
  lives: number | null
  /** Reaching a checkpoint repairs this share of the hull and refills flares. */
  checkpointRepair: number
  /** How far the Stormcrow's flak bursts land from where the player is heading, in metres. */
  flakSpread: number
}

export const DIFFICULTIES: Record<DifficultyId, DifficultySpec> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    playerHpMult: 1.6,
    damageTakenMult: 0.42,
    playerHitRadius: 9,
    enemyGunSpread: 0.06,
    enemyGunConeDeg: 4,
    enemyBurstSec: 0.45,
    enemyBurstPauseSec: 1.9,
    enemyReactionSec: 0.62,
    enemyAgility: 0.66,
    enemySpeedMult: 0.9,
    enemyStalemateSec: 5,
    enemyHpMult: 0.9,
    enemyLockTimeMult: 2.4,
    enemyMissileGapSec: 10,
    enemyMissilesInFlight: 1,
    maxAttackers: 1,
    attackWindowSec: 9,
    playerFlares: 8,
    flareReloadSec: 3,
    playerFlareChance: 0.95,
    spawnShieldSec: 12,
    respawnShieldSec: 7,
    graceSec: 60,
    graceDamageMult: 0.5,
    lives: null,
    checkpointRepair: 0.5,
    flakSpread: 150,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    playerHpMult: 1.25,
    damageTakenMult: 0.85,
    playerHitRadius: 15,
    enemyGunSpread: 0.04,
    enemyGunConeDeg: 4,
    enemyBurstSec: 0.8,
    enemyBurstPauseSec: 1,
    enemyReactionSec: 0.42,
    enemyAgility: 0.9,
    enemySpeedMult: 0.95,
    enemyStalemateSec: 8,
    enemyHpMult: 1.15,
    enemyLockTimeMult: 1.5,
    enemyMissileGapSec: 5,
    enemyMissilesInFlight: 1,
    maxAttackers: 2,
    attackWindowSec: 11,
    playerFlares: 6,
    flareReloadSec: 4.2,
    playerFlareChance: 0.85,
    spawnShieldSec: 10,
    respawnShieldSec: 5,
    graceSec: 60,
    graceDamageMult: 0.6,
    lives: 2,
    checkpointRepair: 0.35,
    flakSpread: 115,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    playerHpMult: 1.1,
    damageTakenMult: 0.85,
    playerHitRadius: 15,
    enemyGunSpread: 0.034,
    enemyGunConeDeg: 3.6,
    enemyBurstSec: 0.9,
    enemyBurstPauseSec: 0.9,
    enemyReactionSec: 0.28,
    enemyAgility: 0.92,
    enemySpeedMult: 1,
    enemyStalemateSec: 13,
    enemyHpMult: 1.5,
    enemyLockTimeMult: 1.2,
    enemyMissileGapSec: 4.5,
    enemyMissilesInFlight: 2,
    maxAttackers: 2,
    attackWindowSec: 14,
    playerFlares: 5,
    flareReloadSec: 5.2,
    playerFlareChance: 0.7,
    spawnShieldSec: 7,
    respawnShieldSec: 4,
    graceSec: 40,
    graceDamageMult: 0.75,
    lives: 2,
    checkpointRepair: 0.25,
    flakSpread: 90,
  },
}

/**
 * Open Sky and Squadron: the AI's guns, missiles and attack limits are Normal's, its jets fly as
 * they always have, and the player's hull, flares and lives are untouched.
 */
export const ARENA_AI: DifficultySpec = {
  ...DIFFICULTIES.normal,
  enemyHpMult: 1,
  enemyAgility: 1,
  enemySpeedMult: 1,
  maxAttackers: 3,
  lives: null,
  graceSec: 0,
  graceDamageMult: 1,
}

export function isDifficultyId(v: unknown): v is DifficultyId {
  return v === 'easy' || v === 'normal' || v === 'hard'
}

export function getDifficulty(id: unknown): DifficultySpec {
  return isDifficultyId(id) ? DIFFICULTIES[id] : DIFFICULTIES.normal
}
