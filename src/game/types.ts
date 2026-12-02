import type { Path, PathPoint, Vec } from './geom'

export type TowerId = 'crumb' | 'gatling' | 'mortar' | 'frost' | 'sniper' | 'press' | 'banner' | 'flak' | 'sam'

export type EnemyId =
  | 'scout'
  | 'runner'
  | 'armor'
  | 'swarm'
  | 'flyer'
  | 'healer'
  | 'shield'
  | 'walker'
  | 'heavy'
  | 'jet'
  | 'bomber'
  | 'gyro'
  | 'balloon'
  | 'boss1'
  | 'boss2'
  | 'boss3'
  | 'boss4'
  | 'boss5'

export type Biome = 'meadow' | 'barley' | 'creek' | 'yarn' | 'night'

export type AbilityId = 'bomb' | 'glue' | 'drum'

export type Phase = 'prep' | 'wave' | 'intermission' | 'won' | 'lost'

export type SceneId = 'village' | 'meadow' | 'barley' | 'creek' | 'yarn' | 'night' | 'throne' | 'dawn'

export type ActorId = 'brie' | 'pip' | 'nib' | 'granny' | 'purr' | 'mew'

export type Emote = 'neutral' | 'happy' | 'worry' | 'mad' | 'smug' | 'shout'

export interface Tier {
  damage: number
  rate: number
  range: number
  splash: number
  slow: number
  slowDur: number
  pierce: number
  gold: number
  goldEvery: number
  buffDmg: number
  buffRate: number
  buffRange: number
  nextCost: number | null
}

export interface TowerDef {
  id: TowerId
  name: string
  blurb: string
  cost: number
  air: boolean
  ground: boolean
  shotSpeed: number
  /** Damage multiplier against aircraft. Omitted means full damage. */
  airMul?: number
  tiers: [Tier, Tier, Tier]
}

export interface EnemyDef {
  id: EnemyId
  name: string
  short: string
  hp: number
  speed: number
  armor: number
  reward: number
  leak: number
  flying: boolean
  radius: number
  shield: number
  heal: number
  healEvery: number
  healRadius: number
  slowResist: number
  boss: boolean
  enrageAt: number
  enrageSpeed: number
  hasteEvery: number
  hasteAmt: number
  hasteDur: number
  hasteRadius: number
  summonEvery: number
  summonKind: EnemyId | null
  summonCount: number
  shieldRegen: number
  tint: string
  accent: string
  rig: Rig
}

export type Rig =
  | 'foot'
  | 'buggy'
  | 'car'
  | 'tank'
  | 'truck'
  | 'walker'
  | 'mech'
  | 'plane'
  | 'jet'
  | 'bomber'
  | 'gyro'
  | 'balloon'

export interface WaveGroup {
  kind: EnemyId
  count: number
  every: number
  gapAfter: number
}

export interface WaveDef {
  clear: number
  groups: WaveGroup[]
}

export interface LevelDef {
  id: string
  index: number
  name: string
  tagline: string
  biome: Biome
  lives: number
  gold: number
  hpScale: number
  rewardScale: number
  waves: WaveDef[]
  points: Vec[]
  slotCount: number
  slotOffset: number
  pre: string
  post: string
}

export interface PreparedLevel extends LevelDef {
  path: Path
  /** Corridor beside the road. Ground units stay on path. */
  air: Path
  airSamples: PathPoint[]
  airSide: number
  slots: Vec[]
  samples: PathPoint[]
}

export interface Cue {
  scene: SceneId
  left?: { id: ActorId; emote: Emote }
  right?: { id: ActorId; emote: Emote }
  speaker: string
  side: 'left' | 'right' | 'narrator'
  text: string
}

export interface Tower {
  id: number
  kind: TowerId
  slot: number
  x: number
  y: number
  tier: 0 | 1 | 2
  cooldown: number
  spent: number
  angle: number
}

export interface Enemy {
  id: number
  kind: EnemyId
  wave: number
  dist: number
  x: number
  y: number
  angle: number
  hp: number
  maxHp: number
  shield: number
  maxShield: number
  speed: number
  armor: number
  reward: number
  leak: number
  flying: boolean
  /** Perpendicular offset from the road. Aircraft use this so they are not on the dirt. */
  lane: number
  radius: number
  slowT: number
  slowMul: number
  hasteT: number
  hasteMul: number
  slowResist: number
  heal: number
  healEvery: number
  healRadius: number
  healCd: number
  enrageAt: number
  enrageSpeed: number
  enraged: boolean
  hasteEvery: number
  hasteAmt: number
  hasteDur: number
  hasteRadius: number
  skillT: number
  summonEvery: number
  summonKind: EnemyId | null
  summonCount: number
  summonT: number
  shieldRegen: number
  sinceHit: number
  hitFlash: number
  summoned: boolean
  alive: boolean
  leaked: boolean
}

export interface Shot {
  id: number
  kind: TowerId
  x: number
  y: number
  damage: number
  splash: number
  slow: number
  slowDur: number
  pierce: number
  air: boolean
  ground: boolean
  targetId: number
  speed: number
  mortar: boolean
  destX: number
  destY: number
  originX: number
  originY: number
  flight: number
  t: number
  alive: boolean
}

export interface Trap {
  x: number
  y: number
  r: number
  slow: number
  dps: number
  life: number
  max: number
}

export type GameEvent =
  | { t: 'shoot'; kind: TowerId; x: number; y: number; angle: number }
  | { t: 'hit'; kind: TowerId; x: number; y: number; splash: number }
  | { t: 'tracer'; x1: number; y1: number; x2: number; y2: number }
  | { t: 'kill'; x: number; y: number; gold: number }
  | { t: 'leak' }
  | { t: 'wave'; n: number; boss: string | null }
  | { t: 'clear'; gold: number }
  | { t: 'coin'; x: number; y: number; amount: number }
  | { t: 'ability'; kind: AbilityId; x: number; y: number }
  | { t: 'build' }
  | { t: 'sell' }
  | { t: 'upgrade' }
  | { t: 'win' }
  | { t: 'lose' }
  | { t: 'air' }

export interface HistoryRow {
  wave: number
  lives: number
  gold: number
}

export interface Match {
  level: PreparedLevel
  gold: number
  lives: number
  maxLives: number
  phase: Phase
  waveIndex: number
  interLeft: number
  towers: Tower[]
  enemies: Enemy[]
  shots: Shot[]
  traps: Trap[]
  cooldowns: Record<AbilityId, number>
  drumLeft: number
  time: number
  events: GameEvent[]
  spawnT: number
  spawnCursor: number
  schedule: { kind: EnemyId; t: number }[]
  spawnDone: boolean[]
  resolved: boolean[]
  started: boolean[]
  nextId: number
  leaked: number
  kills: number
  earned: number
  doorFlash: number
  notice: string
  noticeUntil: number
  seen: Record<string, boolean>
  history: HistoryRow[]
  rng: () => number
}
