import { ENEMIES, TOWERS } from './content'
import { drawCheeseDoor, drawWarFlag } from './draw'
import { bossAlive, createMatch, placeBlock, towerStats } from './engine'
import { pointAt, WORLD, type Vec } from './geom'
import { drawShadow, drawUnit } from './vehicles'
import { fieldBase, paintField } from './terrain'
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
  ctx.strokeStyle = '#5a6844'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  for (let i = 0; i < 7; i++) {
    const x = 90 + ((i * 173 + match.level.index * 40) % (WORLD.w - 180))
    const y = 50 + ((i * 211) % (WORLD.h - 100))
    const lean = Math.sin(view.time * 1.2 + i) * 0.18
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(lean)
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.quadraticCurveTo(6, -6, lean * 20, -22)
    ctx.stroke()
    ctx.restore()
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
  for (const enemy of match.enemies) {
    const boss = enemy.kind.startsWith('boss')
    const phone = frame.viewH <= 560 ? 1.5 : 1
    const h = (boss ? 96 : enemy.flying ? 58 : 52) * phone
    const heavy = enemy.kind === 'walker' || enemy.kind === 'heavy' || boss
    const wobble = Math.sin(view.time * (heavy ? 7 : 12) + enemy.id)
    const bob = enemy.flying ? wobble * 2.2 : wobble * 1.2
    const lift = enemy.flying ? 8 : 0
    const prev = bankOf.get(enemy.id) ?? enemy.angle
    const bank = Math.max(-0.4, Math.min(0.4, wrapAngle(enemy.angle - prev) * 6))
    bankOf.set(enemy.id, enemy.angle)
    stamps.push({
      y: enemy.y,
      draw: () => {
        ctx.save()
        ctx.translate(enemy.x, enemy.y + bob * 0.4)
        drawShadow(ctx, enemy.flying ? 14 : 16, 6)
        ctx.rotate(enemy.angle + (enemy.flying ? bank : 0))
        drawUnit(ctx, enemy.kind, view.time + enemy.id, (boss ? 1.4 : enemy.flying ? 1.05 : 1.2) * phone)
        ctx.restore()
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
  const phone = frame.viewH <= 560 ? 1.5 : 1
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
        const kick = (aim.kick / 0.12) * 8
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
        ctx.save()
        ctx.translate(tower.x, tower.y)
        ctx.fillStyle = '#9a968c'
        ctx.beginPath()
        ctx.roundRect(-18 * phone, -13 * phone, 36 * phone, 26 * phone, 3)
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.18)'
        ctx.fillRect(-16 * phone, -11 * phone, 14 * phone, 2)
        ctx.restore()
        ctx.save()
        ctx.translate(tower.x + ox, tower.y + oy)
        drawShadow(ctx, 18, 7)
        ctx.rotate(aim.shown)
        drawUnit(ctx, tower.kind, view.time, 1.35 * phone)
        ctx.restore()
        if (aim.kick > 0.02 && tower.kind !== 'press' && tower.kind !== 'banner') {
          const reach = (26 + tower.tier * 3) * phone
          const tipX = tower.x + ox + Math.cos(aim.shown) * reach
          const tipY = tower.y + oy + Math.sin(aim.shown) * reach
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
    const at = view.hover
    const bad = placeBlock(match, at.x, at.y) != null || match.gold < (TOWERS[view.placing]?.cost ?? 0)
    stamps.push({
      y: at.y,
      draw: () => {
        ctx.save()
        ctx.globalAlpha = bad ? 0.45 : 0.85
        ctx.save()
        ctx.translate(at.x, at.y)
        drawShadow(ctx, 16, 6)
        drawUnit(ctx, view.placing!, view.time, 1.3)
        ctx.restore()
        ctx.restore()
        ctx.strokeStyle = bad ? '#e23b4a' : '#7ddea0'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(at.x, at.y - 6, 22, 0, Math.PI * 2)
        ctx.stroke()
      },
    })
  }
  stamps.sort((a, b) => a.y - b.y)
  for (const stamp of stamps) stamp.draw()
  const ordered: never[] = []
  void ordered

  for (const shot of match.shots) {
    const aim = Math.atan2(shot.y - shot.originY, shot.x - shot.originX)
    if (shot.mortar) {
      const arc = Math.sin(Math.min(1, shot.t) * Math.PI) * 70
      ctx.fillStyle = 'rgba(0,0,0,0.22)'
      ctx.beginPath()
      ctx.ellipse(shot.x, shot.y + 10, 6, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.translate(shot.x, shot.y - arc)
      ctx.rotate(aim)
      ctx.fillStyle = '#6a7078'
      ctx.fillRect(-7, -3, 14, 6)
      ctx.strokeStyle = '#1c2024'
      ctx.strokeRect(-7, -3, 14, 6)
      ctx.fillStyle = '#e07a3a'
      ctx.fillRect(-8, -2, 3, 4)
      ctx.restore()
    } else if (shot.kind === 'frost') {
      ctx.strokeStyle = 'rgba(200, 236, 255, 0.7)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(shot.x, shot.y)
      ctx.lineTo(shot.x - Math.cos(aim) * 14, shot.y - Math.sin(aim) * 14)
      ctx.stroke()
      ctx.fillStyle = '#e7f7ff'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#7ec8e8'
      ctx.stroke()
    } else if (shot.kind === 'sam') {
      ctx.save()
      ctx.translate(shot.x, shot.y)
      ctx.rotate(aim)
      ctx.fillStyle = '#d7dde4'
      ctx.fillRect(-8, -2.2, 16, 4.4)
      ctx.strokeStyle = '#1c2024'
      ctx.strokeRect(-8, -2.2, 16, 4.4)
      ctx.fillStyle = '#e07a3a'
      ctx.beginPath()
      ctx.moveTo(-8, -3)
      ctx.lineTo(-16, 0)
      ctx.lineTo(-8, 3)
      ctx.fill()
      ctx.restore()
    } else if (shot.kind === 'flak') {
      ctx.fillStyle = '#c8d0a8'
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#2c3428'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(shot.x - 6, shot.y)
      ctx.lineTo(shot.x + 6, shot.y)
      ctx.moveTo(shot.x, shot.y - 6)
      ctx.lineTo(shot.x, shot.y + 6)
      ctx.stroke()
    } else if (shot.kind === 'gatling') {
      ctx.strokeStyle = '#ffb15a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(shot.x, shot.y)
      ctx.lineTo(shot.x - Math.cos(aim) * 16, shot.y - Math.sin(aim) * 16)
      ctx.stroke()
    } else if (shot.kind === 'crumb') {
      ctx.save()
      ctx.translate(shot.x, shot.y)
      ctx.rotate(aim)
      ctx.fillStyle = '#8a929c'
      ctx.beginPath()
      ctx.ellipse(0, 0, 7, 3.4, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#1c2024'
      ctx.stroke()
      ctx.fillStyle = '#e07a3a'
      ctx.fillRect(-7, -1.4, 3, 2.8)
      ctx.restore()
    } else if (shot.kind === 'sniper') {
      ctx.strokeStyle = '#fff6d0'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(shot.x, shot.y)
      ctx.lineTo(shot.x - Math.cos(aim) * 28, shot.y - Math.sin(aim) * 28)
      ctx.stroke()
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

  ctx.save()
  ctx.strokeStyle = 'rgba(232, 206, 160, 0.16)'
  ctx.lineWidth = 3
  for (let row = 0; row < 4; row++) {
    const base = row < 2 ? 18 + row * 12 : WORLD.h - 22 - (row - 2) * 12
    ctx.beginPath()
    for (let x = 0; x <= WORLD.w; x += 18) {
      const y = base + Math.sin(view.time * 2.4 + x * 0.03 + row) * 3
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.restore()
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
