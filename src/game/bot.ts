import { TOWERS } from './content'
import { dist2, pointAt, type Vec } from './geom'
import {
  STEP,
  callPreview,
  callWave,
  createMatch,
  starCount,
  step,
  towerStats,
  placeBlock,
  tryBuildAt,
  tryUpgrade,
  upgradeCost,
  useAbility,
  type Stats,
} from './engine'
import type { Match, TowerId } from './types'

interface Desire {
  kind: TowerId
  n: number
  wave: number
}

const PLANS: Record<string, Desire[]> = {
  meadow: [
    { kind: 'crumb', n: 2, wave: 0 },
    { kind: 'frost', n: 1, wave: 1 },
    { kind: 'gatling', n: 1, wave: 2 },
    { kind: 'mortar', n: 1, wave: 3 },
    { kind: 'sniper', n: 1, wave: 4 },
    { kind: 'crumb', n: 3, wave: 5 },
    { kind: 'banner', n: 1, wave: 6 },
  ],
  barley: [
    { kind: 'crumb', n: 2, wave: 0 },
    { kind: 'gatling', n: 1, wave: 0 },
    { kind: 'frost', n: 1, wave: 1 },
    { kind: 'flak', n: 1, wave: 4 },
    { kind: 'mortar', n: 1, wave: 2 },
    { kind: 'sniper', n: 1, wave: 3 },
    { kind: 'press', n: 1, wave: 4 },
    { kind: 'gatling', n: 2, wave: 5 },
    { kind: 'banner', n: 1, wave: 6 },
  ],
  creek: [
    { kind: 'crumb', n: 1, wave: 0 },
    { kind: 'gatling', n: 1, wave: 0 },
    { kind: 'sniper', n: 1, wave: 1 },
    { kind: 'mortar', n: 1, wave: 2 },
    { kind: 'frost', n: 1, wave: 2 },
    { kind: 'press', n: 1, wave: 4 },
    { kind: 'gatling', n: 2, wave: 4 },
    { kind: 'banner', n: 1, wave: 5 },
    { kind: 'mortar', n: 2, wave: 7 },
  ],
  yarn: [
    { kind: 'gatling', n: 1, wave: 0 },
    { kind: 'crumb', n: 1, wave: 0 },
    { kind: 'mortar', n: 1, wave: 1 },
    { kind: 'sniper', n: 1, wave: 2 },
    { kind: 'frost', n: 1, wave: 2 },
    { kind: 'press', n: 1, wave: 3 },
    { kind: 'gatling', n: 2, wave: 4 },
    { kind: 'banner', n: 1, wave: 5 },
    { kind: 'sniper', n: 2, wave: 7 },
    { kind: 'mortar', n: 2, wave: 8 },
  ],
  siege: [
    { kind: 'gatling', n: 1, wave: 0 },
    { kind: 'sniper', n: 1, wave: 0 },
    { kind: 'mortar', n: 1, wave: 1 },
    { kind: 'frost', n: 1, wave: 1 },
    { kind: 'crumb', n: 1, wave: 2 },
    { kind: 'press', n: 1, wave: 3 },
    { kind: 'banner', n: 1, wave: 3 },
    { kind: 'gatling', n: 2, wave: 4 },
    { kind: 'sniper', n: 2, wave: 6 },
    { kind: 'mortar', n: 2, wave: 7 },
    { kind: 'frost', n: 2, wave: 8 },
    { kind: 'flak', n: 1, wave: 1 },
    { kind: 'sam', n: 1, wave: 3 },
  ],
  kite: [
    { kind: 'gatling', n: 1, wave: 0 },
    { kind: 'crumb', n: 1, wave: 0 },
    { kind: 'flak', n: 1, wave: 1 },
    { kind: 'mortar', n: 1, wave: 1 },
    { kind: 'sam', n: 1, wave: 2 },
    { kind: 'frost', n: 1, wave: 2 },
    { kind: 'sniper', n: 1, wave: 3 },
    { kind: 'press', n: 1, wave: 4 },
    { kind: 'banner', n: 1, wave: 5 },
    { kind: 'flak', n: 2, wave: 5 },
    { kind: 'gatling', n: 2, wave: 6 },
  ],
}

function threatWave(match: Match): number {
  if (match.phase === 'prep') return 0
  if (match.phase === 'intermission') return Math.max(0, match.waveIndex + 1)
  return Math.max(0, match.waveIndex)
}

function countKind(match: Match, kind: TowerId): number {
  let n = 0
  for (const tower of match.towers) if (tower.kind === kind) n++
  return n
}

function sites(match: Match): Vec[] {
  const pads: Vec[] = []
  for (const slot of match.level.slots) {
    if (!placeBlock(match, slot.x, slot.y)) pads.push(slot)
  }
  if (pads.length) return pads
  const out: Vec[] = []
  const path = match.level.path
  for (let d = 70; d < path.total - 50; d += 72) {
    const p = pointAt(path, d)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    for (const gap of [86, 140]) {
      for (const side of [-1, 1]) {
        const spot = { x: p.x + nx * side * gap, y: p.y + ny * side * gap }
        if (!placeBlock(match, spot.x, spot.y)) out.push(spot)
      }
    }
  }
  return out
}

function bestSlot(match: Match, kind: TowerId): Vec | null {
  const def = TOWERS[kind]
  const range = Math.max(100, def.tiers[0].range)
  const samples = match.level.samples
  let best: Vec | null = null
  let bestScore = -Infinity
  for (const slot of sites(match)) {
    if (kind === 'press') {
      let cov = 0
      for (const p of samples) if (dist2(slot, p) < 130 * 130) cov++
      const score = -cov
      if (score > bestScore) {
        bestScore = score
        best = slot
      }
      continue
    }
    if (kind === 'banner') {
      const aura = def.tiers[0].range
      let n = 0
      for (const tower of match.towers) {
        if (tower.kind === 'banner' || tower.kind === 'press') continue
        if (dist2(tower, slot) <= aura * aura) n++
      }
      if (n >= 2 && n > bestScore) {
        bestScore = n
        best = slot
      }
      continue
    }
    let score = 0
    const r2 = range * range
    for (const p of samples) {
      if (dist2(slot, p) > r2) continue
      score += 1
      let covered = false
      for (const tower of match.towers) {
        if (tower.kind !== kind) continue
        const tr = towerStats(match, tower).range
        if (dist2(tower, p) <= tr * tr) covered = true
      }
      if (!covered) score += 0.85
    }
    if (score > bestScore) {
      bestScore = score
      best = slot
    }
  }
  if (kind === 'banner') return best
  if (kind !== 'press' && bestScore < 3) return null
  return best
}

function tryBuy(match: Match): 'bought' | 'saving' | 'idle' {
  const wave = threatWave(match)
  const plan = PLANS[match.level.id] ?? []
  for (const desire of plan) {
    if (desire.wave > wave) continue
    if (countKind(match, desire.kind) >= desire.n) continue
    if (match.gold < TOWERS[desire.kind].cost) return 'saving'
    const slot = bestSlot(match, desire.kind)
    if (slot == null) continue
    if (tryBuildAt(match, slot.x, slot.y, desire.kind).ok) return 'bought'
  }
  return 'idle'
}

function nextUnmet(match: Match): { cost: number } | null {
  const plan = PLANS[match.level.id] ?? []
  const wave = threatWave(match) + 1
  let best: { cost: number; at: number } | null = null
  for (const desire of plan) {
    if (desire.wave > wave) continue
    if (countKind(match, desire.kind) >= desire.n) continue
    if (!best || desire.wave < best.at) best = { cost: TOWERS[desire.kind].cost, at: desire.wave }
  }
  return best
}

function dps(stats: Stats): number {
  return stats.damage * stats.rate * (stats.splash > 0 ? 1.5 : 1) * (stats.slow > 0 ? 1.1 : 1)
}

function tryOneUpgrade(match: Match, respectPlan: boolean) {
  const future = respectPlan ? nextUnmet(match) : null
  let bestId = -1
  let bestValue = 0
  for (const tower of match.towers) {
    const cost = upgradeCost(tower)
    if (cost == null || match.gold < cost) continue
    if (future && match.gold - cost < future.cost) continue
    let value = 0
    if (tower.kind === 'press') {
      const now = towerStats(match, tower)
      const next = TOWERS.press.tiers[tower.tier + 1]
      if (!next) continue
      value = (next.gold / next.goldEvery - now.gold / now.goldEvery) / cost
    } else if (tower.kind === 'banner') {
      value = 6 / cost
    } else {
      const before = dps(towerStats(match, tower))
      const after = dps(towerStats(match, { ...tower, tier: (tower.tier + 1) as 0 | 1 | 2 }))
      value = (after - before) / cost
    }
    if (value > bestValue) {
      bestValue = value
      bestId = tower.id
    }
  }
  if (bestId >= 0) tryUpgrade(match, bestId)
}

function useAbilities(match: Match) {
  if (match.phase !== 'wave' || match.enemies.length === 0) return
  if (match.cooldowns.bomb <= 0) {
    let spot: { x: number; y: number; n: number } | null = null
    for (const enemy of match.enemies) {
      let n = 0
      for (const other of match.enemies) if (dist2(enemy, other) <= 72 * 72) n++
      if (!spot || n > spot.n) spot = { x: enemy.x, y: enemy.y, n }
    }
    if (spot && spot.n >= 4) useAbility(match, 'bomb', spot.x, spot.y)
  }
  if (match.cooldowns.glue <= 0) {
    let front = match.enemies.find((e) => e.alive && !e.flying) ?? null
    for (const enemy of match.enemies) {
      if (!enemy.flying && (!front || enemy.dist > front.dist)) front = enemy
    }
    const ground = match.enemies.filter((e) => !e.flying).length
    const scary = match.enemies.some((e) => e.armor >= 0.4 || e.kind.startsWith('boss') || e.maxShield > 0)
    if (front && (ground >= 6 || scary)) useAbility(match, 'glue', front.x, front.y)
  }
  if (match.cooldowns.drum <= 0 && match.drumLeft <= 0 && match.enemies.length >= 8 && match.towers.length >= 3) {
    useAbility(match, 'drum')
  }
}

export interface BotOptions {
  abilities?: boolean
  naive?: boolean
}

export function botAct(match: Match, options: BotOptions = {}) {
  const naive = options.naive === true
  const abilities = options.abilities !== false && !naive
  if (abilities) useAbilities(match)

  if (naive) {
    let guard = 6
    while (guard-- > 0 && match.gold >= TOWERS.crumb.cost) {
      const slot = bestSlot(match, 'crumb')
      if (slot == null) break
      if (!tryBuildAt(match, slot.x, slot.y, 'crumb').ok) break
    }
    tryOneUpgrade(match, false)
  } else {
    let guard = 8
    let mode: 'bought' | 'saving' | 'idle' = 'idle'
    while (guard-- > 0) {
      mode = tryBuy(match)
      if (mode !== 'bought') break
    }
    if (mode !== 'saving') tryOneUpgrade(match, true)
    if (mode === 'saving' && match.phase === 'intermission' && match.interLeft > 6) {
      const unmet = nextUnmet(match)
      const presses = match.towers.some((t) => t.kind === 'press')
      if (unmet && presses && unmet.cost - match.gold > 0 && unmet.cost - match.gold <= 28) return
    }
  }

  const preview = callPreview(match)
  if (!preview.enabled) return
  if (match.phase === 'wave' && match.enemies.length > 2) return
  if (match.phase === 'prep' && match.towers.length === 0) return
  callWave(match, false)
}

export interface SimResult {
  id: string
  name: string
  win: boolean
  phase: string
  lives: number
  maxLives: number
  stars: number
  gold: number
  kills: number
  leaked: number
  seconds: number
  towers: string
  slots: number
  history: Match['history']
}

export function simulate(levelId: string, options: BotOptions = {}): SimResult {
  const match = createMatch(levelId)
  const limit = 60 * 60 * 20
  let ticks = 0
  while (match.phase !== 'won' && match.phase !== 'lost' && ticks < limit) {
    if (ticks % 15 === 0) botAct(match, options)
    step(match, STEP)
    ticks++
    if (match.events.length > 80) match.events.length = 0
  }
  match.events.length = 0
  const counts = new Map<string, number>()
  for (const tower of match.towers) counts.set(tower.kind, (counts.get(tower.kind) ?? 0) + 1)
  return {
    id: levelId,
    name: match.level.name,
    win: match.phase === 'won',
    phase: match.phase,
    lives: match.lives,
    maxLives: match.maxLives,
    stars: match.phase === 'won' ? starCount(match.lives, match.maxLives) : 0,
    gold: Math.round(match.gold),
    kills: match.kills,
    leaked: match.leaked,
    seconds: Math.round(ticks * STEP),
    towers: [...counts.entries()].map(([k, n]) => `${k}:${n}`).join(' '),
    slots: match.level.slots.length,
    history: match.history,
  }
}
