// The 12-mission campaign: what each mission is, says and pays. How each one plays (spawns,
// phases, checkpoints, win and loss) is in `src/engine/campaign.ts`.
//
// Missions 1-6 kept their numbers and tasks from the original six-mission campaign, so old saves
// keep their clears and the boards `mission-1`..`mission-6` stay comparable; 7-12 are new.
//   1-3  Flight school: steering, then burner and guns, then missiles and flares (one thing at a time)
//   4    Canyon run: low gates under SAM radar, then a strike on the bunker
//   5    Cargo escort through the glacier pass
//   6    Eclipse: two wingmen, then a duel with their ace
//   7    Intercept bombers before they reach the carrier
//   8    Ground strike on three radar sites
//   9    Carrier defence against three waves
//   10   Night storm: oil rigs and their guard in a thunderstorm
//   11   Ace duels: three aces, one at a time
//   12   Stormcrow: a flying fortress in three phases

import type { AirspaceMapId } from './maps'
import type { AirframeId, WeaponId } from './progression'

export type GameModeId = 'campaign' | 'opensky' | 'squadron' | 'coop'

export interface RadioBriefLine {
  speaker: string
  text: string
}

export interface CampaignMissionDef {
  num: number
  id: string
  title: string
  shortTitle: string
  /** Training missions teach one thing each; the rest are sorties. */
  kind: 'training' | 'sortie'
  mapId: AirspaceMapId
  /** Darker sky and fog, moonlight and lightning (mission 10). */
  night?: boolean
  /** Two short lines shown before launch and called on the radio at the start. */
  briefing: RadioBriefLine[]
  /** What must be done, in order, in a few words each. */
  objectives: string[]
  /**
   * The time star: clear within this many seconds. Set from the bot pilot's Normal clear times
   * (scripts/campaign-bench.ts) with room for a person: roughly 1.5-2x the faster bot's median.
   */
  parSec: number
  unlockSummary: string
  rewardCredits: number
  rewardXp: number
  hasCarrierLaunch: boolean
  /** Weapons the mission hands the player (the flight-school missions add one at a time). */
  weapons: WeaponId[]
  enemyAirframe: AirframeId
}

const ALL_WEAPONS: WeaponId[] = ['vulcan', 'sidewinder', 'amraam', 'agm88']

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = [
  {
    num: 1,
    id: 'm1-solo-flight',
    title: 'First flight',
    shortTitle: 'First flight',
    kind: 'training',
    mapId: 'pacific',
    briefing: [
      { speaker: 'Ridge', text: 'Welcome aboard. The catapult does the launch; you just steer.' },
      { speaker: 'Ridge', text: 'Point at each ring. Let go and she levels herself.' },
    ],
    objectives: ['Fly through 5 rings'],
    parSec: 30,
    unlockSummary: 'Afterburner, Vulcan cannon and Mission 2',
    rewardCredits: 220,
    rewardXp: 180,
    hasCarrierLaunch: true,
    weapons: [],
    enemyAirframe: 'fa18',
  },
  {
    num: 2,
    id: 'm2-afterburner-guns',
    title: 'Burner and guns',
    shortTitle: 'Burner and guns',
    kind: 'training',
    mapId: 'pacific',
    briefing: [
      { speaker: 'Ridge', text: 'Hold boost through the two gold gates.' },
      { speaker: 'Ridge', text: 'Then guns: put the yellow lead circle on each drone and fire.' },
    ],
    objectives: ['Boost through 2 gold gates', 'Shoot down 3 drones'],
    parSec: 45,
    unlockSummary: 'Hangar, Sidewinders and Mission 3',
    rewardCredits: 360,
    rewardXp: 280,
    hasCarrierLaunch: true,
    weapons: ['vulcan'],
    enemyAirframe: 'fa18',
  },
  {
    num: 3,
    id: 'm3-sidewinder-flares',
    title: 'Missiles and flares',
    shortTitle: 'Missiles and flares',
    kind: 'training',
    mapId: 'pacific',
    briefing: [
      { speaker: 'Kestrel', text: 'Keep a target in the ring until it locks, then fire a missile.' },
      { speaker: 'Ridge', text: 'After that I fire a dummy at you. Flares when it beeps.' },
    ],
    objectives: ['Lock and hit 2 training jets', 'Flare the training missile', 'Splash Ridge'],
    parSec: 35,
    unlockSummary: 'Open Sky, F/A-18, strike missiles and Mission 4',
    rewardCredits: 520,
    rewardXp: 400,
    hasCarrierLaunch: true,
    weapons: ['vulcan', 'sidewinder'],
    enemyAirframe: 'fa18',
  },
  {
    num: 4,
    id: 'm4-canyon-run',
    title: 'Canyon run',
    shortTitle: 'Canyon run',
    kind: 'sortie',
    mapId: 'canyon',
    briefing: [
      { speaker: 'Ridge', text: 'Thread the six gates down the gorge. Climb out and SAMs will see you.' },
      { speaker: 'Ridge', text: 'At the end, a strike missile on the bunker, then climb away.' },
    ],
    objectives: ['Fly the 6 canyon gates', 'Destroy the bunker', 'Climb out'],
    parSec: 70,
    unlockSummary: 'AMRAAM, Squadron 6v6, Canyon map and Su-57',
    rewardCredits: 700,
    rewardXp: 540,
    hasCarrierLaunch: false,
    weapons: ['vulcan', 'sidewinder', 'agm88'],
    enemyAirframe: 'su57',
  },
  {
    num: 5,
    id: 'm5-glacier-escort',
    title: 'Cargo escort',
    shortTitle: 'Cargo escort',
    kind: 'sortie',
    mapId: 'glacier',
    briefing: [
      { speaker: 'Cargo', text: 'Heavy and slow through the pass. Keep the fighters off us.' },
      { speaker: 'Kestrel', text: 'They come in pairs. AMRAAMs reach them early.' },
    ],
    objectives: ['Keep the cargo plane alive', 'Fight off 3 pairs of fighters'],
    parSec: 80,
    unlockSummary: 'Glacier and Storm maps, F-14 and Glacier livery',
    rewardCredits: 900,
    rewardXp: 720,
    hasCarrierLaunch: false,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'su57',
  },
  {
    num: 6,
    id: 'm6-eclipse-showdown',
    title: 'Eclipse',
    shortTitle: 'Eclipse',
    kind: 'sortie',
    mapId: 'storm',
    briefing: [
      { speaker: 'Eclipse', text: 'My wingmen first. If you live, you get me.' },
      { speaker: 'Kestrel', text: 'He breaks hard when you overshoot. Stay patient, stay behind him.' },
    ],
    objectives: ['Shoot down 2 Phantom wingmen', 'Beat Eclipse'],
    parSec: 120,
    unlockSummary: 'Nightshade X-1 and Eclipse livery',
    rewardCredits: 1100,
    rewardXp: 900,
    hasCarrierLaunch: true,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'darkstar',
  },
  {
    num: 7,
    id: 'm7-intercept',
    title: 'Intercept',
    shortTitle: 'Intercept',
    kind: 'sortie',
    mapId: 'pacific',
    briefing: [
      { speaker: 'Carrier', text: 'Bombers inbound from the north. Stop them before they reach us.' },
      { speaker: 'Kestrel', text: 'Bombers are tough but slow. Their tail gunner covers six o’clock.' },
    ],
    objectives: ['Stop 3 waves of bombers', 'Keep the carrier afloat'],
    parSec: 100,
    unlockSummary: 'Mission 8',
    rewardCredits: 1150,
    rewardXp: 940,
    hasCarrierLaunch: true,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'su57',
  },
  {
    num: 8,
    id: 'm8-radar-strike',
    title: 'Radar strike',
    shortTitle: 'Radar strike',
    kind: 'sortie',
    mapId: 'glacier',
    briefing: [
      { speaker: 'Ridge', text: 'Three radar sites watch the pass. Take them out.' },
      { speaker: 'Ridge', text: 'Stay low in the valley: above the ridges, SAMs can reach you.' },
    ],
    objectives: ['Destroy 3 radar sites', 'Stay under the SAM ceiling'],
    parSec: 60,
    unlockSummary: 'Mission 9',
    rewardCredits: 1200,
    rewardXp: 980,
    hasCarrierLaunch: false,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'su57',
  },
  {
    num: 9,
    id: 'm9-carrier-defence',
    title: 'Carrier defence',
    shortTitle: 'Carrier defence',
    kind: 'sortie',
    mapId: 'pacific',
    briefing: [
      { speaker: 'Carrier', text: 'Three waves, from more than one side. We can take a few hits, not many.' },
      { speaker: 'Kestrel', text: 'Bombers first, fighters after. I’ll take what I can.' },
    ],
    objectives: ['Beat 3 attack waves', 'Keep the carrier afloat'],
    parSec: 120,
    unlockSummary: 'Mission 10',
    rewardCredits: 1300,
    rewardXp: 1040,
    hasCarrierLaunch: true,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'su57',
  },
  {
    num: 10,
    id: 'm10-night-storm',
    title: 'Night storm',
    shortTitle: 'Night storm',
    kind: 'sortie',
    mapId: 'storm',
    night: true,
    briefing: [
      { speaker: 'Ridge', text: 'Two oil rigs fuel their fleet. Hit them tonight, in the storm.' },
      { speaker: 'Ridge', text: 'Lightning jams radar locks. Guns and Sidewinders work fine.' },
    ],
    objectives: ['Destroy 2 oil rigs', 'Clear the guard fighters'],
    parSec: 100,
    unlockSummary: 'Mission 11',
    rewardCredits: 1400,
    rewardXp: 1100,
    hasCarrierLaunch: true,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'su57',
  },
  {
    num: 11,
    id: 'm11-ace-duels',
    title: 'Ace duels',
    shortTitle: 'Ace duels',
    kind: 'sortie',
    mapId: 'glacier',
    briefing: [
      { speaker: 'Viper', text: 'Three of us. One at a time, as it should be.' },
      { speaker: 'Kestrel', text: 'Viper turns, Halo dives from above, Sable shoots from range.' },
    ],
    objectives: ['Beat Viper', 'Beat Halo', 'Beat Sable'],
    parSec: 130,
    unlockSummary: 'Mission 12',
    rewardCredits: 1500,
    rewardXp: 1200,
    hasCarrierLaunch: false,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'su57',
  },
  {
    num: 12,
    id: 'm12-stormcrow',
    title: 'Stormcrow',
    shortTitle: 'Stormcrow',
    kind: 'sortie',
    mapId: 'storm',
    briefing: [
      { speaker: 'Ridge', text: 'The Stormcrow: a flying fortress. Flak turrets, engines, then its core.' },
      { speaker: 'Eclipse', text: 'You came all this way. I will be waiting inside.' },
    ],
    objectives: ['Destroy 4 flak turrets', 'Destroy 2 engines', 'Destroy the core'],
    parSec: 150,
    unlockSummary: 'Campaign complete',
    rewardCredits: 2000,
    rewardXp: 1600,
    hasCarrierLaunch: true,
    weapons: ALL_WEAPONS,
    enemyAirframe: 'darkstar',
  },
]

export const CAMPAIGN_MISSION_COUNT = CAMPAIGN_MISSIONS.length

export function getMissionDef(num: number): CampaignMissionDef {
  return CAMPAIGN_MISSIONS.find((m) => m.num === num) ?? CAMPAIGN_MISSIONS[0]!
}

/** Step-by-step guidance for the flight-school missions (M1, M2, M3). */
export type TutorialStepId = 'rings' | 'afterburner' | 'vulcan' | 'sidewinder' | 'flares' | 'complete'

/** Stars for a cleared mission: one each for beating par, taking little damage, and shooting well. */
export interface StarResult {
  time: boolean
  damage: boolean
  accuracy: boolean
}

/** Lose no life and at most half a hull of damage for the damage star. */
export const STAR_MAX_HULL_LOST = 0.5
/** Hit with at least this share of rounds and missiles fired for the accuracy star. */
export const STAR_MIN_ACCURACY = 0.25

export function rateMission(opts: {
  parSec: number
  durationSec: number
  deaths: number
  hullLost: number
  shots: number
  hits: number
}): StarResult {
  return {
    time: opts.durationSec <= opts.parSec,
    damage: opts.deaths === 0 && opts.hullLost <= STAR_MAX_HULL_LOST,
    accuracy: opts.shots < 5 || opts.hits / opts.shots >= STAR_MIN_ACCURACY,
  }
}

export function starCount(r: StarResult): number {
  return (r.time ? 1 : 0) + (r.damage ? 1 : 0) + (r.accuracy ? 1 : 0)
}
