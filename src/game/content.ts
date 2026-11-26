import { buildPath, distToPath, pointAt, samplePath, type Vec } from './geom'
import type {
  AbilityId,
  Cue,
  EnemyDef,
  EnemyId,
  LevelDef,
  PreparedLevel,
  Tier,
  TowerDef,
  TowerId,
  WaveDef,
  WaveGroup,
} from './types'

function tier(p: Partial<Tier> & Pick<Tier, 'damage' | 'rate' | 'range' | 'nextCost'>): Tier {
  return {
    splash: 0,
    slow: 0,
    slowDur: 0,
    pierce: 0,
    gold: 0,
    goldEvery: 5,
    buffDmg: 0,
    buffRate: 0,
    buffRange: 0,
    ...p,
  }
}

export const TOWERS: Record<TowerId, TowerDef> = {
  crumb: {
    id: 'crumb',
    name: 'Crumb Cannon',
    blurb: 'A trusty lobber for the road. Cheap and sturdy. It cannot see cats in the sky.',
    cost: 70,
    air: false,
    ground: true,
    shotSpeed: 340,
    tiers: [
      tier({ damage: 16, rate: 1.0, range: 112, nextCost: 55 }),
      tier({ damage: 26, rate: 1.15, range: 122, nextCost: 90 }),
      tier({ damage: 40, rate: 1.28, range: 132, nextCost: null }),
    ],
  },
  gatling: {
    id: 'gatling',
    name: 'Whiskergun',
    blurb: 'A rude amount of small shots. Swarms hate it. So does the sky.',
    cost: 125,
    air: true,
    ground: true,
    shotSpeed: 460,
    tiers: [
      tier({ damage: 5, rate: 5.2, range: 102, nextCost: 95 }),
      tier({ damage: 7, rate: 6.2, range: 108, nextCost: 140 }),
      tier({ damage: 9, rate: 7.4, range: 114, nextCost: null }),
    ],
  },
  mortar: {
    id: 'mortar',
    name: 'Cheddar Mortar',
    blurb: 'Lobs a wheel of trouble. Splashes packs on the road. Cannot see sky-cats.',
    cost: 165,
    air: false,
    ground: true,
    shotSpeed: 210,
    tiers: [
      tier({ damage: 28, rate: 0.48, range: 148, splash: 52, nextCost: 125 }),
      tier({ damage: 44, rate: 0.52, range: 158, splash: 60, nextCost: 180 }),
      tier({ damage: 68, rate: 0.58, range: 168, splash: 68, nextCost: null }),
    ],
  },
  frost: {
    id: 'frost',
    name: 'Mint Chiller',
    blurb: 'Peppermint cold. Slows a whole clump on the road. Sky-cats fly over it.',
    cost: 115,
    air: false,
    ground: true,
    shotSpeed: 300,
    tiers: [
      tier({ damage: 4, rate: 1.05, range: 112, splash: 40, slow: 0.62, slowDur: 1.8, nextCost: 85 }),
      tier({ damage: 6, rate: 1.15, range: 122, splash: 46, slow: 0.5, slowDur: 2.2, nextCost: 125 }),
      tier({ damage: 9, rate: 1.25, range: 132, splash: 52, slow: 0.4, slowDur: 2.6, nextCost: null }),
    ],
  },
  sniper: {
    id: 'sniper',
    name: 'Longtail Rifle',
    blurb: 'One loud crumb, a very long way off. Punches armor and plucks sky-cats.',
    cost: 200,
    air: true,
    ground: true,
    shotSpeed: 0,
    tiers: [
      tier({ damage: 52, rate: 0.42, range: 220, pierce: 0.5, nextCost: 155 }),
      tier({ damage: 84, rate: 0.48, range: 245, pierce: 0.75, nextCost: 220 }),
      tier({ damage: 128, rate: 0.52, range: 270, pierce: 1, nextCost: null }),
    ],
  },
  press: {
    id: 'press',
    name: 'Cheese Press',
    blurb: 'Squeezes crumbs out of a wheel on a timer. It never shoots. It just pays.',
    cost: 120,
    air: false,
    ground: false,
    shotSpeed: 0,
    tiers: [
      tier({ damage: 0, rate: 0, range: 0, gold: 8, goldEvery: 6, nextCost: 90 }),
      tier({ damage: 0, rate: 0, range: 0, gold: 12, goldEvery: 5.5, nextCost: 130 }),
      tier({ damage: 0, rate: 0, range: 0, gold: 18, goldEvery: 5, nextCost: null }),
    ],
  },
  banner: {
    id: 'banner',
    name: "Nib's Banner",
    blurb: 'A rallying scrap of cloth. Towers inside the ring hit harder and faster.',
    cost: 140,
    air: false,
    ground: false,
    shotSpeed: 0,
    tiers: [
      tier({ damage: 0, rate: 0, range: 115, buffDmg: 0.18, buffRate: 0, buffRange: 0, nextCost: 110 }),
      tier({ damage: 0, rate: 0, range: 130, buffDmg: 0.28, buffRate: 0.1, buffRange: 0, nextCost: 160 }),
      tier({ damage: 0, rate: 0, range: 145, buffDmg: 0.4, buffRate: 0.16, buffRange: 0.08, nextCost: null }),
    ],
  },
}

export const TOWER_ORDER: TowerId[] = ['crumb', 'gatling', 'mortar', 'frost', 'sniper', 'press', 'banner']

function enemy(p: EnemyDef): EnemyDef {
  return p
}

const baseEnemy = {
  shield: 0,
  heal: 0,
  healEvery: 1.4,
  healRadius: 74,
  slowResist: 0,
  boss: false,
  enrageAt: 0,
  enrageSpeed: 1,
  hasteEvery: 0,
  hasteAmt: 1,
  hasteDur: 0,
  hasteRadius: 0,
  summonEvery: 0,
  summonKind: null as EnemyId | null,
  summonCount: 0,
  shieldRegen: 0,
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  scout: enemy({
    ...baseEnemy,
    id: 'scout',
    name: 'Kitten Scout',
    short: 'Scout',
    hp: 64,
    speed: 56,
    armor: 0,
    reward: 6,
    leak: 1,
    flying: false,
    radius: 14,
    tint: '#f0923a',
    accent: '#ffe0b8',
  }),
  runner: enemy({
    ...baseEnemy,
    id: 'runner',
    name: 'Alley Runner',
    short: 'Runner',
    hp: 42,
    speed: 92,
    armor: 0,
    reward: 7,
    leak: 1,
    flying: false,
    radius: 13,
    tint: '#f2c14a',
    accent: '#fff1c2',
  }),
  armor: enemy({
    ...baseEnemy,
    id: 'armor',
    name: 'Iron Tom',
    short: 'Iron',
    hp: 260,
    speed: 32,
    armor: 0.55,
    reward: 14,
    leak: 2,
    flying: false,
    radius: 16,
    tint: '#7f8c99',
    accent: '#d5dde6',
  }),
  swarm: enemy({
    ...baseEnemy,
    id: 'swarm',
    name: 'Pouncelet',
    short: 'Swarm',
    hp: 20,
    speed: 76,
    armor: 0,
    reward: 3,
    leak: 1,
    flying: false,
    radius: 10,
    tint: '#ff8d7a',
    accent: '#ffe4dc',
  }),
  flyer: enemy({
    ...baseEnemy,
    id: 'flyer',
    name: 'Sky Moggie',
    short: 'Sky',
    hp: 74,
    speed: 64,
    armor: 0,
    reward: 11,
    leak: 2,
    flying: true,
    radius: 14,
    tint: '#b48adf',
    accent: '#f1e2ff',
  }),
  healer: enemy({
    ...baseEnemy,
    id: 'healer',
    name: 'Field Nurse',
    short: 'Nurse',
    hp: 110,
    speed: 38,
    armor: 0,
    reward: 15,
    leak: 2,
    flying: false,
    radius: 14,
    heal: 12,
    healEvery: 1.35,
    healRadius: 76,
    tint: '#f4f1ea',
    accent: '#7dcea0',
  }),
  shield: enemy({
    ...baseEnemy,
    id: 'shield',
    name: 'Buckler Cat',
    short: 'Buckler',
    hp: 140,
    speed: 36,
    armor: 0.15,
    reward: 14,
    leak: 2,
    flying: false,
    radius: 15,
    shield: 120,
    tint: '#8d6b4a',
    accent: '#9ad7ff',
  }),
  boss1: enemy({
    ...baseEnemy,
    id: 'boss1',
    name: 'Bruiser Brutus',
    short: 'Brutus',
    hp: 1500,
    speed: 30,
    armor: 0.12,
    reward: 80,
    leak: 7,
    flying: false,
    radius: 22,
    boss: true,
    enrageAt: 0.5,
    enrageSpeed: 1.38,
    tint: '#e36a2f',
    accent: '#ffd0b0',
  }),
  boss2: enemy({
    ...baseEnemy,
    id: 'boss2',
    name: 'Captain Zoom',
    short: 'Zoom',
    hp: 1700,
    speed: 40,
    armor: 0.06,
    reward: 90,
    leak: 7,
    flying: false,
    radius: 20,
    boss: true,
    hasteEvery: 6.5,
    hasteAmt: 1.32,
    hasteDur: 2.4,
    hasteRadius: 90,
    tint: '#f0b429',
    accent: '#fff3c4',
  }),
  boss3: enemy({
    ...baseEnemy,
    id: 'boss3',
    name: 'Dame Ironwhisker',
    short: 'Ironwhisker',
    hp: 2600,
    speed: 27,
    armor: 0.58,
    reward: 110,
    leak: 8,
    flying: false,
    radius: 22,
    boss: true,
    slowResist: 0.65,
    tint: '#5d6b78',
    accent: '#c5d0da',
  }),
  boss4: enemy({
    ...baseEnemy,
    id: 'boss4',
    name: 'Colonel Mittens',
    short: 'Mittens',
    hp: 3000,
    speed: 29,
    armor: 0.22,
    reward: 130,
    leak: 8,
    flying: false,
    radius: 22,
    boss: true,
    summonEvery: 7.5,
    summonKind: 'swarm',
    summonCount: 3,
    tint: '#c46b3a',
    accent: '#f6c9a8',
  }),
  boss5: enemy({
    ...baseEnemy,
    id: 'boss5',
    name: 'General Purrcival',
    short: 'Purrcival',
    hp: 4800,
    speed: 25,
    armor: 0.34,
    reward: 200,
    leak: 10,
    flying: false,
    radius: 24,
    boss: true,
    shield: 520,
    shieldRegen: 18,
    slowResist: 0.4,
    enrageAt: 0.3,
    enrageSpeed: 1.28,
    summonEvery: 9,
    summonKind: 'scout',
    summonCount: 2,
    tint: '#e07a28',
    accent: '#ffd9a8',
  }),
}

export const ABILITIES: Record<
  AbilityId,
  { name: string; blurb: string; cooldown: number }
> = {
  bomb: {
    name: 'Cheese Bomb',
    blurb: 'Drop a ripe one. Hurts every cat in the splash, sky included.',
    cooldown: 36,
  },
  glue: {
    name: 'Glue Pot',
    blurb: 'A pot on the road. Ground cats stick, slow down, and stew a little.',
    cooldown: 22,
  },
  drum: {
    name: 'War Drum',
    blurb: 'Every tower fires faster for a short, noisy while.',
    cooldown: 48,
  },
}

export const DRUM_MULT = 1.3
export const DRUM_TIME = 6
export const GLUE_RADIUS = 52
export const GLUE_SLOW = 0.58
export const GLUE_DPS = 4
export const GLUE_TIME = 5
export const BOMB_RADIUS = 64
export const INTERMISSION = 16
export const SELL_RATE = 0.6

export function bombDamage(levelIndex: number): number {
  return 64 + levelIndex * 16
}

const g = (kind: EnemyId, count: number, every: number, gapAfter = 0.7): WaveGroup => ({
  kind,
  count,
  every,
  gapAfter,
})

const w = (clear: number, ...groups: WaveGroup[]): WaveDef => ({ clear, groups })

export const LEVEL_DEFS: LevelDef[] = [
  {
    id: 'meadow',
    index: 0,
    name: 'Meadow Gate',
    tagline: 'The east road, the first banners, and a bruiser with opinions.',
    biome: 'meadow',
    lives: 20,
    gold: 240,
    hpScale: 1,
    rewardScale: 1,
    pre: 'pre1',
    post: 'post1',
    slotCount: 8,
    slotOffset: 84,
    points: [
      { x: 28, y: 200 },
      { x: 340, y: 200 },
      { x: 500, y: 250 },
      { x: 590, y: 400 },
      { x: 590, y: 510 },
      { x: 940, y: 510 },
      { x: 1080, y: 390 },
      { x: 1080, y: 200 },
      { x: 1172, y: 200 },
    ],
    waves: [
      w(22, g('scout', 8, 0.8)),
      w(24, g('scout', 6, 0.65, 0.5), g('runner', 5, 0.48)),
      w(26, g('runner', 12, 0.42)),
      w(30, g('scout', 8, 0.55, 0.6), g('armor', 4, 1.25)),
      w(28, g('swarm', 16, 0.24, 0.5), g('scout', 6, 0.5)),
      w(34, g('armor', 5, 1.15, 0.5), g('runner', 8, 0.4)),
      w(36, g('swarm', 12, 0.22, 0.4), g('armor', 4, 1.05, 0.4), g('runner', 6, 0.38)),
      w(70, g('scout', 8, 0.45, 0.8), g('boss1', 1, 0, 0.6), g('runner', 6, 0.42)),
    ],
  },
  {
    id: 'barley',
    index: 1,
    name: 'Barley Bend',
    tagline: 'Granny’s grain, a longer march, and cats who discovered altitude.',
    biome: 'barley',
    lives: 18,
    gold: 280,
    hpScale: 1.42,
    rewardScale: 1.05,
    pre: 'pre2',
    post: 'post2',
    slotCount: 9,
    slotOffset: 82,
    points: [
      { x: 36, y: 128 },
      { x: 330, y: 128 },
      { x: 330, y: 290 },
      { x: 740, y: 290 },
      { x: 740, y: 132 },
      { x: 1040, y: 132 },
      { x: 1040, y: 400 },
      { x: 380, y: 400 },
      { x: 380, y: 548 },
      { x: 1170, y: 548 },
    ],
    waves: [
      w(24, g('scout', 10, 0.62)),
      w(26, g('runner', 8, 0.4, 0.4), g('scout', 8, 0.5)),
      w(26, g('swarm', 18, 0.2)),
      w(32, g('armor', 5, 1.05, 0.4), g('runner', 8, 0.38)),
      w(30, g('swarm', 14, 0.2, 0.4), g('scout', 8, 0.45, 0.3), g('armor', 3, 1.1)),
      w(34, g('flyer', 6, 0.65, 0.4), g('scout', 8, 0.45)),
      w(36, g('flyer', 8, 0.5, 0.4), g('runner', 8, 0.36)),
      w(40, g('armor', 5, 1, 0.4), g('flyer', 6, 0.5, 0.3), g('swarm', 12, 0.2)),
      w(44, g('armor', 7, 0.95, 0.4), g('runner', 8, 0.34, 0.3), g('flyer', 5, 0.5)),
      w(90, g('flyer', 6, 0.48, 0.5), g('boss2', 1, 0, 0.5), g('runner', 8, 0.36, 0.3), g('swarm', 10, 0.2)),
    ],
  },
  {
    id: 'creek',
    index: 2,
    name: 'Cinder Creek',
    tagline: 'One bridge, wet feet, nurses in the column, and a dame in plate.',
    biome: 'creek',
    lives: 16,
    gold: 310,
    hpScale: 1.72,
    rewardScale: 1.08,
    pre: 'pre3',
    post: 'post3',
    slotCount: 9,
    slotOffset: 80,
    points: [
      { x: 28, y: 128 },
      { x: 1080, y: 128 },
      { x: 1080, y: 248 },
      { x: 170, y: 248 },
      { x: 170, y: 530 },
      { x: 1172, y: 548 },
    ],
    waves: [
      w(26, g('scout', 8, 0.55, 0.3), g('runner', 6, 0.4)),
      w(28, g('flyer', 8, 0.5)),
      w(28, g('swarm', 16, 0.18, 0.4), g('flyer', 6, 0.48)),
      w(34, g('healer', 3, 1.1, 0.4), g('scout', 8, 0.45, 0.3), g('armor', 4, 1.05)),
      w(36, g('flyer', 7, 0.46, 0.3), g('healer', 3, 1, 0.3), g('swarm', 12, 0.18)),
      w(38, g('armor', 6, 0.95, 0.4), g('runner', 8, 0.34)),
      w(42, g('healer', 4, 0.9, 0.3), g('flyer', 8, 0.42, 0.3), g('scout', 8, 0.4)),
      w(40, g('swarm', 18, 0.16, 0.3), g('armor', 5, 0.9, 0.3), g('flyer', 5, 0.45)),
      w(46, g('armor', 6, 0.85, 0.3), g('healer', 3, 0.9, 0.3), g('flyer', 6, 0.42)),
      w(48, g('flyer', 8, 0.4, 0.3), g('runner', 10, 0.32, 0.3), g('healer', 3, 0.85)),
      w(52, g('armor', 6, 0.8, 0.3), g('flyer', 6, 0.4, 0.3), g('swarm', 14, 0.16)),
      w(110, g('healer', 3, 0.8, 0.4), g('boss3', 1, 0, 0.5), g('flyer', 6, 0.42, 0.3), g('armor', 4, 0.9)),
    ],
  },
  {
    id: 'yarn',
    index: 3,
    name: 'Yarnworks Yard',
    tagline: 'Shields, spools, and a colonel who keeps making more cats.',
    biome: 'yarn',
    lives: 15,
    gold: 340,
    hpScale: 1.78,
    rewardScale: 1.1,
    pre: 'pre4',
    post: 'post4',
    slotCount: 10,
    slotOffset: 78,
    points: [
      { x: 24, y: 118 },
      { x: 1100, y: 118 },
      { x: 1100, y: 330 },
      { x: 150, y: 330 },
      { x: 150, y: 548 },
      { x: 1170, y: 548 },
    ],
    waves: [
      w(28, g('scout', 10, 0.5, 0.3), g('runner', 8, 0.36)),
      w(28, g('swarm', 18, 0.16, 0.3), g('flyer', 6, 0.45)),
      w(34, g('shield', 5, 1, 0.4), g('scout', 8, 0.42)),
      w(38, g('flyer', 7, 0.42, 0.3), g('healer', 3, 0.95, 0.3), g('runner', 8, 0.32)),
      w(40, g('shield', 6, 0.9, 0.3), g('swarm', 14, 0.16, 0.3), g('armor', 4, 0.95)),
      w(44, g('healer', 4, 0.85, 0.3), g('shield', 5, 0.85, 0.3), g('flyer', 6, 0.4)),
      w(42, g('armor', 7, 0.85, 0.3), g('swarm', 16, 0.15)),
      w(48, g('flyer', 8, 0.38, 0.3), g('shield', 5, 0.8, 0.3), g('healer', 3, 0.8)),
      w(50, g('swarm', 16, 0.14, 0.3), g('armor', 6, 0.8, 0.3), g('flyer', 6, 0.38)),
      w(52, g('shield', 6, 0.75, 0.3), g('healer', 4, 0.75, 0.3), g('runner', 8, 0.3)),
      w(56, g('flyer', 8, 0.36, 0.3), g('armor', 6, 0.75, 0.3), g('shield', 5, 0.75)),
      w(54, g('swarm', 18, 0.14, 0.3), g('healer', 4, 0.7, 0.3), g('shield', 5, 0.7)),
      w(130, g('shield', 5, 0.7, 0.4), g('boss4', 1, 0, 0.45), g('healer', 3, 0.7, 0.3), g('flyer', 6, 0.36), g('swarm', 10, 0.16)),
    ],
  },
  {
    id: 'siege',
    index: 4,
    name: 'Moonlit Siege',
    tagline: 'Every trick they have, and the general who thought of them.',
    biome: 'night',
    lives: 16,
    gold: 380,
    hpScale: 2.55,
    rewardScale: 1.12,
    pre: 'pre5',
    post: 'post5',
    slotCount: 11,
    slotOffset: 74,
    points: [
      { x: 30, y: 128 },
      { x: 1040, y: 128 },
      { x: 1040, y: 270 },
      { x: 180, y: 270 },
      { x: 180, y: 412 },
      { x: 1100, y: 412 },
      { x: 1100, y: 552 },
      { x: 1172, y: 552 },
    ],
    waves: [
      w(30, g('scout', 10, 0.48, 0.3), g('runner', 8, 0.34)),
      w(32, g('flyer', 8, 0.42, 0.3), g('swarm', 16, 0.15)),
      w(36, g('armor', 6, 0.9, 0.3), g('shield', 5, 0.85)),
      w(40, g('healer', 4, 0.8, 0.3), g('flyer', 8, 0.38, 0.3), g('runner', 8, 0.3)),
      w(38, g('swarm', 22, 0.13, 0.3), g('armor', 5, 0.85)),
      w(44, g('shield', 6, 0.75, 0.3), g('flyer', 7, 0.36, 0.3), g('healer', 3, 0.75)),
      w(46, g('armor', 7, 0.75, 0.3), g('flyer', 8, 0.34)),
      w(48, g('healer', 4, 0.7, 0.3), g('swarm', 16, 0.13, 0.3), g('shield', 5, 0.7)),
      w(52, g('shield', 6, 0.68, 0.3), g('armor', 6, 0.72, 0.3), g('flyer', 7, 0.34)),
      w(50, g('swarm', 18, 0.12, 0.3), g('flyer', 8, 0.32, 0.3), g('healer', 3, 0.7)),
      w(56, g('armor', 6, 0.7, 0.3), g('shield', 6, 0.65, 0.3), g('healer', 4, 0.65)),
      w(58, g('flyer', 10, 0.3, 0.3), g('armor', 6, 0.68, 0.3), g('swarm', 14, 0.12)),
      w(60, g('healer', 4, 0.62, 0.3), g('shield', 6, 0.62, 0.3), g('flyer', 7, 0.32)),
      w(64, g('armor', 7, 0.62, 0.25), g('shield', 6, 0.6, 0.25), g('flyer', 8, 0.3, 0.25), g('healer', 3, 0.6)),
      w(
        180,
        g('shield', 4, 0.6, 0.35),
        g('healer', 3, 0.55, 0.35),
        g('boss5', 1, 0, 0.4),
        g('flyer', 8, 0.32, 0.3),
        g('armor', 5, 0.65, 0.25),
        g('swarm', 12, 0.14),
      ),
    ],
  },
]

const BOUNDS = { x0: 70, y0: 100, x1: 1140, y1: 582 }

function generateSlots(def: LevelDef, path: ReturnType<typeof buildPath>): Vec[] {
  const slots: Vec[] = []
  const step = 150
  const offset = def.slotOffset
  for (let d = 90; d < path.total - 70; d += step) {
    const p = pointAt(path, d)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    for (const sign of [1, -1]) {
      const x = Math.round(p.x + nx * sign * offset)
      const y = Math.round(p.y + ny * sign * offset)
      if (x < BOUNDS.x0 || x > BOUNDS.x1 || y < BOUNDS.y0 || y > BOUNDS.y1) continue
      const near = distToPath(path, { x, y })
      if (near.d < 58 || near.d > offset + 26) continue
      if (slots.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 < 76 ** 2)) continue
      slots.push({ x, y })
    }
  }
  if (slots.length <= def.slotCount) return slots
  const out: Vec[] = []
  const stride = slots.length / def.slotCount
  for (let i = 0; i < def.slotCount; i++) {
    const s = slots[Math.min(slots.length - 1, Math.floor(i * stride + stride * 0.35))]
    if (s && !out.some((o) => o.x === s.x && o.y === s.y)) out.push(s)
  }
  return out
}

export function prepareLevel(def: LevelDef): PreparedLevel {
  const path = buildPath(def.points)
  const slots = generateSlots(def, path)
  const samples = samplePath(path, 12)
  return { ...def, path, slots, samples }
}

let cache: PreparedLevel[] | null = null

export function getLevels(): PreparedLevel[] {
  if (!cache) cache = LEVEL_DEFS.map(prepareLevel)
  return cache
}

export function getLevel(id: string): PreparedLevel {
  const level = getLevels().find((l) => l.id === id)
  if (!level) throw new Error(`Unknown hold: ${id}`)
  return level
}

export const CUTSCENES: Record<string, Cue[]> = {
  intro: [
    {
      scene: 'village',
      speaker: 'Whiskerhold',
      side: 'narrator',
      text: 'The burrow had one great treasure, and it was not gold. It was the cheese. And the couches. And not being chased before breakfast.',
    },
    {
      scene: 'village',
      left: { id: 'pip', emote: 'worry' },
      speaker: 'Pip',
      side: 'left',
      text: 'Captain Brie! Dust on the east road. The expensive kind of dust, with banners in it.',
    },
    {
      scene: 'village',
      left: { id: 'brie', emote: 'neutral' },
      right: { id: 'pip', emote: 'worry' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'Count the banners, Pip.',
    },
    {
      scene: 'village',
      left: { id: 'brie', emote: 'neutral' },
      right: { id: 'pip', emote: 'worry' },
      speaker: 'Pip',
      side: 'right',
      text: 'I stopped counting at “oh no.”',
    },
    {
      scene: 'throne',
      right: { id: 'purr', emote: 'smug' },
      speaker: 'General Purrcival',
      side: 'right',
      text: 'Little rats. Your cheese, your burrows, your tiny hats. The Cat Legion will be taking them before breakfast.',
    },
    {
      scene: 'meadow',
      left: { id: 'brie', emote: 'shout' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'Then breakfast is cancelled. To the pads! Build towers, hold the road, and nobody touches the cheddar.',
    },
    {
      scene: 'meadow',
      left: { id: 'brie', emote: 'happy' },
      right: { id: 'pip', emote: 'happy' },
      speaker: 'Whiskerhold',
      side: 'narrator',
      text: 'Place towers on the stone pads. Spend crumbs wisely. Call the next wave early if you want a little extra. The cats are coming.',
    },
  ],
  pre1: [
    {
      scene: 'meadow',
      left: { id: 'brie', emote: 'neutral' },
      right: { id: 'pip', emote: 'happy' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'They’ll take the meadow gate. One bend, then a straight march on our cheese door. Cover the bend.',
    },
    {
      scene: 'meadow',
      left: { id: 'brie', emote: 'happy' },
      right: { id: 'pip', emote: 'smug' },
      speaker: 'Pip',
      side: 'right',
      text: 'I brought a slingshot and several ideas. Some of them are even good.',
    },
  ],
  post1: [
    {
      scene: 'meadow',
      left: { id: 'pip', emote: 'happy' },
      right: { id: 'brie', emote: 'happy' },
      speaker: 'Pip',
      side: 'left',
      text: 'They’re running! I think that big one tripped on his own whiskers.',
    },
    {
      scene: 'meadow',
      left: { id: 'pip', emote: 'happy' },
      right: { id: 'brie', emote: 'neutral' },
      speaker: 'Captain Brie',
      side: 'right',
      text: 'Don’t put the kettle on yet. That was only the scout column.',
    },
  ],
  pre2: [
    {
      scene: 'barley',
      left: { id: 'granny', emote: 'mad' },
      right: { id: 'brie', emote: 'neutral' },
      speaker: 'Granny Cheddar',
      side: 'left',
      text: 'My grain. My grain. If they trample the barley I will charge them extra, and I will mean it.',
    },
    {
      scene: 'barley',
      left: { id: 'granny', emote: 'worry' },
      right: { id: 'brie', emote: 'shout' },
      speaker: 'Captain Brie',
      side: 'right',
      text: 'We’ll hold the bends, Granny. Watch the sky this time. Some of them have taken up flying, which is rude.',
    },
  ],
  post2: [
    {
      scene: 'barley',
      left: { id: 'granny', emote: 'happy' },
      right: { id: 'pip', emote: 'happy' },
      speaker: 'Granny Cheddar',
      side: 'left',
      text: 'The barley still stands. Mostly. I found one cat hair in it and I am sending a strongly worded crumb.',
    },
  ],
  pre3: [
    {
      scene: 'creek',
      left: { id: 'pip', emote: 'worry' },
      right: { id: 'brie', emote: 'neutral' },
      speaker: 'Pip',
      side: 'left',
      text: 'Wings again, and now little coats with green crosses. Cats with a medical plan. I hate a medical plan.',
    },
    {
      scene: 'creek',
      left: { id: 'pip', emote: 'worry' },
      right: { id: 'brie', emote: 'shout' },
      speaker: 'Captain Brie',
      side: 'right',
      text: 'Cannons, mortars, and mint can’t see a sky-cat. Whiskerguns and rifles can. Splash the nurses hiding in the pack.',
    },
  ],
  post3: [
    {
      scene: 'creek',
      left: { id: 'brie', emote: 'happy' },
      right: { id: 'pip', emote: 'worry' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'Creek’s clear. The fish are relieved. I am relieved. Pip is damp.',
    },
    {
      scene: 'creek',
      left: { id: 'brie', emote: 'happy' },
      right: { id: 'pip', emote: 'mad' },
      speaker: 'Pip',
      side: 'right',
      text: 'The bridge was slippery and I have notes.',
    },
  ],
  pre4: [
    {
      scene: 'yarn',
      left: { id: 'brie', emote: 'mad' },
      right: { id: 'purr', emote: 'smug' },
      speaker: 'General Purrcival',
      side: 'right',
      text: 'You delayed my nap. I dislike delays. The armored division will roll down your little yarn road.',
    },
    {
      scene: 'yarn',
      left: { id: 'brie', emote: 'shout' },
      right: { id: 'mew', emote: 'neutral' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'Bubbles first, then the cat inside. Don’t waste a rifle shot on a shield that’s still shining.',
    },
    {
      scene: 'yarn',
      left: { id: 'pip', emote: 'worry' },
      speaker: 'Pip',
      side: 'left',
      text: 'And if more cats appear out of nowhere, that is not a magic trick we should clap for.',
    },
  ],
  post4: [
    {
      scene: 'yarn',
      left: { id: 'pip', emote: 'happy' },
      right: { id: 'brie', emote: 'neutral' },
      speaker: 'Pip',
      side: 'left',
      text: 'Their shields make excellent sleds on the way out. I am not returning them.',
    },
    {
      scene: 'yarn',
      left: { id: 'pip', emote: 'happy' },
      right: { id: 'brie', emote: 'mad' },
      speaker: 'Captain Brie',
      side: 'right',
      text: 'The road to their camp is open. One last march. Get the little ones downstairs.',
    },
  ],
  pre5: [
    {
      scene: 'night',
      left: { id: 'nib', emote: 'worry' },
      right: { id: 'brie', emote: 'mad' },
      speaker: 'Mayor Nib',
      side: 'left',
      text: 'The moon is up, the kettles are down, and I have hidden the good blankets. Tell me that is enough.',
    },
    {
      scene: 'throne',
      right: { id: 'purr', emote: 'shout' },
      speaker: 'General Purrcival',
      side: 'right',
      text: 'I am General Purrcival of the Ninth Nap, and this burrow is my new sunbeam. Kindly move.',
    },
    {
      scene: 'night',
      left: { id: 'brie', emote: 'shout' },
      right: { id: 'pip', emote: 'shout' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'For the cheese. For the couches. For the extremely unreasonable idea that this is our home. Hold the line.',
    },
  ],
  post5: [
    {
      scene: 'dawn',
      right: { id: 'purr', emote: 'worry' },
      speaker: 'General Purrcival',
      side: 'right',
      text: 'Retreat! I mean a tactical nap. A long one. Somewhere without glue.',
    },
    {
      scene: 'dawn',
      left: { id: 'brie', emote: 'happy' },
      right: { id: 'pip', emote: 'happy' },
      speaker: 'Captain Brie',
      side: 'left',
      text: 'They’re leaving. Ears down, tails low, banners dragging. Look at them go.',
    },
    {
      scene: 'dawn',
      left: { id: 'nib', emote: 'happy' },
      right: { id: 'granny', emote: 'happy' },
      speaker: 'Mayor Nib',
      side: 'left',
      text: 'The burrow stands. Put the kettles on. Cut the cheddar. Nobody lick the road, it still has glue on it.',
    },
    {
      scene: 'dawn',
      left: { id: 'pip', emote: 'smug' },
      right: { id: 'brie', emote: 'happy' },
      speaker: 'Pip',
      side: 'left',
      text: 'And maybe a tiny statue of us. Nothing gaudy. Just enormous.',
    },
    {
      scene: 'village',
      left: { id: 'brie', emote: 'happy' },
      right: { id: 'pip', emote: 'happy' },
      speaker: 'Whiskerhold',
      side: 'narrator',
      text: 'Whiskerhold held. The cats would tell a different story later, with more glory and fewer glue pots. The rats did not mind. They had the cheese, and they had home.',
    },
  ],
}

export function waveGroups(wave: WaveDef): { kind: EnemyId; count: number }[] {
  const map = new Map<EnemyId, number>()
  for (const group of wave.groups) map.set(group.kind, (map.get(group.kind) ?? 0) + group.count)
  return [...map.entries()].map(([kind, count]) => ({ kind, count }))
}
