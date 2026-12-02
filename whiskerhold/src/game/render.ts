import { ENEMIES, TOWERS } from './content'
import { drawCheeseDoor, drawWarFlag } from './draw'
import { bossAlive, createMatch, placeBlock, towerStats } from './engine'
import { pointAt, WORLD, type Vec } from './geom'
import { drawEnemy, drawTowerBase, drawTurret, drawUnit, enemySize, muzzleReach, turretSpins } from './vehicles'
import { fieldBase, paintField } from './terrain'
import type { AbilityId, Cue, EnemyId, Match, SceneId, TowerId } from './types'

type Ctx = CanvasRenderingContext2D

interface Bit {
  kind: 'text' | 'spark' | 'ring' | 'line' | 'puff' | 'flash' | 'smoke'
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
const shotPrev = new Map<number, { x: number; y: number }>()

function streak(ctx: Ctx, x: number, y: number, cx: number, cy: number, len: number, width: number, color: string) {
  const g = ctx.createLinearGradient(x, y, x - cx * len, y - cy * len)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(255,220,150,0)')
  ctx.strokeStyle = g
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x - cx * len, y - cy * len)
  ctx.stroke()
  ctx.lineCap = 'butt'
}
const scorches: { x: number; y: number; r: number; life: number; max: number; frost: boolean }[] = []
let shake = 0
/** Phone layouts draw units 1.5x; updated each frame. */
let towerScaleNow = 1.3
const TOWER_SCALE = 1.3
const ENEMY_SCALE = 1.25
const BOSS_SCALE = 1.15

const baked = new Map<string, HTMLCanvasElement>()

function riverAt(x: number): [number, number] {
  const w = Math.sin(x * 0.008) * 14 + Math.sin(x * 0.019) * 7
  return [324 + w, 446 + w]
}

function bake(match: Match, scale = 1): HTMLCanvasElement {
  const px = Math.max(1, Math.min(2, Math.round(scale * 4) / 4))
  const id = match.level.id === 'skirmish' ? match.level.name : match.level.id
  const key = `${id}@${px}`
  for (const old of baked.keys()) {
    if (old.startsWith(`${id}@`) && old !== key) baked.delete(old)
  }
  const hit = baked.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(WORLD.w * px)
  canvas.height = Math.round(WORLD.h * px)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.setTransform(px, 0, 0, px, 0, 0)
  paintField(ctx, match)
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
      const tower = match.towers.find((t) => Math.abs(t.x - event.x) < 1 && Math.abs(t.y - event.y) < 1)
      const reach = muzzleReach(event.kind, tower?.tier ?? 0) * towerScaleNow
      const tipX = event.x + ox * reach
      const tipY = event.y + oy * reach
      if (event.kind === 'frost') {
        bits.push({ kind: 'flash', x: tipX, y: tipY, vx: 0, vy: 0, life: 0.14, max: 0.14, color: '200,240,255', r: 9 })
      } else if (event.kind === 'sam' || event.kind === 'mortar') {
        bits.push({ kind: 'flash', x: tipX, y: tipY, vx: 0, vy: 0, life: 0.1, max: 0.1, color: '255,200,120', r: 10 })
        for (let i = 0; i < 2; i++) {
          bits.push({ kind: 'smoke', x: tipX - ox * 6, y: tipY - oy * 6, vx: -ox * 10 + (Math.random() - 0.5) * 10, vy: -oy * 10 - 6, life: 0.9, max: 0.9, color: '190,182,165', r: 6 })
        }
      } else if (event.kind !== 'press' && event.kind !== 'banner') {
        const big = event.kind === 'crumb' || event.kind === 'sniper'
        bits.push({ kind: 'flash', x: tipX, y: tipY, vx: ox, vy: oy, life: big ? 0.08 : 0.05, max: big ? 0.08 : 0.05, color: '255,226,150', r: big ? 11 : 6 })
        if (big) bits.push({ kind: 'smoke', x: tipX, y: tipY, vx: ox * 14, vy: oy * 14 - 4, life: 0.6, max: 0.6, color: '200,190,170', r: 4 })
      }
    } else if (event.t === 'hit') {
      const frost = event.kind === 'frost'
      if (event.splash > 0) {
        bits.push({ kind: 'flash', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.18, max: 0.18, color: frost ? '210,245,255' : '255,190,100', r: event.splash * 0.9 })
        bits.push({ kind: 'ring', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.3, max: 0.3, color: frost ? 'rgba(200,240,255,0.8)' : 'rgba(255,230,190,0.55)', r: event.splash })
        if (!frost) {
          for (let i = 0; i < 3; i++) {
            const a = Math.random() * Math.PI * 2
            bits.push({ kind: 'smoke', x: event.x + Math.cos(a) * 6, y: event.y + Math.sin(a) * 6, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12 - 10, life: 1.1, max: 1.1, color: '92,84,72', r: 8 })
          }
        }
        scorches.push({ x: event.x, y: event.y, r: Math.max(10, event.splash * 0.42), life: 7, max: 7, frost })
        if (scorches.length > 24) scorches.shift()
      } else {
        bits.push({ kind: 'flash', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.07, max: 0.07, color: frost ? '210,245,255' : '255,235,180', r: 5 })
      }
      const n = event.splash > 20 ? 6 : 2
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const v = 40 + Math.random() * 50
        bits.push({ kind: 'spark', x: event.x, y: event.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.22, max: 0.22, color: frost ? '#e4f8ff' : '#ffd890' })
      }
    } else if (event.t === 'tracer') {
      bits.push({ kind: 'line', x: event.x1, y: event.y1, x2: event.x2, y2: event.y2, vx: 0, vy: 0, life: 0.1, max: 0.1, color: '#fff3d0' })
    } else if (event.t === 'kill') {
      bits.push({ kind: 'flash', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.26, max: 0.26, color: '255,170,80', r: 30 })
      bits.push({ kind: 'ring', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.32, max: 0.32, color: 'rgba(255,225,180,0.5)', r: 30 })
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2
        bits.push({ kind: 'smoke', x: event.x + Math.cos(a) * 5, y: event.y + Math.sin(a) * 5, vx: Math.cos(a) * 14, vy: Math.sin(a) * 8 - 16, life: 1.4, max: 1.4, color: i % 2 ? '70,64,56' : '104,96,84', r: 9 })
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4
        const v = 60 + Math.random() * 60
        bits.push({ kind: 'spark', x: event.x, y: event.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.4, max: 0.4, color: i % 2 ? '#fff1c4' : '#ff9a40' })
      }
      scorches.push({ x: event.x, y: event.y, r: 18, life: 6, max: 6, frost: false })
      if (scorches.length > 24) scorches.shift()
      if (event.gold >= 8) bits.push({ kind: 'text', x: event.x, y: event.y - 10, vx: 0, vy: -28, life: 0.8, max: 0.8, text: `+${event.gold}`, color: '#ffe08a' })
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
    if (bit.kind === 'spark') {
      bit.vx *= 1 - dt * 3
      bit.vy *= 1 - dt * 3
    } else if (bit.kind === 'smoke') {
      bit.vx *= 1 - dt * 1.5
      bit.vy = bit.vy * (1 - dt * 1.5) - 4 * dt
      bit.r = (bit.r ?? 6) + dt * 9
    }
  }
  while (bits.length > (frameMs > 18 ? 60 : 140)) bits.shift()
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
  for (const point of match.level.path.pts.concat(match.level.air.pts)) {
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

export function worldToScreen(canvas: HTMLCanvasElement, x: number, y: number): Vec {
  const rect = canvas.getBoundingClientRect()
  const cam = playCam
  return {
    x: rect.left + cam.ox + x * cam.scale,
    y: rect.top + cam.oy + y * cam.scale,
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
  const narrow = compact && (document.getElementById('frame')?.clientWidth ?? 999) <= 420
  const tray = document.getElementById('tray')
  const bar = document.getElementById('play-bar')
  let bottom = compact ? 76 : 90
  if (tray && bar) {
    const trayH = tray.getBoundingClientRect().height
    if (trayH > 20) {
      const pad = parseFloat(getComputedStyle(bar).paddingBottom) || 0
      bottom = Math.ceil(trayH + pad + 4)
    }
  }
  const frame = contentFrame(
    ctx,
    match,
    compact ? { l: 8, r: 10, t: narrow ? 88 : 48, b: bottom } : { l: 12, r: 14, t: 8, b: bottom },
  )
  playCam = frame
  const jx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  const jy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  ctx.save()
  ctx.setTransform(frame.dpr, 0, 0, frame.dpr, frame.dpr * jx, frame.dpr * jy)
  const field = fieldBase(match.level.biome, match.level.id)
  ctx.fillStyle = field
  ctx.fillRect(0, 0, frame.viewW, frame.viewH)
  ctx.setTransform(
    frame.dpr * frame.scale,
    0,
    0,
    frame.dpr * frame.scale,
    frame.dpr * (frame.ox + jx),
    frame.dpr * (frame.oy + jy),
  )
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(bake(match, frame.dpr), 0, 0, WORLD.w, WORLD.h)
  ctx.save()
  for (let i = 0; i < 4; i++) {
    const x = ((view.time * 12 + i * 380) % (WORLD.w + 520)) - 260
    const y = 40 + i * 170
    ctx.fillStyle = 'rgba(60, 48, 28, 0.07)'
    ctx.beginPath()
    ctx.ellipse(x, y, 200, 46, 0.15, 0, Math.PI * 2)
    ctx.ellipse(x + 70, y + 8, 120, 32, -0.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(90, 74, 48, 0.35)'
  for (let i = 0; i < 18; i++) {
    const x = ((view.time * (8 + (i % 5)) + i * 90) % (WORLD.w + 40)) - 20
    const y = 30 + ((i * 97) % (WORLD.h - 60)) + Math.sin(view.time * 0.6 + i) * 6
    ctx.fillRect(x, y, 1.4, 1.4)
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

  type Stamp = { y: number; draw: () => void }
  const stamps: Stamp[] = []
  const phone = frame.viewH <= 560 ? 1.5 : 1
  for (const enemy of match.enemies) {
    const boss = enemy.kind.startsWith('boss')
    const scale = (boss ? BOSS_SCALE : ENEMY_SCALE) * (phone > 1 ? 1.2 : 1)
    const half = enemySize(enemy.kind) * scale
    const heavy = enemy.kind === 'walker' || enemy.kind === 'heavy' || boss
    const wobble = Math.sin(view.time * (heavy ? 7 : 12) + enemy.id)
    const bob = enemy.flying ? wobble * 1.6 : wobble * 0.35
    const lift = enemy.flying ? 6 : 0
    const prev = bankOf.get(enemy.id) ?? enemy.angle
    const bank = Math.max(-0.4, Math.min(0.4, wrapAngle(enemy.angle - prev) * 6))
    bankOf.set(enemy.id, enemy.angle)
    stamps.push({
      y: enemy.y + (enemy.flying ? 1e4 : 0),
      draw: () => {
        const turn = enemy.angle + (enemy.flying ? bank : 0)
        ctx.save()
        ctx.translate(enemy.x, enemy.y - lift + bob)
        ctx.rotate(turn)
        drawEnemy(ctx, enemy.kind, view.time + enemy.id, scale, turn, enemy.hitFlash * 6, lift)
        ctx.restore()
        if (enemy.maxShield > 0 && enemy.shield > 0) {
          const a = 0.25 + 0.5 * (enemy.shield / enemy.maxShield)
          const g = ctx.createRadialGradient(enemy.x, enemy.y, half * 0.6, enemy.x, enemy.y, half * 1.2)
          g.addColorStop(0, 'rgba(120,220,255,0)')
          g.addColorStop(1, `rgba(150,230,255,${a * 0.5})`)
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(enemy.x, enemy.y, half * 1.2, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = `rgba(190,240,255,${a})`
          ctx.lineWidth = 1.2
          ctx.stroke()
        }
        if (enemy.heal > 0) {
          const p = ((view.time + enemy.id * 0.37) % enemy.healEvery) / enemy.healEvery
          ctx.strokeStyle = `rgba(120,230,150,${0.35 * (1 - p)})`
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(enemy.x, enemy.y, enemy.healRadius * p, 0, Math.PI * 2)
          ctx.stroke()
        }
        if (frameMs < 20 && !enemy.flying && view.time - (puffAt.get(enemy.id) ?? -1) > 0.45 && bits.length < 90) {
          puffAt.set(enemy.id, view.time)
          const back = -Math.cos(enemy.angle)
          const by = -Math.sin(enemy.angle)
          const hurt = enemy.hp < enemy.maxHp * 0.35
          bits.push({
            kind: 'smoke',
            x: enemy.x + back * half * 0.9,
            y: enemy.y + by * half * 0.9,
            vx: back * 8,
            vy: by * 8 - (hurt ? 8 : 2),
            life: hurt ? 1.1 : 0.7,
            max: hurt ? 1.1 : 0.7,
            color: hurt ? '58,54,50' : '176,152,112',
            r: hurt ? 5 : 4,
          })
        }
        if (enemy.hp < enemy.maxHp || enemy.shield < enemy.maxShield) {
          const bw = boss ? 44 : Math.max(22, half * 1.3)
          const bx = enemy.x - bw / 2
          const barY = enemy.y - lift - half - 9
          ctx.fillStyle = 'rgba(12,10,8,0.72)'
          ctx.beginPath()
          ctx.roundRect(bx - 1, barY - 1, bw + 2, 5, 2)
          ctx.fill()
          const f = Math.max(0, enemy.hp / enemy.maxHp)
          ctx.fillStyle = f > 0.6 ? '#8fd16a' : f > 0.3 ? '#f0c53c' : '#e8513f'
          ctx.fillRect(bx, barY, bw * f, 3)
          if (enemy.maxShield > 0) {
            ctx.fillStyle = '#8fdcf2'
            ctx.fillRect(bx, barY - 2.5, bw * Math.max(0, enemy.shield / enemy.maxShield), 1.6)
          }
        }
      },
    })
  }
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
  const tScale = TOWER_SCALE * (phone > 1 ? 1.25 : 1)
  towerScaleNow = tScale
  for (const tower of match.towers) {
    const aim = stepAim(tower.id, tower.angle, view.simDt || 0, view.time)
    stamps.push({
      y: tower.y,
      draw: () => {
        if (view.selected === tower.id) {
          ctx.strokeStyle = 'rgba(255,236,170,0.9)'
          ctx.lineWidth = 2
          ctx.setLineDash([5, 4])
          ctx.lineDashOffset = -view.time * 12
          ctx.beginPath()
          ctx.arc(tower.x, tower.y, (21 + tower.tier) * tScale + 4, 0, Math.PI * 2)
          ctx.stroke()
          ctx.setLineDash([])
        }
        ctx.save()
        ctx.translate(tower.x, tower.y)
        drawTowerBase(ctx, tower.kind, tower.tier, tScale, view.time + tower.id)
        const spins = turretSpins(tower.kind)
        const turn = spins ? aim.shown : 0
        ctx.rotate(turn)
        drawTurret(ctx, tower.kind, tower.tier, view.time + tower.id * 0.3, tScale, turn, spins ? aim.kick / 0.12 : 0)
        ctx.restore()
      },
    })
  }
  if (view.placing && view.hover) {
    const at = view.hover
    const bad = placeBlock(match, at.x, at.y) != null || match.gold < (TOWERS[view.placing]?.cost ?? 0)
    stamps.push({
      y: at.y,
      draw: () => {
        ctx.save()
        ctx.globalAlpha = bad ? 0.45 : 0.85
        ctx.translate(at.x, at.y)
        drawUnit(ctx, view.placing!, view.time, tScale, -0.6)
        ctx.restore()
        ctx.strokeStyle = bad ? '#e23b4a' : '#7ddea0'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(at.x, at.y, 20 * tScale + 3, 0, Math.PI * 2)
        ctx.stroke()
      },
    })
  }
  stamps.sort((a, b) => a.y - b.y)
  for (const stamp of stamps) stamp.draw()
  const ordered: never[] = []
  void ordered

  for (const shot of match.shots) {
    const prev = shotPrev.get(shot.id)
    const aim = prev && (prev.x !== shot.x || prev.y !== shot.y) ? Math.atan2(shot.y - prev.y, shot.x - prev.x) : Math.atan2(shot.y - shot.originY, shot.x - shot.originX)
    shotPrev.set(shot.id, { x: shot.x, y: shot.y })
    const cx = Math.cos(aim)
    const cy = Math.sin(aim)
    if (shot.mortar) {
      const t = Math.min(1, shot.t)
      const arc = Math.sin(t * Math.PI) * 70
      const size = 1 + Math.sin(t * Math.PI) * 0.6
      ctx.fillStyle = 'rgba(30,20,8,0.25)'
      ctx.beginPath()
      ctx.ellipse(shot.x, shot.y, 4 * size, 2.4 * size, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.translate(shot.x, shot.y - arc)
      ctx.rotate(aim)
      ctx.scale(size, size)
      ctx.fillStyle = '#4c5044'
      ctx.beginPath()
      ctx.ellipse(0, 0, 5, 2.6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#c9a848'
      ctx.fillRect(1.5, -2.2, 1.2, 4.4)
      ctx.fillStyle = '#2c2e28'
      ctx.fillRect(-7, -1.8, 2.5, 3.6)
      ctx.restore()
    } else if (shot.kind === 'frost') {
      const g = ctx.createRadialGradient(shot.x, shot.y, 0, shot.x, shot.y, 9)
      g.addColorStop(0, 'rgba(240,252,255,1)')
      g.addColorStop(0.35, 'rgba(160,225,250,0.8)')
      g.addColorStop(1, 'rgba(120,200,240,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 9, 0, Math.PI * 2)
      ctx.fill()
      streak(ctx, shot.x, shot.y, cx, cy, 16, 3, 'rgba(190,235,255,0.55)')
    } else if (shot.kind === 'sam') {
      if (frameMs < 20 && bits.length < 120) {
        bits.push({ kind: 'smoke', x: shot.x - cx * 8, y: shot.y - cy * 8, vx: (Math.random() - 0.5) * 6, vy: -3, life: 0.8, max: 0.8, color: '214,208,196', r: 2.5 })
      }
      ctx.save()
      ctx.translate(shot.x, shot.y)
      ctx.rotate(aim)
      const g = ctx.createRadialGradient(-9, 0, 0, -9, 0, 6)
      g.addColorStop(0, 'rgba(255,245,210,1)')
      g.addColorStop(1, 'rgba(255,140,50,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(-9, 0, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e2e0d4'
      ctx.beginPath()
      ctx.roundRect(-8, -1.6, 15, 3.2, 1.6)
      ctx.fill()
      ctx.fillStyle = '#6f7650'
      ctx.fillRect(3.5, -1.6, 3, 3.2)
      ctx.fillStyle = '#5a5f48'
      ctx.fillRect(-7.5, -3, 2.4, 6)
      ctx.restore()
    } else if (shot.kind === 'flak') {
      streak(ctx, shot.x, shot.y, cx, cy, 12, 2, 'rgba(255,214,140,0.8)')
      ctx.fillStyle = '#fff2c8'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 1.8, 0, Math.PI * 2)
      ctx.fill()
    } else if (shot.kind === 'gatling') {
      streak(ctx, shot.x, shot.y, cx, cy, 14, 1.6, 'rgba(255,220,130,0.95)')
    } else if (shot.kind === 'sniper') {
      streak(ctx, shot.x, shot.y, cx, cy, 34, 2, 'rgba(255,250,235,0.95)')
    } else {
      streak(ctx, shot.x, shot.y, cx, cy, 12, 3.2, 'rgba(255,190,110,0.85)')
      ctx.fillStyle = '#fff0cc'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (shotPrev.size > 200) {
    const live = new Set(match.shots.map((sh) => sh.id))
    for (const id of shotPrev.keys()) if (!live.has(id)) shotPrev.delete(id)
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
    if (bit.kind === 'smoke') {
      ctx.fillStyle = `rgba(${bit.color},${0.5 * a})`
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, bit.r ?? 5, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    if (bit.kind === 'flash') {
      const r = (bit.r ?? 8) * (0.6 + 0.4 * a)
      const g = ctx.createRadialGradient(bit.x, bit.y, 0, bit.x, bit.y, r)
      g.addColorStop(0, `rgba(255,252,240,${a})`)
      g.addColorStop(0.35, `rgba(${bit.color},${0.85 * a})`)
      g.addColorStop(1, `rgba(${bit.color},0)`)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      continue
    }
    ctx.globalAlpha = a
    if (bit.kind === 'text' && bit.text) {
      ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
      ctx.textAlign = 'center'
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(20,14,6,0.7)'
      ctx.strokeText(bit.text, bit.x, bit.y)
      ctx.fillStyle = bit.color
      ctx.fillText(bit.text, bit.x, bit.y)
    } else if (bit.kind === 'spark') {
      ctx.strokeStyle = bit.color
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(bit.x, bit.y)
      ctx.lineTo(bit.x - bit.vx * 0.03, bit.y - bit.vy * 0.03)
      ctx.stroke()
    } else if (bit.kind === 'ring') {
      ctx.strokeStyle = bit.color
      ctx.lineWidth = 1.5 + a * 2
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, (bit.r ?? 20) * (1.05 - a * 0.7), 0, Math.PI * 2)
      ctx.stroke()
    } else if (bit.kind === 'line') {
      ctx.strokeStyle = bit.color
      ctx.lineWidth = 1.5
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
  ctx.save()
  ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0)
  const vig = ctx.createRadialGradient(frame.viewW / 2, frame.viewH / 2, Math.min(frame.viewW, frame.viewH) * 0.28, frame.viewW / 2, frame.viewH / 2, Math.max(frame.viewW, frame.viewH) * 0.72)
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(62, 36, 12, 0.32)')
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, frame.viewW, frame.viewH)
  ctx.fillStyle = 'rgba(255, 196, 120, 0.06)'
  ctx.fillRect(0, 0, frame.viewW, frame.viewH)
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
    const blocked = placeBlock(match, aim.x, aim.y) != null
    return {
      x: aim.x,
      y: aim.y,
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

let poster: Match | null = null

function presentField(ctx: Ctx) {
  if (!poster) poster = createMatch('meadow')
  const { dpr, viewW, viewH } = viewSize(ctx)
  const scale = Math.min(viewW / WORLD.w, viewH / WORLD.h) || 1
  const dw = WORLD.w * scale
  const dh = WORLD.h * scale
  const ox = (viewW - dw) / 2
  const oy = (viewH - dh) / 2
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = fieldBase(poster.level.biome, poster.level.id)
  ctx.fillRect(0, 0, viewW, viewH)
  ctx.drawImage(bake(poster, dpr), ox, oy, dw, dh)
  ctx.restore()
}

export function renderScene(ctx: Ctx, scene: SceneId, time: number, cue?: Cue) {
  presentField(ctx)
  void scene
  void time
  void cue
}

export function renderTitle(ctx: Ctx, time: number) {
  presentField(ctx)
  void time
}

export function renderBackdrop(ctx: Ctx, scene: SceneId, time: number) {
  presentField(ctx)
  void scene
  void time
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
