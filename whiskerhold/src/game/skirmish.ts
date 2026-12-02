import { prepareLevel } from './content'
import { mulberry32, type Vec } from './geom'
import type { Biome, EnemyId, LevelDef, PreparedLevel, WaveGroup } from './types'

const BIOMES: Biome[] = ['meadow', 'barley', 'creek', 'yarn', 'night']

export function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return h >>> 0 || 1
}

function group(kind: EnemyId, count: number, every: number, gapAfter = 0.35): WaveGroup {
  return { kind, count, every, gapAfter }
}

export function makeSkirmish(seed: string): PreparedLevel {
  const rng = mulberry32(hashSeed(seed))
  const biome = BIOMES[Math.floor(rng() * BIOMES.length)] ?? 'meadow'
  let y = 150 + Math.floor(rng() * 3) * 130
  const pts: Vec[] = [{ x: 36, y }]
  let dir = 1
  for (let i = 0; i < 3; i++) {
    const x = dir > 0 ? 1060 : 200
    pts.push({ x, y })
    let next = 140 + Math.floor(rng() * 4) * 120
    if (Math.abs(next - y) < 90) next = y > 360 ? y - 150 : y + 150
    y = Math.max(130, Math.min(560, next))
    pts.push({ x, y })
    dir *= -1
  }
  pts.push({ x: 1210, y })

  const waves: LevelDef['waves'] = []
  for (let n = 0; n < 12; n++) {
    const every = Math.max(0.26, 0.62 - n * 0.03)
    const groups: WaveGroup[] = [group(n % 2 ? 'runner' : 'scout', 6 + n, every)]
    if (n >= 1) groups.push(group('swarm', 6 + n, 0.22, 0.3))
    if (n >= 2) groups.push(group(n % 2 ? 'armor' : 'shield', 2 + Math.floor(n / 3), 0.95))
    if (n >= 3) groups.push(group('flyer', 3 + Math.floor(n / 2), 0.5))
    if (n >= 5) groups.push(group(n % 2 ? 'gyro' : 'jet', 2 + Math.floor((n - 5) / 3), 0.62))
    if (n >= 6) groups.push(group(n % 2 ? 'walker' : 'heavy', 1 + Math.floor(n / 4), 1))
    if (n === 11) groups.push(group('boss2', 1, 0, 0.4))
    waves.push({ clear: 22 + n * 3, groups })
  }

  const def: LevelDef = {
    id: 'skirmish',
    index: 2,
    name: `Skirmish ${seed}`,
    tagline: `Seed ${seed}. The same seed builds the same road.`,
    biome,
    lives: 20,
    gold: 280,
    hpScale: 1.05,
    rewardScale: 1,
    waves,
    points: pts,
    slotCount: 10,
    slotOffset: 84,
    pre: '',
    post: '',
  }
  return prepareLevel(def)
}
