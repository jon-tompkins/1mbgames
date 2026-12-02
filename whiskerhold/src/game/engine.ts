import {
  ABILITIES,
  BOMB_RADIUS,
  DRUM_MULT,
  DRUM_TIME,
  ENEMIES,
  GLUE_DPS,
  GLUE_RADIUS,
  GLUE_SLOW,
  GLUE_TIME,
  INTERMISSION,
  SELL_RATE,
  TOWERS,
  bombDamage,
  getLevel,
} from './content'
import { bonusGold, bonusLives, towerPerk } from './armory'
import { dist, dist2, distToPath, mulberry32, pointAt, WORLD } from './geom'
import { fieldBlocks } from './terrain'
import type { AbilityId, Enemy, EnemyId, Match, Shot, Tower, TowerId } from './types'

export const STEP = 1 / 60

const NOTICES: Partial<Record<EnemyId, string>> = {
  armor: 'Armor shrugs off weak shots. The rifle punches through more of it.',
  swarm: 'Swarms come in a crowd. Splash and fast guns thin them out.',
  flyer: 'Planes fly over cannons, mortars, and cryo. Flak, missiles, gatling, and the rifle can see them.',
  healer: 'Medics heal the units beside them. Splash catches the clump.',
  shield: 'Shields soak hits until the bubble fails.',
  walker: 'Walkers are armored and stay on the road.',
  heavy: 'Heavies are slow and plated. Save the rifle and the mortar.',
  jet: 'Jets are fast. Flak or a missile is the clean hit.',
  bomber: 'Bombers stay in the sky. They ignore the road.',
  balloon: 'Balloons are slow and tough. They take a lot of sky shots.',
}

export function starCount(lives: number, max: number): number {
  if (lives <= 0) return 0
  const r = lives / max
  if (r >= 0.75) return 3
  if (r >= 0.4) return 2
  return 1
}

export function createMatch(levelId: string): Match {
  const level = getLevel(levelId)
  const n = level.waves.length
  return {
    level,
    gold: level.gold + bonusGold(),
    lives: level.lives + bonusLives(),
    maxLives: level.lives + bonusLives(),
    phase: 'prep',
    waveIndex: -1,
    interLeft: 0,
    towers: [],
    enemies: [],
    shots: [],
    traps: [],
    cooldowns: { bomb: 0, glue: 0, drum: 0 },
    drumLeft: 0,
    time: 0,
    events: [],
    spawnT: 0,
    spawnCursor: 0,
    schedule: [],
    spawnDone: Array(n).fill(false),
    resolved: Array(n).fill(false),
    started: Array(n).fill(false),
    nextId: 1,
    leaked: 0,
    kills: 0,
    earned: 0,
    doorFlash: 0,
    notice: '',
    noticeUntil: 0,
    seen: {},
    history: [],
    rng: mulberry32(1000 + level.index * 97),
  }
}

export interface Stats {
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
}

export function towerStats(match: Match, tower: Tower): Stats {
  const def = TOWERS[tower.kind]
  const tier = def.tiers[tower.tier]
  let dmg = 1
  let rate = 1
  let range = 1
  if (tower.kind !== 'banner' && tower.kind !== 'press') {
    let best = 0
    for (const other of match.towers) {
      if (other.kind !== 'banner') continue
      const aura = TOWERS.banner.tiers[other.tier]
      const buff = aura.buffDmg + towerPerk('banner').special * 0.05
      if (dist(other, tower) <= aura.range && buff >= best) {
        best = buff
        dmg = 1 + buff
        rate = 1 + aura.buffRate
        range = 1 + aura.buffRange
      }
    }
  }
  if (match.drumLeft > 0 && tower.kind !== 'press' && tower.kind !== 'banner') rate *= DRUM_MULT
  const perk = towerPerk(tower.kind)
  dmg *= 1 + 0.12 * perk.dmg
  rate *= 1 + 0.1 * perk.rate
  range *= 1 + 0.08 * perk.range
  let splash = tier.splash
  let slow = tier.slow
  let slowDur = tier.slowDur
  let pierce = tier.pierce
  let gold = tier.gold
  let buffDmg = tier.buffDmg
  const special = perk.special
  if (special > 0) {
    if (tower.kind === 'crumb') splash += 10 * special
    else if (tower.kind === 'mortar' || tower.kind === 'flak') splash *= 1 + 0.16 * special
    else if (tower.kind === 'frost') {
      slow *= 1 - 0.08 * special
      slowDur += 0.35 * special
    } else if (tower.kind === 'sniper' || tower.kind === 'sam') pierce = Math.min(1, pierce + 0.16 * special)
    else if (tower.kind === 'press') gold += 3 * special
    else if (tower.kind === 'banner') buffDmg += 0.05 * special
  }
  return {
    damage: tier.damage * dmg,
    rate: tier.rate * rate,
    range: tier.range * range,
    splash,
    slow,
    slowDur,
    pierce,
    gold,
    goldEvery: tier.goldEvery,
    buffDmg,
    buffRate: tier.buffRate,
    buffRange: tier.buffRange,
  }
}

export function upgradeCost(tower: Tower): number | null {
  return TOWERS[tower.kind].tiers[tower.tier].nextCost
}

export function sellRefund(tower: Tower): number {
  return Math.floor(tower.spent * SELL_RATE)
}

function uid(match: Match): number {
  return match.nextId++
}

function note(match: Match, kind: EnemyId) {
  if (ENEMIES[kind].flying && !match.seen.__air) {
    match.seen.__air = true
    match.events.push({ t: 'air' })
  }
  if (match.seen[kind]) return
  const text = NOTICES[kind]
  if (!text) return
  match.seen[kind] = true
  match.notice = text
  match.noticeUntil = match.time + 5.5
}

function placeOnPath(match: Match, enemy: Enemy) {
  if (enemy.flying) {
    const route = match.level.air
    const p = pointAt(route, enemy.dist)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    enemy.x = p.x + nx * enemy.lane
    enemy.y = p.y + ny * enemy.lane
    enemy.angle = p.angle
    return
  }
  const p = pointAt(match.level.path, enemy.dist)
  enemy.angle = p.angle
  if (enemy.lane !== 0) {
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    enemy.x = p.x + nx * enemy.lane
    enemy.y = p.y + ny * enemy.lane
    return
  }
  const nx = Math.cos(p.angle + Math.PI / 2)
  const ny = Math.sin(p.angle + Math.PI / 2)
  const sep = ((enemy.id % 5) - 2) * 6
  enemy.x = p.x + nx * sep
  enemy.y = p.y + ny * sep
}

function spawnEnemy(match: Match, kind: EnemyId, wave: number, atDist: number, summoned: boolean) {
  const def = ENEMIES[kind]
  const level = match.level
  const hp = def.hp * level.hpScale * (summoned ? 0.85 : 1)
  const shield = def.shield * level.hpScale
  const reward = Math.max(1, Math.round(def.reward * level.rewardScale * (summoned ? 0.5 : 1)))
  const enemy: Enemy = {
    id: uid(match),
    kind,
    wave,
    dist: def.flying
      ? Math.min(level.air.total * 0.86, Math.max(0, atDist) * (level.air.total / Math.max(1, level.path.total)))
      : Math.max(0, atDist),
    x: 0,
    y: 0,
    angle: 0,
    hp,
    maxHp: hp,
    shield,
    maxShield: shield,
    speed: def.speed,
    armor: def.armor,
    reward,
    leak: def.leak,
    flying: def.flying,
    lane: def.flying ? ((match.nextId % 3) - 1) * 12 : 0,
    radius: def.radius,
    slowT: 0,
    slowMul: 1,
    hasteT: 0,
    hasteMul: 1,
    slowResist: def.slowResist,
    heal: def.heal,
    healEvery: def.healEvery,
    healRadius: def.healRadius,
    healCd: 0.6,
    enrageAt: def.enrageAt,
    enrageSpeed: def.enrageSpeed,
    enraged: false,
    hasteEvery: def.hasteEvery,
    hasteAmt: def.hasteAmt,
    hasteDur: def.hasteDur,
    hasteRadius: def.hasteRadius,
    skillT: def.hasteEvery > 0 ? 4 : 0,
    summonEvery: def.summonEvery,
    summonKind: def.summonKind,
    summonCount: def.summonCount,
    summonT: def.summonEvery > 0 ? 5 : 0,
    shieldRegen: def.shieldRegen,
    sinceHit: 99,
    hitFlash: 0,
    summoned,
    alive: true,
    leaked: false,
  }
  placeOnPath(match, enemy)
  match.enemies.push(enemy)
  note(match, kind)
}

function applySlow(enemy: Enemy, mul: number, dur: number) {
  if (mul <= 0 || mul >= 1) return
  if (enemy.slowT <= 0 || mul < enemy.slowMul) enemy.slowMul = mul
  enemy.slowT = Math.max(enemy.slowT, dur)
}

export function damageEnemy(enemy: Enemy, amount: number, pierce: number) {
  let left = amount
  if (left <= 0 || !enemy.alive) return
  if (enemy.shield > 0) {
    const take = Math.min(enemy.shield, left)
    enemy.shield -= take
    left -= take
  }
  if (left > 0) {
    const armor = enemy.armor * (1 - pierce)
    enemy.hp -= left * (1 - armor)
  }
  enemy.sinceHit = 0
  enemy.hitFlash = 0.12
}

function buildSchedule(match: Match, waveIndex: number) {
  const wave = match.level.waves[waveIndex]
  const schedule: { kind: EnemyId; t: number }[] = []
  if (!wave) return schedule
  let t = 0.55
  for (const group of wave.groups) {
    for (let i = 0; i < group.count; i++) {
      schedule.push({ kind: group.kind, t })
      t += group.every
    }
    t += group.gapAfter
  }
  return schedule
}

function startWave(match: Match, index: number) {
  match.waveIndex = index
  match.started[index] = true
  match.schedule = buildSchedule(match, index)
  match.spawnT = 0
  match.spawnCursor = 0
  match.phase = 'wave'
  match.interLeft = 0
  const wave = match.level.waves[index]
  const boss = wave?.groups.find((g) => ENEMIES[g.kind].boss)
  match.events.push({ t: 'wave', n: index + 1, boss: boss ? ENEMIES[boss.kind].name : null })
}

export function callPreview(match: Match): { enabled: boolean; bonus: number; label: string } {
  if (match.phase === 'won' || match.phase === 'lost') return { enabled: false, bonus: 0, label: 'Hold' }
  if (match.phase === 'prep') return { enabled: true, bonus: 0, label: 'Start wave' }
  const next = match.started.findIndex((s) => !s)
  if (next < 0) return { enabled: false, bonus: 0, label: 'Final wave' }
  if (match.phase === 'intermission') {
    const bonus = Math.min(22, Math.max(6, Math.round(match.interLeft)))
    return { enabled: true, bonus, label: `Call early  +${bonus}` }
  }
  if (match.phase === 'wave' && match.waveIndex >= 0 && match.spawnCursor >= match.schedule.length) {
    const alive = match.enemies.length
    const bonus = Math.min(36, 8 + alive * 3)
    return { enabled: true, bonus, label: `Send next  +${bonus}` }
  }
  return { enabled: false, bonus: 0, label: 'Spawning…' }
}

export function callWave(match: Match, auto = false): boolean {
  const preview = callPreview(match)
  if (!preview.enabled) return false
  if (match.phase === 'prep') {
    startWave(match, 0)
    return true
  }
  const next = match.started.findIndex((s) => !s)
  if (next < 0) return false
  const bonus = auto ? 0 : preview.bonus
  if (bonus > 0) {
    match.gold += bonus
    match.earned += bonus
    match.events.push({ t: 'coin', x: 640, y: 80, amount: bonus })
  }
  if (match.waveIndex >= 0) match.spawnDone[match.waveIndex] = true
  startWave(match, next)
  return true
}

export function placeBlock(match: Match, x: number, y: number): string | null {
  if (x < 28 || y < 28 || x > WORLD.w - 28 || y > WORLD.h - 28) return 'Off the field'
  if (distToPath(match.level.path, { x, y }).d < 58) return 'On the road'
  for (const tower of match.towers) {
    if (dist(tower, { x, y }) < 52) return 'Too close to a tower'
  }
  for (const block of fieldBlocks(match)) {
    if (dist(block, { x, y }) < block.r) return 'Blocked'
  }
  return null
}

export function tryBuildAt(match: Match, x: number, y: number, kind: TowerId): { ok: boolean; reason?: string } {
  if (match.phase === 'won' || match.phase === 'lost') return { ok: false, reason: 'The hold is over' }
  const blocked = placeBlock(match, x, y)
  if (blocked) return { ok: false, reason: blocked }
  const def = TOWERS[kind]
  if (match.gold < def.cost) return { ok: false, reason: `Need ${def.cost} gold` }
  match.gold -= def.cost
  const near = distToPath(match.level.path, { x, y })
  const angle = pointAt(match.level.path, near.along).angle
  const rate = def.tiers[0].rate
  const tower: Tower = {
    id: uid(match),
    kind,
    slot: -1,
    x,
    y,
    tier: 0,
    cooldown: rate > 0 ? match.rng() * (0.45 / rate) : 0,
    spent: def.cost,
    angle,
  }
  match.towers.push(tower)
  match.events.push({ t: 'build' })
  return { ok: true }
}

export function stageBattle(match: Match) {
  match.gold = 8000
  const kinds: TowerId[] = ['crumb', 'gatling', 'mortar', 'frost', 'sniper', 'flak', 'sam']
  kinds.forEach((kind, index) => {
    const along = 90 + index * ((match.level.path.total - 160) / kinds.length)
    const p = pointAt(match.level.path, along)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    for (const gap of [120, 168, 92]) {
      let placed = false
      for (const side of [1, -1]) {
        const x = p.x + nx * side * gap
        const y = p.y + ny * side * gap
        if (placeBlock(match, x, y)) continue
        tryBuildAt(match, x, y, kind)
        placed = true
        break
      }
      if (placed) break
    }
  })
  const roster: EnemyId[] = ['scout', 'runner', 'armor', 'armor', 'shield', 'walker', 'heavy', 'healer', 'flyer', 'jet', 'gyro']
  const stepDist = match.level.path.total / (roster.length + 2)
  roster.forEach((kind, index) => spawnEnemy(match, kind, 0, 40 + index * stepDist, false))
  match.phase = 'wave'
  match.waveIndex = Math.max(0, match.waveIndex)
  if (match.started.length) match.started[0] = true
  if (match.spawnDone.length) match.spawnDone[0] = true
  match.spawnCursor = match.schedule.length
}

export function tryBuild(match: Match, slotIndex: number, kind: TowerId): { ok: boolean; reason?: string } {
  const slot = match.level.slots[slotIndex]
  if (!slot) return { ok: false, reason: 'No ground there' }
  return tryBuildAt(match, slot.x, slot.y, kind)
}

export function tryUpgrade(match: Match, towerId: number): { ok: boolean; reason?: string } {
  const tower = match.towers.find((t) => t.id === towerId)
  if (!tower) return { ok: false, reason: 'No tower' }
  const cost = upgradeCost(tower)
  if (cost == null) return { ok: false, reason: 'Fully upgraded' }
  if (match.gold < cost) return { ok: false, reason: `Need ${cost} gold` }
  match.gold -= cost
  tower.spent += cost
  tower.tier = (tower.tier + 1) as 0 | 1 | 2
  match.events.push({ t: 'upgrade' })
  return { ok: true }
}

export function trySell(match: Match, towerId: number): { ok: boolean; reason?: string } {
  const index = match.towers.findIndex((t) => t.id === towerId)
  if (index < 0) return { ok: false, reason: 'No tower' }
  const tower = match.towers[index]!
  const refund = sellRefund(tower)
  match.gold += refund
  match.towers.splice(index, 1)
  match.events.push({ t: 'sell' })
  match.events.push({ t: 'coin', x: tower.x, y: tower.y, amount: refund })
  return { ok: true }
}

export function useAbility(
  match: Match,
  kind: AbilityId,
  x = 0,
  y = 0,
): { ok: boolean; reason?: string } {
  if (match.phase === 'prep') return { ok: false, reason: 'Abilities wake up with the first wave' }
  if (match.phase === 'won' || match.phase === 'lost') return { ok: false, reason: 'The hold is over' }
  if (match.cooldowns[kind] > 0) return { ok: false, reason: 'Still cooling' }
  if (kind === 'drum') {
    match.drumLeft = DRUM_TIME
    match.cooldowns.drum = ABILITIES.drum.cooldown
    match.events.push({ t: 'ability', kind, x: 0, y: 0 })
    return { ok: true }
  }
  if (kind === 'glue') {
    const hit = distToPath(match.level.path, { x, y })
    if (hit.d > 82) return { ok: false, reason: 'Drop it on the road' }
    if (match.traps.length >= 3) match.traps.shift()
    match.traps.push({
      x: hit.x,
      y: hit.y,
      r: GLUE_RADIUS,
      slow: GLUE_SLOW,
      dps: GLUE_DPS,
      life: GLUE_TIME,
      max: GLUE_TIME,
    })
    match.cooldowns.glue = ABILITIES.glue.cooldown
    match.events.push({ t: 'ability', kind, x: hit.x, y: hit.y })
    return { ok: true }
  }
  const radius = BOMB_RADIUS
  const dmg = bombDamage(match.level.index)
  let hits = 0
  for (const enemy of match.enemies) {
    if (!enemy.alive) continue
    if (dist(enemy, { x, y }) <= radius + 4) {
      damageEnemy(enemy, dmg, 0.15)
      hits++
    }
  }
  if (hits === 0) return { ok: false, reason: 'Nothing there' }
  match.cooldowns.bomb = ABILITIES.bomb.cooldown
  match.events.push({ t: 'ability', kind, x, y })
  match.events.push({ t: 'hit', kind: 'mortar', x, y, splash: radius })
  return { ok: true }
}

function pickTarget(match: Match, tower: Tower, range: number): Enemy | null {
  const def = TOWERS[tower.kind]
  let best: Enemy | null = null
  let bestDist = -1
  const r2 = range * range
  for (const enemy of match.enemies) {
    if (!enemy.alive || enemy.hp <= 0) continue
    if (enemy.flying && !def.air) continue
    if (!enemy.flying && !def.ground) continue
    if (dist2(tower, enemy) > r2) continue
    if (enemy.dist > bestDist || (best && Math.abs(enemy.dist - bestDist) < 0.01 && enemy.id < best.id)) {
      best = enemy
      bestDist = enemy.dist
    }
  }
  return best
}

function airDamage(tower: Tower, stats: Stats, target: Enemy): number {
  if (!target.flying) return stats.damage
  const def = TOWERS[tower.kind]
  let mul = def.airMul ?? 1
  const special = towerPerk(tower.kind).special
  if (tower.kind === 'gatling') mul = Math.min(1, mul + 0.1 * special)
  if (tower.kind === 'sniper') mul = Math.min(1, mul + 0.06 * special)
  return stats.damage * mul
}

function fire(match: Match, tower: Tower, stats: Stats, target: Enemy) {
  const def = TOWERS[tower.kind]
  const damage = airDamage(tower, stats, target)
  tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x)
  match.events.push({ t: 'shoot', kind: tower.kind, x: tower.x, y: tower.y, angle: tower.angle })
  if (def.shotSpeed <= 0) {
    damageEnemy(target, damage, stats.pierce)
    match.events.push({ t: 'tracer', x1: tower.x, y1: tower.y, x2: target.x, y2: target.y })
    match.events.push({ t: 'hit', kind: tower.kind, x: target.x, y: target.y, splash: 0 })
    return
  }
  const shot: Shot = {
    id: uid(match),
    kind: tower.kind,
    x: tower.x,
    y: tower.y,
    damage,
    splash: stats.splash,
    slow: stats.slow,
    slowDur: stats.slowDur,
    pierce: stats.pierce,
    air: def.air,
    ground: def.ground,
    targetId: target.id,
    speed: def.shotSpeed,
    mortar: tower.kind === 'mortar',
    destX: target.x,
    destY: target.y,
    originX: tower.x,
    originY: tower.y,
    flight: 0.4,
    t: 0,
    alive: true,
  }
  if (shot.mortar) {
    const flight = Math.max(0.25, dist(tower, target) / def.shotSpeed)
    const slow = target.slowT > 0 ? target.slowMul : 1
    const future = pointAt(match.level.path, target.dist + target.speed * slow * flight)
    shot.destX = future.x
    shot.destY = future.y
    shot.flight = Math.max(0.28, dist(tower, future) / def.shotSpeed)
  }
  match.shots.push(shot)
}

function tickTowers(match: Match, dt: number) {
  for (const tower of match.towers) {
    const stats = towerStats(match, tower)
    if (tower.kind === 'press') {
      tower.cooldown -= dt
      if (tower.cooldown <= 0) {
        tower.cooldown += stats.goldEvery
        match.gold += stats.gold
        match.earned += stats.gold
        match.events.push({ t: 'coin', x: tower.x, y: tower.y - 16, amount: stats.gold })
      }
      continue
    }
    if (tower.kind === 'banner') continue
    const target = pickTarget(match, tower, stats.range)
    if (target) tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x)
    if (stats.rate <= 0) continue
    tower.cooldown -= dt
    if (!target) {
      // Idle towers stay loaded but never bank extra shots for later.
      if (tower.cooldown < 0) tower.cooldown = 0
      continue
    }
    if (tower.cooldown <= 0) {
      // Carry the sub-frame remainder, but never more than one shot's worth.
      tower.cooldown = Math.max(tower.cooldown, -1 / stats.rate) + 1 / stats.rate
      fire(match, tower, stats, target)
    }
  }
}

function splashAt(match: Match, shot: Shot, x: number, y: number) {
  const r = shot.splash
  for (const enemy of match.enemies) {
    if (!enemy.alive) continue
    if (enemy.flying && !shot.air) continue
    if (!enemy.flying && !shot.ground) continue
    const d = dist(enemy, { x, y })
    if (d > r) continue
    const falloff = r <= 0 ? 1 : 1 - (d / r) * 0.35
    damageEnemy(enemy, shot.damage * falloff, shot.pierce)
    if (shot.slow > 0 && !enemy.flying) applySlow(enemy, shot.slow, shot.slowDur)
  }
  match.events.push({ t: 'hit', kind: shot.kind, x, y, splash: r })
}

function tickShots(match: Match, dt: number) {
  for (const shot of match.shots) {
    if (!shot.alive) continue
    if (shot.mortar) {
      shot.t += dt / shot.flight
      const t = Math.min(1, shot.t)
      shot.x = shot.originX + (shot.destX - shot.originX) * t
      shot.y = shot.originY + (shot.destY - shot.originY) * t
      if (shot.t >= 1) {
        shot.alive = false
        splashAt(match, shot, shot.destX, shot.destY)
      }
      continue
    }
    let target = match.enemies.find((e) => e.id === shot.targetId && e.alive && e.hp > 0)
    if (!target) {
      let best: Enemy | null = null
      let bestD = 110 * 110
      for (const enemy of match.enemies) {
        if (!enemy.alive || enemy.hp <= 0) continue
        if (enemy.flying && !shot.air) continue
        if (!enemy.flying && !shot.ground) continue
        const d = dist2(shot, enemy)
        if (d < bestD) {
          bestD = d
          best = enemy
        }
      }
      target = best ?? undefined
      if (!target) {
        shot.alive = false
        continue
      }
      shot.targetId = target.id
    }
    const ang = Math.atan2(target.y - shot.y, target.x - shot.x)
    shot.x += Math.cos(ang) * shot.speed * dt
    shot.y += Math.sin(ang) * shot.speed * dt
    if (dist2(shot, target) < 14 * 14) {
      shot.alive = false
      if (shot.splash > 0) splashAt(match, shot, target.x, target.y)
      else {
        damageEnemy(target, shot.damage, shot.pierce)
        if (shot.slow > 0 && !target.flying) applySlow(target, shot.slow, shot.slowDur)
        match.events.push({ t: 'hit', kind: shot.kind, x: target.x, y: target.y, splash: 0 })
      }
    }
  }
  match.shots = match.shots.filter((s) => s.alive)
}

function tickEnemies(match: Match, dt: number) {
  const path = match.level.path
  for (const trap of match.traps) trap.life -= dt
  match.traps = match.traps.filter((t) => t.life > 0)

  const roster = match.enemies.slice()
  for (const enemy of roster) {
    if (!enemy.alive) continue
    enemy.sinceHit += dt
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt)
    if (enemy.enrageAt > 0 && !enemy.enraged && enemy.hp < enemy.maxHp * enemy.enrageAt) {
      enemy.enraged = true
      enemy.speed *= enemy.enrageSpeed
    }
    if (enemy.hasteEvery > 0) {
      enemy.skillT -= dt
      if (enemy.skillT <= 0) {
        enemy.skillT = enemy.hasteEvery
        for (const other of match.enemies) {
          if (!other.alive || other.flying) continue
          if (dist(other, enemy) <= enemy.hasteRadius) {
            other.hasteT = enemy.hasteDur
            other.hasteMul = enemy.hasteAmt
          }
        }
      }
    }
    if (enemy.summonEvery > 0 && enemy.summonKind && match.enemies.length < 70) {
      enemy.summonT -= dt
      if (enemy.summonT <= 0) {
        enemy.summonT = enemy.summonEvery
        for (let i = 0; i < enemy.summonCount; i++) {
          spawnEnemy(match, enemy.summonKind, enemy.wave, enemy.dist - 36 - i * 16, true)
        }
      }
    }
    if (enemy.shieldRegen > 0 && enemy.sinceHit > 2.6 && enemy.shield < enemy.maxShield) {
      enemy.shield = Math.min(enemy.maxShield, enemy.shield + enemy.shieldRegen * dt)
    }
    if (enemy.heal > 0) {
      enemy.healCd -= dt
      if (enemy.healCd <= 0) {
        enemy.healCd = enemy.healEvery
        for (const other of match.enemies) {
          if (other === enemy || !other.alive || other.hp <= 0) continue
          if (other.hp >= other.maxHp) continue
          if (dist(other, enemy) <= enemy.healRadius) {
            other.hp = Math.min(other.maxHp, other.hp + enemy.heal)
          }
        }
      }
    }

    let slow = 1
    if (enemy.slowT > 0) {
      enemy.slowT -= dt
      slow = Math.min(slow, enemy.slowMul)
      if (enemy.slowT <= 0) enemy.slowMul = 1
    }
    if (!enemy.flying) {
      for (const trap of match.traps) {
        if (dist2(enemy, trap) <= trap.r * trap.r) {
          slow = Math.min(slow, trap.slow)
          enemy.hp -= trap.dps * dt
          enemy.hitFlash = Math.max(enemy.hitFlash, 0.05)
        }
      }
    }
    if (slow < 1 && enemy.slowResist > 0) slow = 1 - (1 - slow) * (1 - enemy.slowResist)
    if (enemy.hasteT > 0) {
      enemy.hasteT -= dt
      slow *= enemy.hasteMul
    }
    if (enemy.hp <= 0) {
      enemy.alive = false
      continue
    }
    slow = Math.max(0.22, slow)
    const route = enemy.flying ? match.level.air : path
    enemy.dist += enemy.speed * slow * dt
    if (enemy.dist >= route.total) {
      enemy.alive = false
      enemy.leaked = true
      match.lives -= enemy.leak
      match.leaked += enemy.leak
      match.doorFlash = 0.45
      match.events.push({ t: 'leak' })
      continue
    }
    placeOnPath(match, enemy)
  }
}

function reap(match: Match) {
  const kept: Enemy[] = []
  for (const enemy of match.enemies) {
    if (enemy.alive && enemy.hp > 0) {
      kept.push(enemy)
      continue
    }
    if (!enemy.leaked && enemy.hp <= 0) {
      match.gold += enemy.reward
      match.earned += enemy.reward
      match.kills++
      match.events.push({ t: 'kill', x: enemy.x, y: enemy.y, gold: enemy.reward })
    }
  }
  match.enemies = kept
}

function resolveWaves(match: Match) {
  if (match.phase === 'wave' && match.waveIndex >= 0 && match.spawnCursor >= match.schedule.length) {
    match.spawnDone[match.waveIndex] = true
  }
  for (let i = 0; i < match.level.waves.length; i++) {
    if (!match.started[i] || !match.spawnDone[i] || match.resolved[i]) continue
    if (match.enemies.some((e) => e.wave === i)) continue
    match.resolved[i] = true
    const bonus = match.level.waves[i]!.clear
    match.gold += bonus
    match.earned += bonus
    match.history.push({ wave: i, lives: match.lives, gold: match.gold })
    match.events.push({ t: 'clear', gold: bonus })
  }
  if (match.lives <= 0) {
    match.lives = 0
    match.phase = 'lost'
    match.events.push({ t: 'lose' })
    return
  }
  if (match.resolved.every(Boolean)) {
    match.phase = 'won'
    match.events.push({ t: 'win' })
    return
  }
  if (match.phase !== 'wave') return
  if (match.enemies.length > 0) return
  const pending = match.started.some((s, i) => s && !match.resolved[i])
  const more = match.started.some((s) => !s)
  if (!pending && more) {
    match.phase = 'intermission'
    match.interLeft = INTERMISSION
  }
}

export function step(match: Match, dt: number) {
  if (match.phase === 'won' || match.phase === 'lost' || match.phase === 'prep') return
  match.time += dt
  if (match.drumLeft > 0) match.drumLeft = Math.max(0, match.drumLeft - dt)
  match.cooldowns.bomb = Math.max(0, match.cooldowns.bomb - dt)
  match.cooldowns.glue = Math.max(0, match.cooldowns.glue - dt)
  match.cooldowns.drum = Math.max(0, match.cooldowns.drum - dt)
  if (match.doorFlash > 0) match.doorFlash = Math.max(0, match.doorFlash - dt)

  if (match.phase === 'intermission') {
    match.interLeft -= dt
    if (match.interLeft <= 0) callWave(match, true)
  }

  const fighting = match.phase === 'wave'
  if (fighting) {
    match.spawnT += dt
    while (match.spawnCursor < match.schedule.length && match.schedule[match.spawnCursor]!.t <= match.spawnT) {
      const item = match.schedule[match.spawnCursor]!
      spawnEnemy(match, item.kind, match.waveIndex, 0, false)
      match.spawnCursor++
    }
    tickEnemies(match, dt)
  } else {
    for (const trap of match.traps) trap.life -= dt
    match.traps = match.traps.filter((t) => t.life > 0)
  }

  if (match.phase === 'wave' || match.phase === 'intermission') {
    tickTowers(match, dt)
    tickShots(match, dt)
    reap(match)
    resolveWaves(match)
  }
}

export function nextWaveIndex(match: Match): number {
  if (match.phase === 'prep') return 0
  const next = match.started.findIndex((s) => !s)
  if (next >= 0) return next
  return Math.max(0, match.waveIndex)
}

export function bossAlive(match: Match): Enemy | null {
  let best: Enemy | null = null
  for (const enemy of match.enemies) {
    if (!enemy.alive || enemy.hp <= 0) continue
    if (!ENEMIES[enemy.kind].boss) continue
    if (!best || enemy.hp > best.hp) best = enemy
  }
  return best
}
