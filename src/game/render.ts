import { ENEMIES, TOWERS } from './content'
import { drawActor, drawCheeseDoor, drawPad, drawWarFlag, paintScene } from './draw'
import { bossAlive, towerStats } from './engine'
import { pointAt, WORLD, type Vec } from './geom'
import { drawSprite, spritesLoaded, terrainPattern } from './sprites'
import { fieldBase, fieldProps, paintField, paintGrassCover } from './terrain'
import type { SpriteName } from './sprite-frames'
import type { AbilityId, Cue, EnemyId, Match, SceneId, TowerId } from './types'

type Ctx = CanvasRenderingContext2D

interface Bit {
  kind: 'text' | 'spark' | 'ring' | 'line' | 'puff'
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  text?: string
  color: string
  x2?: number
  y2?: number
  r?: number
}

const bits: Bit[] = []
const scorches: { x: number; y: number; r: number; life: number; max: number; frost: boolean }[] = []
let shake = 0

const baked = new Map<string, HTMLCanvasElement>()

function riverAt(x: number): [number, number] {
  const w = Math.sin(x * 0.008) * 14 + Math.sin(x * 0.019) * 7
  return [324 + w, 446 + w]
}

function bake(match: Match): HTMLCanvasElement {
  const key = (spritesLoaded() ? 's:' : 'p:') + (match.level.id === 'skirmish' ? match.level.name : match.level.id)
  if (!spritesLoaded()) {
    const fresh = document.createElement('canvas')
    fresh.width = WORLD.w
    fresh.height = WORLD.h
    const g = fresh.getContext('2d')
    if (!g) return fresh
    paintField(g, match)
    return fresh
  }
  if (match.level.id === 'skirmish') {
    for (const old of baked.keys()) {
      if (old.startsWith('Skirmish') && old !== key) baked.delete(old)
    }
  }
  const hit = baked.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = WORLD.w
  canvas.height = WORLD.h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  paintField(ctx, match)
  for (const slot of match.level.slots) drawPad(ctx, slot.x, slot.y, 'idle', 0)
  const props = fieldProps(match).slice().sort((a, b) => a.y - b.y)
  for (const prop of props) drawSprite(ctx, prop.name, prop.x, prop.y, prop.h, false)
  baked.set(key, canvas)
  return canvas
}

interface Aim {
  shown: number
  last: number
  still: number
  kick: number
}

const aimState = new Map<number, Aim>()
const puffAt = new Map<number, number>()
const bankOf = new Map<number, number>()
let aimLevel = ''

function bindActors(levelId: string) {
  if (aimLevel === levelId) return
  aimLevel = levelId
  aimState.clear()
  puffAt.clear()
  bankOf.clear()
}

function wrapAngle(d: number) {
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

function stepAim(id: number, target: number, dt: number, time: number): Aim {
  let state = aimState.get(id)
  if (!state) {
    state = { shown: target, last: target, still: 0, kick: 0 }
    aimState.set(id, state)
  }
  if (Math.abs(wrapAngle(target - state.last)) > 0.03) state.still = 0
  else state.still += dt
  state.last = target
  const goal = state.still > 0.4 ? target + Math.sin(time * 0.65 + id) * 0.42 : target
  const delta = wrapAngle(goal - state.shown)
  const step = Math.max(-2.6 * dt, Math.min(2.6 * dt, delta))
  state.shown += step
  state.kick = Math.max(0, state.kick - dt)
  return state
}

const pendingKicks: { x: number; y: number }[] = []
let frameMs = 12

function spawnBits(match: Match) {
  for (const event of match.events) {
    if (event.t === 'shoot') {
      pendingKicks.push({ x: event.x, y: event.y })
      const ox = Math.cos(event.angle)
      const oy = Math.sin(event.angle)
      const tipX = event.x + ox * 34
      const tipY = event.y - 28 + oy * 12
      if (event.kind === 'gatling') {
        bits.push({ kind: 'line', x: tipX, y: tipY, x2: tipX + ox * 16, y2: tipY + oy * 8, vx: 0, vy: 0, life: 0.05, max: 0.05, color: '#ffe080' })
      } else if (event.kind === 'frost') {
        bits.push({ kind: 'ring', x: tipX, y: tipY, vx: 0, vy: 0, life: 0.12, max: 0.12, color: '#d8f6ff', r: 10 })
      } else if (event.kind === 'sniper') {
        bits.push({ kind: 'line', x: tipX, y: tipY, x2: tipX + ox * 40, y2: tipY + oy * 16, vx: 0, vy: 0, life: 0.06, max: 0.06, color: '#fffaf0' })
      } else if (event.kind === 'flak') {
        for (let i = 0; i < 3; i++) {
          bits.push({ kind: 'spark', x: tipX, y: tipY, vx: ox * 40 + (i - 1) * 20, vy: oy * 20 - 10, life: 0.1, max: 0.1, color: '#ffe7a0' })
        }
      } else if (event.kind === 'sam' || event.kind === 'mortar') {
        bits.push({ kind: 'spark', x: tipX, y: tipY, vx: -ox * 12, vy: -18, life: 0.28, max: 0.28, color: 'rgba(90,90,90,0.7)' })
        bits.push({ kind: 'spark', x: tipX, y: tipY, vx: ox * 20, vy: oy * 10, life: 0.1, max: 0.1, color: '#ffb15a' })
      } else if (event.kind !== 'press' && event.kind !== 'banner') {
        bits.push({ kind: 'spark', x: tipX, y: tipY, vx: ox * 20, vy: oy * 8, life: 0.08, max: 0.08, color: '#fff6d0' })
      }
    } else if (event.t === 'hit') {
      const n = event.splash > 20 ? 8 : 3
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        bits.push({ kind: 'spark', x: event.x, y: event.y, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, life: 0.28, max: 0.28, color: event.kind === 'frost' ? '#d7f4ff' : '#ffd27a' })
      }
      if (event.splash > 0) {
        bits.push({ kind: 'ring', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.28, max: 0.28, color: event.kind === 'frost' ? '#bfefff' : '#ffb15a', r: event.splash })
        scorches.push({ x: event.x, y: event.y, r: Math.max(10, event.splash * 0.42), life: 7, max: 7, frost: event.kind === 'frost' })
        if (scorches.length > 24) scorches.shift()
      }
    } else if (event.t === 'tracer') {
      bits.push({ kind: 'line', x: event.x1, y: event.y1, x2: event.x2, y2: event.y2, vx: 0, vy: 0, life: 0.12, max: 0.12, color: '#fff6d8' })
    } else if (event.t === 'kill') {
      bits.push({ kind: 'ring', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.32, max: 0.32, color: '#ffb15a', r: 26 })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        bits.push({ kind: 'spark', x: event.x, y: event.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 - 20, life: 0.35, max: 0.35, color: i % 2 ? '#fff1c4' : '#e07030' })
      }
      scorches.push({ x: event.x, y: event.y, r: 18, life: 4.5, max: 4.5, frost: false })
      if (scorches.length > 24) scorches.shift()
      if (event.gold >= 8) bits.push({ kind: 'text', x: event.x, y: event.y - 10, vx: 0, vy: -28, life: 0.7, max: 0.7, text: `+${event.gold}`, color: '#ffe08a' })
    } else if (event.t === 'coin') {
      bits.push({ kind: 'text', x: event.x, y: event.y, vx: 0, vy: -24, life: 0.8, max: 0.8, text: `+${event.amount}`, color: '#ffe08a' })
    } else if (event.t === 'leak') {
      shake = Math.max(shake, 5)
    } else if (event.t === 'ability' && event.kind === 'bomb') {
      shake = Math.max(shake, 7)
    } else if (event.t === 'wave' && event.boss) {
      shake = Math.max(shake, 4)
    }
  }
}

function tickBits(dt: number) {
  for (const bit of bits) {
    bit.life -= dt
    bit.x += bit.vx * dt
    bit.y += bit.vy * dt
    bit.vy += bit.kind === 'spark' ? 20 * dt : 0
  }
  while (bits.length > (frameMs > 18 ? 40 : 90)) bits.shift()
  for (let i = bits.length - 1; i >= 0; i--) if (bits[i]!.life <= 0) bits.splice(i, 1)
  for (let i = scorches.length - 1; i >= 0; i--) {
    scorches[i]!.life -= dt
    if (scorches[i]!.life <= 0) scorches.splice(i, 1)
  }
  shake *= Math.max(0, 1 - dt * 6)
}

interface Frame {
  dpr: number
  viewW: number
  viewH: number
  scale: number
  ox: number
  oy: number
}

let playCam: Frame = { dpr: 1, viewW: WORLD.w, viewH: WORLD.h, scale: 1, ox: 0, oy: 0 }

function viewSize(ctx: Ctx) {
  const viewW = Math.max(1, ctx.canvas.clientWidth)
  const viewH = Math.max(1, ctx.canvas.clientHeight)
  const dpr = ctx.canvas.width / viewW
  return { dpr: Number.isFinite(dpr) && dpr > 0 ? dpr : 1, viewW, viewH }
}

function frameOf(ctx: Ctx): Frame {
  const { dpr, viewW, viewH } = viewSize(ctx)
  const scale = Math.min(viewW / WORLD.w, viewH / WORLD.h) || 1
  return { dpr, viewW, viewH, scale, ox: (viewW - WORLD.w * scale) / 2, oy: (viewH - WORLD.h * scale) / 2 }
}

function contentFrame(ctx: Ctx, match: Match, inset = { l: 0, r: 0, t: 0, b: 0 }): Frame {
  const full = viewSize(ctx)
  const dpr = full.dpr
  const viewW = Math.max(80, full.viewW - inset.l - inset.r)
  const viewH = Math.max(80, full.viewH - inset.t - inset.b)
  const worldAspect = WORLD.w / WORLD.h
  if (Math.abs(viewW / viewH - worldAspect) < 0.06) {
    const scale = Math.min(viewW / WORLD.w, viewH / WORLD.h) || 1
    return {
      dpr,
      viewW: full.viewW,
      viewH: full.viewH,
      scale,
      ox: (viewW - WORLD.w * scale) / 2 + inset.l,
      oy: (viewH - WORLD.h * scale) / 2 + inset.t,
    }
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of match.level.path.pts) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  for (const slot of match.level.slots) {
    minX = Math.min(minX, slot.x)
    minY = Math.min(minY, slot.y)
    maxX = Math.max(maxX, slot.x)
    maxY = Math.max(maxY, slot.y)
  }
  const padX = 90
  const padY = 70
  minX -= padX
  maxX += padX
  minY -= padY
  maxY += padY
  let bw = Math.max(120, maxX - minX)
  let bh = Math.max(120, maxY - minY)
  const viewAspect = viewW / viewH
  if (bw / bh < viewAspect) {
    const need = bh * viewAspect
    const extra = (need - bw) / 2
    minX -= extra
    maxX += extra
  } else {
    const need = bw / viewAspect
    const extra = (need - bh) / 2
    minY -= extra
    maxY += extra
  }
  if (minX < 0) {
    maxX -= minX
    minX = 0
  }
  if (maxX > WORLD.w) {
    minX -= maxX - WORLD.w
    maxX = WORLD.w
  }
  if (minY < 0) {
    maxY -= minY
    minY = 0
  }
  if (maxY > WORLD.h) {
    minY -= maxY - WORLD.h
    maxY = WORLD.h
  }
  minX = Math.max(0, minX)
  minY = Math.max(0, minY)
  bw = Math.max(1, maxX - minX)
  bh = Math.max(1, maxY - minY)
  const scale = Math.max(viewW / bw, viewH / bh) || 1
  return {
    dpr,
    viewW: full.viewW,
    viewH: full.viewH,
    scale,
    ox: (viewW - bw * scale) / 2 - minX * scale + inset.l,
    oy: (viewH - bh * scale) / 2 - minY * scale + inset.t,
  }
}

export function screenToWorld(canvas: HTMLCanvasElement, clientX: number, clientY: number): Vec {
  const rect = canvas.getBoundingClientRect()
  const cam = playCam
  return {
    x: (clientX - rect.left - cam.ox) / cam.scale,
    y: (clientY - rect.top - cam.oy) / cam.scale,
  }
}

function bleed(ctx: Ctx, source: CanvasImageSource, frame: Frame, sw: number, sh: number) {
  const destX = frame.ox
  const destY = frame.oy
  const destW = sw * frame.scale
  const destH = sh * frame.scale
  const strip = 10
  if (frame.ox > 0.5) {
    ctx.drawImage(source, 0, 0, strip, sh, 0, destY, destX + 1, destH)
    ctx.drawImage(source, sw - strip, 0, strip, sh, destX + destW - 1, destY, frame.viewW - destX - destW + 1, destH)
  }
  if (frame.oy > 0.5) {
    ctx.drawImage(source, 0, 0, sw, strip, destX, 0, destW, destY + 1)
    ctx.drawImage(source, 0, sh - strip, sw, strip, destX, destY + destH - 1, destW, frame.viewH - destY - destH + 1)
  }
  if (frame.ox > 0.5 && frame.oy > 0.5) {
    ctx.drawImage(source, 0, 0, strip, strip, 0, 0, destX + 1, destY + 1)
    ctx.drawImage(source, sw - strip, 0, strip, strip, destX + destW - 1, 0, frame.viewW - destX - destW + 1, destY + 1)
    ctx.drawImage(source, 0, sh - strip, strip, strip, 0, destY + destH - 1, destX + 1, frame.viewH - destY - destH + 1)
    ctx.drawImage(source, sw - strip, sh - strip, strip, strip, destX + destW - 1, destY + destH - 1, frame.viewW - destX - destW + 1, frame.viewH - destY - destH + 1)
  }
  ctx.drawImage(source, destX, destY, destW, destH)
}

const sceneBuf = document.createElement('canvas')
sceneBuf.width = WORLD.w
sceneBuf.height = WORLD.h

function presentScene(ctx: Ctx, scene: SceneId, time: number, draw?: (ctx: Ctx) => void) {
  const buffer = sceneBuf.getContext('2d')
  if (!buffer) return
  buffer.setTransform(1, 0, 0, 1, 0, 0)
  paintScene(buffer, scene, time)
  draw?.(buffer)
  const frame = frameOf(ctx)
  ctx.save()
  ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0)
  bleed(ctx, sceneBuf, frame, WORLD.w, WORLD.h)
  ctx.restore()
}

export interface PlayView {
  match: Match
  hover: Vec | null
  placing: TowerId | null
  selected: number | null
  arming: AbilityId | null
  paused: boolean
  time: number
  simDt: number
}

export function renderPlay(ctx: Ctx, view: PlayView) {
  const t0 = performance.now()
  const { match } = view
  bindActors(match.level.id === 'skirmish' ? match.level.name : match.level.id)
  spawnBits(match)
  tickBits(view.paused ? 0 : view.simDt)
  const compact = document.documentElement.classList.contains('compact')
  const frame = contentFrame(ctx, match, compact ? { l: 72, r: 78, t: 48, b: 12 } : { l: 12, r: 88, t: 8, b: 8 })
  playCam = frame
  const jx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  const jy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  ctx.save()
  ctx.setTransform(frame.dpr, 0, 0, frame.dpr, frame.dpr * jx, frame.dpr * jy)
  const field = fieldBase(match.level.biome, match.level.id)
  ctx.fillStyle = field
  ctx.fillRect(-20, -20, frame.viewW + 40, frame.viewH + 40)
  const cover = terrainPattern('tex-grass')
  if (cover) {
    ctx.fillStyle = cover
    ctx.fillRect(-20, -20, frame.viewW + 40, frame.viewH + 40)
  } else paintGrassCover(ctx, frame.viewW, frame.viewH, match.level.biome, match.level.id)
  ctx.setTransform(
    frame.dpr * frame.scale,
    0,
    0,
    frame.dpr * frame.scale,
    frame.dpr * (frame.ox + jx),
    frame.dpr * (frame.oy + jy),
  )
  ctx.drawImage(bake(match), 0, 0)
  ctx.save()
  ctx.globalAlpha = 0.14
  ctx.fillStyle = '#f4f7fb'
  for (let i = 0; i < 4; i++) {
    const x = ((view.time * 14 + i * 340) % (WORLD.w + 240)) - 120
    const y = 50 + (i % 3) * 36
    ctx.beginPath()
    ctx.ellipse(x, y, 78, 18, 0, 0, Math.PI * 2)
    ctx.ellipse(x + 30, y + 4, 48, 14, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  for (const scorch of scorches) {
    const a = Math.max(0, scorch.life / scorch.max)
    ctx.fillStyle = scorch.frost ? `rgba(190, 230, 255, ${0.28 * a})` : `rgba(50, 36, 22, ${0.4 * a})`
    ctx.beginPath()
    ctx.ellipse(scorch.x, scorch.y, scorch.r, scorch.r * 0.62, 0.4, 0, Math.PI * 2)
    ctx.fill()
  }

  if (match.level.biome === 'creek') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 2
    const shift = (view.time * 24) % 80
    for (let x = -40 + shift; x < WORLD.w; x += 80) {
      const [top, bot] = riverAt(x)
      ctx.beginPath()
      ctx.moveTo(x, (top + bot) / 2)
      ctx.lineTo(x + 20, (top + bot) / 2)
      ctx.stroke()
    }
  }
  if (match.level.biome === 'night') {
    ctx.fillStyle = 'rgba(210, 255, 170, 0.8)'
    for (let i = 0; i < 14; i++) {
      const x = (i * 97 + view.time * (8 + (i % 4))) % 1280
      const y = 90 + ((i * 53) % 560) + Math.sin(view.time * 2 + i) * 6
      ctx.globalAlpha = 0.35 + Math.sin(view.time * 3 + i) * 0.3
      ctx.beginPath()
      ctx.arc(x, y, 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  const pulse = 0.5 + Math.sin(view.time * 3) * 0.5
  const occupied = new Set(match.towers.map((t) => t.slot))
  const afford = view.placing ? match.gold >= (TOWERS[view.placing]?.cost ?? 0) : true
  if (view.placing) for (let i = 0; i < match.level.slots.length; i++) {
    if (occupied.has(i)) continue
    const slot = match.level.slots[i]!
    const near = view.hover ? (view.hover.x - slot.x) ** 2 + (view.hover.y - slot.y) ** 2 < 56 * 56 : false
    const mode = !view.placing ? (near ? 'hot' : 'idle') : !afford ? 'no' : near ? 'hot' : 'go'
    drawPad(ctx, slot.x, slot.y, mode, pulse)
  }

  for (const trap of match.traps) {
    ctx.beginPath()
    ctx.arc(trap.x, trap.y, trap.r * (0.92 + (trap.life / trap.max) * 0.08), 0, Math.PI * 2)
    ctx.fillStyle = `rgba(186, 214, 96, ${0.28 + (trap.life / trap.max) * 0.2})`
    ctx.fill()
    ctx.strokeStyle = 'rgba(90, 120, 40, 0.7)'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  const showRange = rangeCircle(view)
  if (showRange) {
    ctx.beginPath()
    ctx.arc(showRange.x, showRange.y, showRange.r, 0, Math.PI * 2)
    ctx.fillStyle = showRange.bad ? 'rgba(220,70,60,0.12)' : showRange.aura ? 'rgba(120,210,140,0.14)' : 'rgba(240,180,40,0.16)'
    ctx.fill()
    ctx.strokeStyle = showRange.bad ? '#ff8d84' : showRange.aura ? '#b6f0c4' : '#f0b429'
    ctx.lineWidth = 3
    ctx.setLineDash([7, 6])
    ctx.stroke()
    ctx.setLineDash([])
  }

  const unitSprite: Record<string, SpriteName> = {
    scout: 'scout', runner: 'scout', swarm: 'scout', armor: 'armor', healer: 'healer',
    shield: 'shield', walker: 'walker', heavy: 'heavy', flyer: 'flyer', jet: 'jet',
    bomber: 'bomber', gyro: 'gyro', balloon: 'balloon', boss1: 'boss1', boss2: 'boss2',
    boss3: 'boss3', boss4: 'heavy', boss5: 'boss1',
  }
  type Stamp = { y: number; draw: () => void }
  const stamps: Stamp[] = []
  for (const enemy of match.enemies) {
    const name = unitSprite[enemy.kind] ?? 'scout'
    const boss = enemy.kind.startsWith('boss')
    const phone = frame.viewH <= 560 ? 1.15 : 1
    const h = (boss ? 96 : enemy.flying ? 58 : 52) * phone
    const mech = name === 'walker' || name === 'heavy' || name === 'boss1' || name === 'boss2'
    const wobble = Math.sin(view.time * (mech ? 7 : 12) + enemy.id)
    const bob = enemy.flying ? wobble * 3.5 : wobble * (mech ? 2 : 1.5)
    const lift = enemy.flying ? 26 + bob : -bob
    const flip = Math.cos(enemy.angle) > 0
    const prev = bankOf.get(enemy.id) ?? enemy.angle
    const bank = Math.max(-0.4, Math.min(0.4, wrapAngle(enemy.angle - prev) * 6))
    bankOf.set(enemy.id, enemy.angle)
    stamps.push({
      y: enemy.y,
      draw: () => {
        if (enemy.flying) {
          const nx = Math.cos(enemy.angle + Math.PI / 2)
          const ny = Math.sin(enemy.angle + Math.PI / 2)
          ctx.fillStyle = 'rgba(40, 30, 16, 0.16)'
          ctx.beginPath()
          ctx.ellipse(enemy.x - nx * enemy.lane + 8, enemy.y - ny * enemy.lane + 12, 12, 4.5, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.save()
        ctx.translate(enemy.x, enemy.y - lift)
        if (mech) ctx.rotate(wobble * 0.1)
        if (enemy.flying) ctx.rotate(bank)
        if (!enemy.flying) {
          ctx.fillStyle = 'rgba(50, 36, 16, 0.28)'
          ctx.beginPath()
          ctx.ellipse(4, 3, h * 0.28, 5, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.scale(enemy.flying ? 1 - Math.abs(bank) * 0.25 : 1, 1 + wobble * (mech ? 0.04 : 0.02))
        drawSprite(ctx, name, 0, 0, h, flip, true)
        ctx.restore()
        if (name === 'gyro' || name === 'jet') {
          ctx.save()
          ctx.translate(enemy.x, enemy.y - lift - h * 0.78)
          ctx.scale(1, 0.32)
          ctx.rotate(view.time * 20)
          ctx.fillStyle = 'rgba(20,20,20,0.28)'
          ctx.beginPath()
          ctx.arc(0, 0, h * 0.42, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
        if (name === 'flyer' || name === 'bomber') {
          const nose = flip ? h * 0.46 : -h * 0.46
          ctx.save()
          ctx.translate(enemy.x + nose, enemy.y - lift - h * 0.42)
          ctx.rotate(view.time * 28)
          ctx.globalAlpha = 0.65
          ctx.strokeStyle = '#2a241c'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(-9, 0)
          ctx.lineTo(9, 0)
          ctx.moveTo(0, -9)
          ctx.lineTo(0, 9)
          ctx.stroke()
          ctx.restore()
        }
        if (frameMs < 20 && view.time - (puffAt.get(enemy.id) ?? -1) > 0.55 && bits.length < 48) {
          puffAt.set(enemy.id, view.time)
          const back = -Math.cos(enemy.angle)
          const by = -Math.sin(enemy.angle)
          const hurt = enemy.hp < enemy.maxHp * 0.3
          bits.push({
            kind: 'spark',
            x: enemy.x + back * 16,
            y: enemy.y - (enemy.flying ? lift : 8),
            vx: back * 14,
            vy: -10,
            life: hurt ? 0.5 : 0.28,
            max: hurt ? 0.5 : 0.28,
            color: hurt ? 'rgba(70,70,70,0.65)' : 'rgba(150,120,80,0.45)',
          })
        }
        if (enemy.hitFlash > 0.06) {
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, enemy.hitFlash * 6)})`
          ctx.beginPath()
          ctx.ellipse(enemy.x, enemy.y - lift - h * 0.45, h * 0.28, h * 0.32, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
        if (enemy.hp < enemy.maxHp || enemy.shield < enemy.maxShield) {
          const bw = boss ? 36 : 24
          const by = enemy.y - lift - h - 6
          ctx.fillStyle = 'rgba(0,0,0,0.45)'
          ctx.fillRect(enemy.x - bw / 2, by, bw, 4)
          ctx.fillStyle = '#e23b4a'
          ctx.fillRect(enemy.x - bw / 2, by, bw * Math.max(0, enemy.hp / enemy.maxHp), 4)
        }
      },
    })
  }
  const phone = frame.viewH <= 560 ? 1.15 : 1
  for (const kick of pendingKicks) {
    let best: Aim | null = null
    let bestD = 36 * 36
    for (const tower of match.towers) {
      const d = (tower.x - kick.x) ** 2 + (tower.y - kick.y) ** 2
      if (d < bestD) {
        bestD = d
        best = stepAim(tower.id, tower.angle, 0, view.time)
      }
    }
    if (best) best.kick = 0.12
  }
  pendingKicks.length = 0
  for (const tower of match.towers) {
    const aim = stepAim(tower.id, tower.angle, view.simDt || 0, view.time)
    stamps.push({
      y: tower.y,
      draw: () => {
        const h = 74 * phone
        const kick = (aim.kick / 0.12) * 4
        const ox = -Math.cos(aim.shown) * kick
        const oy = -Math.sin(aim.shown) * kick * 0.35
        if (tower.tier > 0) {
          ctx.fillStyle = tower.tier === 2 ? 'rgba(240, 200, 80, 0.45)' : 'rgba(120, 190, 255, 0.35)'
          ctx.beginPath()
          ctx.ellipse(tower.x, tower.y + 2, 22, 8, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        if (view.selected === tower.id) {
          ctx.strokeStyle = '#ffe7a8'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.ellipse(tower.x, tower.y, 26, 10, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        const flip = Math.cos(aim.shown) < 0
        drawSprite(ctx, tower.kind, tower.x + ox, tower.y + oy, h, flip)
        if (tower.kind !== 'press' && tower.kind !== 'banner' && tower.kind !== 'frost') {
          ctx.save()
          ctx.translate(tower.x + ox, tower.y - h * 0.48 + oy)
          ctx.rotate(aim.shown)
          ctx.fillStyle = tower.kind === 'gatling' ? '#2a241c' : tower.kind === 'flak' ? '#3a4034' : '#4a3a2c'
          const barrels = tower.kind === 'flak' ? 2 : tower.kind === 'gatling' ? 3 : 1
          for (let i = 0; i < barrels; i++) {
            ctx.fillRect(4, (i - (barrels - 1) / 2) * 3.2 - 1.4, 16 + tower.tier * 2, 2.6)
          }
          ctx.restore()
        }
        if (aim.kick > 0.02 && tower.kind !== 'press' && tower.kind !== 'banner') {
          const tipX = tower.x + Math.cos(aim.shown) * (30 + tower.tier * 2)
          const tipY = tower.y - h * 0.48 + Math.sin(aim.shown) * 8
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.fillStyle = tower.kind === 'frost' ? '#c8f4ff' : tower.kind === 'sniper' ? '#fffaf0' : '#ffe9a0'
          ctx.beginPath()
          ctx.arc(tipX, tipY, tower.kind === 'gatling' ? 3 : 6, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
        for (let i = 0; i <= tower.tier; i++) {
          ctx.fillStyle = '#f0d36a'
          ctx.beginPath()
          ctx.arc(tower.x - 8 + i * 8, tower.y - h - 4, 2.4, 0, Math.PI * 2)
          ctx.fill()
        }
      },
    })
  }
  if (view.placing && view.hover) {
    const slotIndex = nearestSlotIndex(match, view.hover)
    const slot = slotIndex == null ? null : match.level.slots[slotIndex]
    const at = slot ?? view.hover
    stamps.push({
      y: at.y,
      draw: () => {
        ctx.save()
        ctx.globalAlpha = 0.6
        drawSprite(ctx, view.placing!, at.x, at.y, 74, false)
        ctx.restore()
      },
    })
  }
  stamps.sort((a, b) => a.y - b.y)
  for (const stamp of stamps) stamp.draw()
  const ordered: never[] = []
  void ordered

  for (const shot of match.shots) {
    if (shot.mortar) {
      const arc = Math.sin(Math.min(1, shot.t) * Math.PI) * 18
      ctx.fillStyle = 'rgba(0,0,0,0.2)'
      ctx.beginPath()
      ctx.ellipse(shot.x, shot.y + 8, 5, 2.5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#f2c14a'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y - arc, 5, 0, Math.PI * 2)
      ctx.fill()
    } else if (shot.kind === 'frost') {
      ctx.fillStyle = '#e7f7ff'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 4.5, 0, Math.PI * 2)
      ctx.fill()
    } else if (shot.kind === 'sam') {
      ctx.fillStyle = 'rgba(80,80,80,0.35)'
      ctx.beginPath()
      ctx.arc(shot.originX + (shot.x - shot.originX) * 0.7, shot.originY + (shot.y - shot.originY) * 0.7, 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#f4f4f4'
      ctx.save()
      ctx.translate(shot.x, shot.y)
      ctx.rotate(Math.atan2(shot.y - shot.originY, shot.x - shot.originX))
      ctx.fillRect(-6, -1.6, 10, 3.2)
      ctx.fillStyle = '#e07a3a'
      ctx.beginPath()
      ctx.moveTo(-6, -2)
      ctx.lineTo(-11, 0)
      ctx.lineTo(-6, 2)
      ctx.fill()
      ctx.restore()
    } else if (shot.kind === 'flak') {
      ctx.fillStyle = '#2c3428'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 3.4, 0, Math.PI * 2)
      ctx.fill()
    } else if (shot.kind === 'gatling') {
      ctx.strokeStyle = '#ffb15a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(shot.x, shot.y)
      ctx.lineTo(shot.x - (shot.x - shot.originX) * 0.04, shot.y - (shot.y - shot.originY) * 0.04)
      ctx.stroke()
    } else if (shot.kind === 'crumb') {
      ctx.fillStyle = '#e0b15a'
      ctx.beginPath()
      ctx.ellipse(shot.x, shot.y, 5, 3.2, Math.atan2(shot.y - shot.originY, shot.x - shot.originX), 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillStyle = '#ffe08a'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 4.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const start = pointAt(match.level.path, 16)
  ctx.save()
  ctx.translate(start.x, start.y)
  ctx.rotate(start.angle)
  drawWarFlag(ctx, view.time)
  ctx.restore()
  const end = pointAt(match.level.path, Math.max(0, match.level.path.total - 28))
  ctx.save()
  ctx.translate(end.x, end.y)
  ctx.rotate(end.angle)
  drawCheeseDoor(ctx, match.doorFlash)
  ctx.restore()

  for (const bit of bits) {
    const a = Math.max(0, bit.life / bit.max)
    ctx.globalAlpha = a
    if (bit.kind === 'text' && bit.text) {
      ctx.fillStyle = bit.color
      ctx.font = '700 16px Fredoka, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(bit.text, bit.x, bit.y)
    } else if (bit.kind === 'spark') {
      ctx.fillStyle = bit.color
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, 2.4, 0, Math.PI * 2)
      ctx.fill()
    } else if (bit.kind === 'ring') {
      ctx.strokeStyle = bit.color
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, (bit.r ?? 20) * (1.05 - a), 0, Math.PI * 2)
      ctx.stroke()
    } else if (bit.kind === 'line') {
      ctx.strokeStyle = bit.color
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(bit.x, bit.y)
      ctx.lineTo(bit.x2 ?? bit.x, bit.y2 ?? bit.y)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  if (match.phase === 'lost') {
    ctx.fillStyle = 'rgba(80, 10, 16, 0.28)'
    ctx.fillRect(0, 0, WORLD.w, WORLD.h)
  }
  ctx.restore()
  frameMs = frameMs * 0.82 + (performance.now() - t0) * 0.18
}

function midpointSlot(match: Match): Vec | null {
  if (!match.level.slots.length) return null
  const mid = pointAt(match.level.path, match.level.path.total * 0.45)
  let best = match.level.slots[0]!
  let bestD = Infinity
  for (const slot of match.level.slots) {
    if (match.towers.some((tower) => tower.slot === match.level.slots.indexOf(slot))) continue
    const d = (slot.x - mid.x) ** 2 + (slot.y - mid.y) ** 2
    if (d < bestD) {
      best = slot
      bestD = d
    }
  }
  return best
}

function nearestSlotIndex(match: Match, p: Vec): number | null {
  let best = -1
  let bestD = 56 * 56
  match.level.slots.forEach((slot, index) => {
    const d = (slot.x - p.x) ** 2 + (slot.y - p.y) ** 2
    if (d < bestD) {
      bestD = d
      best = index
    }
  })
  return best >= 0 ? best : null
}

function rangeCircle(view: PlayView): { x: number; y: number; r: number; bad: boolean; aura: boolean } | null {
  const { match, placing, selected, hover } = view
  if (placing) {
    const aim = hover ?? midpointSlot(match)
    if (!aim) return null
    const def = TOWERS[placing]
    if (def.tiers[0].range <= 0 && placing !== 'banner') return null
    const slotIndex = nearestSlotIndex(match, aim)
    const slot = slotIndex == null ? null : match.level.slots[slotIndex]!
    const blocked = slotIndex != null && match.towers.some((t) => t.slot === slotIndex)
    const at = slot ?? aim
    return {
      x: at.x,
      y: at.y,
      r: Math.max(36, def.tiers[0].range),
      bad: match.gold < def.cost || blocked,
      aura: placing === 'banner',
    }
  }
  if (selected != null) {
    const tower = match.towers.find((t) => t.id === selected)
    if (!tower) return null
    const stats = towerStats(match, tower)
    if (stats.range <= 0) return null
    return { x: tower.x, y: tower.y, r: stats.range, bad: false, aura: tower.kind === 'banner' }
  }
  return null
}

export function renderScene(ctx: Ctx, scene: SceneId, time: number, cue?: Cue) {
  presentScene(ctx, scene, time, (buffer) => {
    if (!cue) return
    if (cue.left) drawActor(buffer, cue.left.id, cue.left.emote, 250, 500, cue.left.id === 'pip' ? 1.05 : 1.2, false, time)
    if (cue.right) drawActor(buffer, cue.right.id, cue.right.emote, 1040, 500, cue.right.id === 'purr' ? 1.28 : 1.15, true, time)
  })
}

export function renderTitle(ctx: Ctx, time: number) {
  presentScene(ctx, 'village', time, (buffer) => {
    buffer.fillStyle = '#c62828'
    for (let i = 0; i < 6; i++) {
      const x = 1088 + i * 22 + Math.sin(time + i) * 1.5
      const y = 455 + (i % 2) * 5
      buffer.fillRect(x, y, 3, 14)
      buffer.beginPath()
      buffer.moveTo(x, y)
      buffer.lineTo(x + 9, y + 4)
      buffer.lineTo(x, y + 8)
      buffer.fill()
    }
    drawActor(buffer, 'brie', 'shout', 860, 520, 1.45, false, time)
    drawActor(buffer, 'pip', 'worry', 700, 545, 1.05, false, time + 1)
  })
}

export function renderBackdrop(ctx: Ctx, scene: SceneId, time: number) {
  presentScene(ctx, scene, time)
}

export function paintThumb(canvas: HTMLCanvasElement, levelId: string, source: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  void levelId
}

export function mapCanvas(match: Match): HTMLCanvasElement {
  return bake(match)
}

export function enemyLabel(kind: EnemyId): string {
  return ENEMIES[kind].short
}

export { bossAlive }
