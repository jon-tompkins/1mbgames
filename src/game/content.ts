import { buildPath, distToPath, pointAt, samplePath, smoothPath, type Vec } from './geom'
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
    name: 'Cannon',
    blurb: 'Cheap shots along the road. Cannot see aircraft.',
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
    name: 'Gatling',
    blurb: 'Fast light rounds for swarms. Soft on aircraft and armor.',
    cost: 125,
    air: true,
    ground: true,
    airMul: 0.62,
    shotSpeed: 460,
    tiers: [
      tier({ damage: 5, rate: 5.2, range: 102, nextCost: 95 }),
      tier({ damage: 7, rate: 6.2, range: 108, nextCost: 140 }),
      tier({ damage: 9, rate: 7.4, range: 114, nextCost: null }),
    ],
  },
  mortar: {
    id: 'mortar',
    name: 'Mortar',
    blurb: 'Slow shells. Splashes a clump on the road. Misses aircraft.',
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
    name: 'Cryo',
    blurb: 'Slows a clump on the road. Little damage. Ignores aircraft.',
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
    name: 'Rifle',
    blurb: 'Long range. Punches armor and can hit aircraft.',
    cost: 200,
    air: true,
    ground: true,
    airMul: 0.78,
    shotSpeed: 920,
    tiers: [
      tier({ damage: 52, rate: 0.42, range: 220, pierce: 0.5, nextCost: 155 }),
      tier({ damage: 84, rate: 0.48, range: 245, pierce: 0.75, nextCost: 220 }),
      tier({ damage: 128, rate: 0.52, range: 270, pierce: 1, nextCost: null }),
    ],
  },
  press: {
    id: 'press',
    name: 'Supply',
    blurb: 'Pays gold on a timer. It never shoots.',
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
    name: 'Banner',
    blurb: 'Towers inside the ring hit harder and faster.',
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
  flak: {
    id: 'flak',
    name: 'Flak',
    blurb: 'Anti-air. Bursts among aircraft and ignores the road.',
    cost: 145,
    air: true,
    ground: false,
    shotSpeed: 300,
    tiers: [
      tier({ damage: 16, rate: 1.45, range: 156, splash: 40, nextCost: 110 }),
      tier({ damage: 24, rate: 1.6, range: 168, splash: 48, nextCost: 155 }),
      tier({ damage: 34, rate: 1.75, range: 180, splash: 56, nextCost: null }),
    ],
  },
  sam: {
    id: 'sam',
    name: 'Missile',
    blurb: 'Slow missiles. Only the sky.',
    cost: 185,
    air: true,
    ground: false,
    shotSpeed: 230,
    tiers: [
      tier({ damage: 42, rate: 0.5, range: 210, splash: 26, pierce: 0.25, nextCost: 140 }),
      tier({ damage: 64, rate: 0.55, range: 230, splash: 32, pierce: 0.4, nextCost: 190 }),
      tier({ damage: 90, rate: 0.62, range: 250, splash: 36, pierce: 0.55, nextCost: null }),
    ],
  },
}

export const TOWER_ORDER: TowerId[] = ['crumb', 'gatling', 'frost', 'mortar', 'flak', 'sniper', 'sam', 'press', 'banner']

export function targetClass(id: TowerId): 'ground' | 'air' | 'both' | 'camp' {
  const def = TOWERS[id]
  if (!def.air && !def.ground) return 'camp'
  if (def.air && def.ground) return 'both'
  return def.air ? 'air' : 'ground'
}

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
    name: 'Scout',
    short: 'Scout',
    rig: 'buggy',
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
    name: 'Runner',
    short: 'Runner',
    rig: 'foot',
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
    name: 'Armor',
    short: 'Armor',
    rig: 'car',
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
    name: 'Swarm',
    short: 'Swarm',
    rig: 'foot',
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
    name: 'Plane',
    short: 'Plane',
    rig: 'plane',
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
    name: 'Medic',
    short: 'Medic',
    rig: 'truck',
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
    name: 'Shield',
    short: 'Shield',
    rig: 'tank',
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
  walker: enemy({
    ...baseEnemy,
    id: 'walker',
    name: 'Walker',
    short: 'Walker',
    rig: 'walker',
    hp: 190,
    speed: 34,
    armor: 0.22,
    reward: 13,
    leak: 2,
    flying: false,
    radius: 16,
    tint: '#6b7c4a',
    accent: '#d5e0a8',
  }),
  heavy: enemy({
    ...baseEnemy,
    id: 'heavy',
    name: 'Heavy',
    short: 'Heavy',
    rig: 'mech',
    hp: 420,
    speed: 22,
    armor: 0.38,
    reward: 20,
    leak: 3,
    flying: false,
    radius: 18,
    tint: '#5c5348',
    accent: '#e7c27a',
  }),
  jet: enemy({
    ...baseEnemy,
    id: 'jet',
    name: 'Jet',
    short: 'Jet',
    rig: 'jet',
    hp: 58,
    speed: 118,
    armor: 0,
    reward: 12,
    leak: 2,
    flying: true,
    radius: 13,
    tint: '#d7dde6',
    accent: '#ff6b4a',
  }),
  bomber: enemy({
    ...baseEnemy,
    id: 'bomber',
    name: 'Bomber',
    short: 'Bomber',
    rig: 'bomber',
    hp: 210,
    speed: 40,
    armor: 0.12,
    reward: 18,
    leak: 3,
    flying: true,
    radius: 18,
    tint: '#6e5a48',
    accent: '#f2c14a',
  }),
  gyro: enemy({
    ...baseEnemy,
    id: 'gyro',
    name: 'Gyro',
    short: 'Gyro',
    rig: 'gyro',
    hp: 130,
    speed: 52,
    armor: 0,
    reward: 14,
    leak: 2,
    flying: true,
    radius: 15,
    tint: '#7f9a6a',
    accent: '#e8f0c8',
  }),
  balloon: enemy({
    ...baseEnemy,
    id: 'balloon',
    name: 'Balloon',
    short: 'Balloon',
    rig: 'balloon',
    hp: 240,
    speed: 26,
    armor: 0.08,
    reward: 16,
    leak: 2,
    flying: true,
    radius: 16,
    tint: '#e07a5a',
    accent: '#ffe0c8',
  }),
  boss1: enemy({
    ...baseEnemy,
    id: 'boss1',
    name: 'Bruiser',
    short: 'Bruiser',
    rig: 'walker',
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
    name: 'Captain',
    short: 'Captain',
    rig: 'buggy',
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
    name: 'Ironclad',
    short: 'Ironclad',
    rig: 'tank',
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
    name: 'Colonel',
    short: 'Colonel',
    rig: 'mech',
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
    name: 'General',
    short: 'General',
    rig: 'mech',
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
    name: 'Bomb',
    blurb: 'A small blast. Long cooldown.',
    cooldown: 64,
  },
  glue: {
    name: 'Glue',
    blurb: 'Drop it on the road. Slows ground units.',
    cooldown: 22,
  },
  drum: {
    name: 'Drum',
    blurb: 'Every tower fires faster for a moment.',
    cooldown: 48,
  },
}

export const DRUM_MULT = 1.3
export const DRUM_TIME = 6
export const GLUE_RADIUS = 52
export const GLUE_SLOW = 0.58
export const GLUE_DPS = 4
export const GLUE_TIME = 5
export const BOMB_RADIUS = 38
export const INTERMISSION = 16
export const SELL_RATE = 0.6

export function bombDamage(levelIndex: number): number {
  return 22 + levelIndex * 4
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
    tagline: 'A short road and one bend.',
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
      { x: 36, y: 110 },
      { x: 280, y: 110 },
      { x: 280, y: 250 },
      { x: 90, y: 250 },
      { x: 90, y: 420 },
      { x: 460, y: 420 },
      { x: 620, y: 300 },
      { x: 620, y: 160 },
      { x: 980, y: 160 },
      { x: 1120, y: 300 },
      { x: 1120, y: 500 },
      { x: 760, y: 500 },
      { x: 760, y: 620 },
      { x: 1220, y: 620 },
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
    tagline: 'A longer road, then aircraft.',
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
      w(34, g('flyer', 6, 0.65, 0.4), g('balloon', 2, 1.5, 0.4), g('scout', 8, 0.45)),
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
    tagline: 'One bridge, medics, and heavy armor.',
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
    name: 'Switchyard',
    tagline: 'Shields, and a boss that calls more units.',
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
    tagline: 'Every trick they have.',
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
  {
    id: 'kite',
    index: 5,
    name: 'Airfield',
    tagline: 'Aircraft heavy. The road still matters.',
    biome: 'meadow',
    lives: 18,
    gold: 360,
    hpScale: 1.55,
    rewardScale: 1.08,
    pre: 'pre6',
    post: 'post6',
    slotCount: 10,
    slotOffset: 80,
    points: [
      { x: 36, y: 160 },
      { x: 280, y: 160 },
      { x: 420, y: 300 },
      { x: 760, y: 300 },
      { x: 900, y: 180 },
      { x: 1100, y: 180 },
      { x: 1100, y: 460 },
      { x: 520, y: 460 },
      { x: 360, y: 560 },
      { x: 1170, y: 560 },
    ],
    waves: [
      w(26, g('scout', 6, 0.6, 0.3), g('armor', 1, 0, 0.3), g('walker', 1, 0, 0.35), g('flyer', 3, 0.7), g('gyro', 1, 0)),
      w(28, g('armor', 4, 1, 0.4), g('walker', 3, 1.05)),
      w(30, g('flyer', 6, 0.55, 0.4), g('balloon', 2, 1.4)),
      w(32, g('shield', 3, 0.95, 0.3), g('jet', 5, 0.42)),
      w(34, g('gyro', 4, 0.7, 0.3), g('swarm', 12, 0.2)),
      w(36, g('bomber', 2, 1.2, 0.4), g('armor', 4, 0.9), g('flyer', 5, 0.48)),
      w(40, g('walker', 4, 0.9, 0.3), g('jet', 4, 0.4), g('healer', 2, 1)),
      w(42, g('heavy', 2, 1.2, 0.4), g('gyro', 4, 0.6), g('shield', 3, 0.85)),
      w(48, g('balloon', 2, 1.3, 0.4), g('bomber', 2, 1.1, 0.3), g('flyer', 6, 0.42)),
      w(110, g('boss3', 1, 0, 0.5), g('jet', 4, 0.4, 0.3), g('heavy', 2, 1.1), g('gyro', 3, 0.65)),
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

function pushOffRoad(road: ReturnType<typeof buildPath>, spot: Vec, gap: number): Vec {
  let x = spot.x
  let y = spot.y
  for (let i = 0; i < 3; i++) {
    const hit = distToPath(road, { x, y })
    if (hit.d >= gap) break
    const dx = x - hit.x
    const dy = y - hit.y
    const len = Math.hypot(dx, dy) || 1
    x = hit.x + (dx / len) * gap
    y = hit.y + (dy / len) * gap
  }
  return {
    x: Math.max(80, Math.min(1200, x)),
    y: Math.max(64, Math.min(656, y)),
  }
}

/** A loop across open ground. It leaves the road start and returns at the base. */
function skyRoute(points: Vec[], index: number): ReturnType<typeof buildPath> {
  const road = buildPath(points)
  const start = points[0] ?? { x: 40, y: 120 }
  const end = points[points.length - 1] ?? { x: 1200, y: 560 }
  const rings: Vec[][] = [
    [
      { x: 180, y: 72 },
      { x: 640, y: 56 },
      { x: 1100, y: 96 },
      { x: 1200, y: 360 },
      { x: 900, y: 648 },
      { x: 420, y: 656 },
      { x: 96, y: 400 },
    ],
    [
      { x: 150, y: 640 },
      { x: 640, y: 664 },
      { x: 1140, y: 580 },
      { x: 1208, y: 300 },
      { x: 880, y: 64 },
      { x: 360, y: 72 },
      { x: 88, y: 280 },
    ],
    [
      { x: 240, y: 80 },
      { x: 760, y: 52 },
      { x: 1180, y: 220 },
      { x: 1080, y: 560 },
      { x: 480, y: 664 },
      { x: 120, y: 460 },
    ],
  ]
  const ring = (rings[index % rings.length] ?? rings[0]!).map((spot) => pushOffRoad(road, spot, 160))
  const crossing = (along: number, sign: number): Vec => {
    const p = pointAt(road, along)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    return { x: p.x + nx * sign * 80, y: p.y + ny * sign * 80 }
  }
  const sign = index % 2 === 0 ? 1 : -1
  const mid = [
    ring[0]!,
    ring[1]!,
    crossing(road.total * 0.34, sign),
    ring[2]!,
    ring[3]!,
    crossing(road.total * 0.62, -sign),
    ...ring.slice(4),
  ]
  return buildPath([start, ...mid, end])
}

export function prepareLevel(def: LevelDef): PreparedLevel {
  const path = smoothPath(def.points, 10)
  const slots = generateSlots(def, path)
  const air = smoothPath(skyRoute(def.points, def.index).pts, 14)
  const samples = samplePath(path, 12)
  const airSamples = samplePath(air, 16)
  return { ...def, path, air, airSamples, slots, samples }
}

let cache: PreparedLevel[] | null = null
let skirmishLevel: PreparedLevel | null = null

export function getLevels(): PreparedLevel[] {
  if (!cache) cache = LEVEL_DEFS.map(prepareLevel)
  return cache
}

export function useSkirmish(level: PreparedLevel) {
  skirmishLevel = level
}

export function getLevel(id: string): PreparedLevel {
  if (id === 'skirmish' && skirmishLevel) return skirmishLevel
  const level = getLevels().find((l) => l.id === id)
  if (!level) throw new Error(`Unknown hold: ${id}`)
  return level
}

export const CUTSCENES: Record<string, Cue[]> = {
  intro: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Build on open ground, off the road. Units follow the road. Stop them before the base.' }],
  pre1: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'A short road and one bend. Cover the bend.' }],
  post1: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Road clear. The next one is longer.' }],
  pre2: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Longer road. Some of them fly. Flak and missiles see the sky.' }],
  post2: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Bend held.' }],
  pre3: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'A bridge, medics in the column, and heavier armor.' }],
  post3: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Bridge held.' }],
  pre4: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Shields first. Pop the bubble, then the unit inside.' }],
  post4: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Yard clear.' }],
  pre5: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Last road. Every trick they have. Hold the line.' }],
  post5: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'The road is yours.' }],
  pre6: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Aircraft heavy. Flak on the rise. The road still matters.' }],
  post6: [{ scene: 'meadow', speaker: 'Brief', side: 'narrator', text: 'Airfield clear.' }],
}

export function waveGroups(wave: WaveDef): { kind: EnemyId; count: number }[] {
  const map = new Map<EnemyId, number>()
  for (const group of wave.groups) map.set(group.kind, (map.get(group.kind) ?? 0) + group.count)
  return [...map.entries()].map(([kind, count]) => ({ kind, count }))
}
