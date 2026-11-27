import { ENEMIES, TOWERS } from './content'
import { drawActor, drawCatUnit, drawCheeseDoor, drawPad, drawTower, drawWarFlag, paintScene } from './draw'
import { bossAlive, towerStats } from './engine'
import { mulberry32, pointAt, WORLD, type Vec } from './geom'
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
let shake = 0

const baked = new Map<string, HTMLCanvasElement>()

interface Palette {
  base: string
  patches: string[]
  dirt: string
  edge: string
  inner: string
  speckle: string
}

const PALETTES: Record<string, Palette> = {
  meadow: { base: '#74b84a', patches: ['#86c85c', '#62a83e', '#98d46a', '#569438'], dirt: '#e4b86e', edge: '#a67c3c', inner: '#f0d7a0', speckle: 'rgba(30,70,20,0.18)' },
  barley: { base: '#c6b24e', patches: ['#d4c25e', '#b5a240', '#e0ce70', '#a89434'], dirt: '#d7a85c', edge: '#8d6a32', inner: '#efd7a4', speckle: 'rgba(90,70,20,0.16)' },
  creek: { base: '#5ea84c', patches: ['#6eb85a', '#4c9440', '#7ec868', '#3e8438'], dirt: '#e0b56e', edge: '#8d6840', inner: '#f0d2a0', speckle: 'rgba(20,60,30,0.16)' },
  yarn: { base: '#8b8f68', patches: ['#9aa074', '#7a7e58', '#6e6a4c', '#a8aa7c'], dirt: '#c4a06a', edge: '#6a5344', inner: '#e2c896', speckle: 'rgba(50,40,30,0.16)' },
  night: { base: '#1b3c42', patches: ['#245056', '#16343a', '#2c5c58', '#122c30'], dirt: '#6d5a46', edge: '#3a2e24', inner: '#8d7860', speckle: 'rgba(180,200,180,0.05)' },
}

function riverAt(x: number): [number, number] {
  const w = Math.sin(x * 0.008) * 14 + Math.sin(x * 0.019) * 7
  return [324 + w, 446 + w]
}

function inRiver(x: number, y: number): boolean {
  const [top, bot] = riverAt(x)
  return y > top && y < bot
}

function strokePolyline(ctx: Ctx, pts: Vec[], width: number, color: string) {
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0]!.x, pts[0]!.y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function bake(match: Match): HTMLCanvasElement {
  const key = match.level.id
  const hit = baked.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = WORLD.w
  canvas.height = WORLD.h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const pal = PALETTES[match.level.biome] ?? PALETTES.meadow!
  const rand = mulberry32(400 + match.level.index * 131)
  ctx.fillStyle = pal.base
  ctx.fillRect(0, 0, WORLD.w, WORLD.h)
  for (let i = 0; i < 240; i++) {
    ctx.globalAlpha = 0.28
    ctx.fillStyle = pal.patches[i % pal.patches.length] ?? pal.base
    ctx.beginPath()
    ctx.ellipse(rand() * WORLD.w, rand() * WORLD.h, 30 + rand() * 110, 18 + rand() * 60, rand() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  if (match.level.biome === 'night') {
    const moon = ctx.createRadialGradient(1080, 90, 10, 1080, 90, 420)
    moon.addColorStop(0, 'rgba(220, 230, 210, 0.18)')
    moon.addColorStop(1, 'rgba(220, 230, 210, 0)')
    ctx.fillStyle = moon
    ctx.fillRect(0, 0, WORLD.w, WORLD.h)
  }
  if (match.level.biome === 'creek') {
    ctx.beginPath()
    for (let x = 0; x <= WORLD.w; x += 16) {
      const [top] = riverAt(x)
      if (x === 0) ctx.moveTo(x, top)
      else ctx.lineTo(x, top)
    }
    for (let x = WORLD.w; x >= 0; x -= 16) ctx.lineTo(x, riverAt(x)[1])
    ctx.closePath()
    const water = ctx.createLinearGradient(0, 300, 0, 480)
    water.addColorStop(0, '#49b0d4')
    water.addColorStop(0.5, '#1f86b4')
    water.addColorStop(1, '#166e98')
    ctx.fillStyle = water
    ctx.fill()
    ctx.globalAlpha = 0.35
    ctx.fillStyle = '#d8f6ff'
    for (let x = 40; x < WORLD.w; x += 70) {
      const [top, bot] = riverAt(x)
      ctx.beginPath()
      ctx.ellipse(x, (top + bot) / 2, 18, 4, 0.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  const pts = match.level.points
  strokePolyline(ctx, pts, 54, pal.edge)
  strokePolyline(ctx, pts, 40, pal.dirt)
  strokePolyline(ctx, pts, 14, pal.inner)
  ctx.globalAlpha = 0.35
  ctx.stroke()
  ctx.globalAlpha = 1

  const path = match.level.path
  for (let d = 18; d < path.total; d += 22) {
    const p = pointAt(path, d)
    const ox = Math.cos(p.angle + Math.PI / 2) * (rand() * 14 - 7)
    const oy = Math.sin(p.angle + Math.PI / 2) * (rand() * 14 - 7)
    ctx.fillStyle = rand() > 0.5 ? 'rgba(120,80,40,0.28)' : 'rgba(255,236,200,0.28)'
    ctx.beginPath()
    ctx.ellipse(p.x + ox, p.y + oy, 2 + rand() * 2, 1.4, p.angle, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(90,60,30,0.55)'
  for (let d = 90; d < path.total - 40; d += 150) {
    const p = pointAt(path, d)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.angle)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(10, -5)
    ctx.lineTo(10, 5)
    ctx.fill()
    ctx.restore()
  }

  if (match.level.biome === 'creek') {
    for (let d = 0; d < path.total; d += 8) {
      const p = pointAt(path, d)
      if (!inRiver(p.x, p.y)) continue
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle + Math.PI / 2)
      ctx.strokeStyle = '#8a5a32'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-18, 0)
      ctx.lineTo(18, 0)
      ctx.stroke()
      ctx.restore()
    }
  }

  const blocked = (x: number, y: number, pad: number) => {
    for (const s of match.level.samples) {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < pad * pad) return true
    }
    for (const slot of match.level.slots) {
      if ((slot.x - x) ** 2 + (slot.y - y) ** 2 < 46 * 46) return true
    }
    return x < 20 || y < 70 || x > 1240 || y > 640
  }

  const biome = match.level.biome
  const trees = biome === 'night' ? 8 : biome === 'yarn' ? 4 : 14
  for (let i = 0; i < trees; i++) {
    const x = 40 + rand() * 1200
    const y = 80 + rand() * 540
    if (blocked(x, y, 52)) continue
    const r = 16 + rand() * 14
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.beginPath()
    ctx.ellipse(x + 4, y + 8, r, r * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()
    const greens = biome === 'night' ? ['#1e4c44', '#163832'] : biome === 'barley' ? ['#8aa04a', '#6e8a38'] : ['#3f8f32', '#2f7030', '#58a844']
    ctx.fillStyle = greens[i % greens.length] ?? '#3f8f32'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x - r * 0.4, y + 2, r * 0.7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    ctx.beginPath()
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2)
    ctx.fill()
  }

  for (let i = 0; i < 16; i++) {
    const x = 30 + rand() * 1220
    const y = 80 + rand() * 540
    if (blocked(x, y, 40)) continue
    if (biome === 'barley') {
      ctx.strokeStyle = '#e6c85a'
      ctx.lineWidth = 2
      for (let k = 0; k < 4; k++) {
        ctx.beginPath()
        ctx.moveTo(x + k * 4, y)
        ctx.quadraticCurveTo(x + k * 4 + 2, y - 12, x + k * 4, y - 18)
        ctx.stroke()
      }
    } else if (biome === 'yarn') {
      ctx.fillStyle = i % 2 ? '#c45a48' : '#d8c27a'
      ctx.beginPath()
      ctx.arc(x, y, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'
      ctx.beginPath()
      ctx.arc(x, y, 6, rand() * 3, rand() * 3 + 1.4)
      ctx.stroke()
    } else if (biome === 'night') {
      ctx.fillStyle = '#d86a5a'
      ctx.beginPath()
      ctx.ellipse(x, y, 7, 5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#efe6d4'
      ctx.fillRect(x - 1, y, 3, 8)
    } else if (biome === 'creek' && inRiver(x, y)) {
      ctx.fillStyle = '#2f8a4a'
      ctx.beginPath()
      ctx.ellipse(x, y, 8, 5, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      const colors = ['#f07a9a', '#f2d15a', '#fffaf0', '#ffb15a']
      ctx.fillStyle = colors[i % colors.length] ?? '#fff'
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.strokeStyle = 'rgba(70, 48, 24, 0.28)'
  ctx.lineWidth = 3
  ctx.setLineDash([10, 14])
  strokePolyline(ctx, pts, 22, 'rgba(70, 48, 24, 0.22)')
  ctx.setLineDash([])

  for (let i = 0; i < 10; i++) {
    const x = 50 + rand() * 1160
    const y = 90 + rand() * 500
    if (blocked(x, y, 36)) continue
    const kind = i % 4
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.beginPath()
    ctx.ellipse(x + 3, y + 6, 12, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    if (kind === 0) {
      ctx.fillStyle = '#8d6b4a'
      ctx.fillRect(x - 8, y - 6, 16, 12)
      ctx.strokeStyle = '#5c3b22'
      ctx.strokeRect(x - 8, y - 6, 16, 12)
    } else if (kind === 1) {
      ctx.fillStyle = '#e6c85a'
      ctx.beginPath()
      ctx.ellipse(x, y, 11, 8, 0.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#b89030'
      ctx.stroke()
    } else if (kind === 2) {
      ctx.fillStyle = '#9aa0a8'
      ctx.beginPath()
      ctx.ellipse(x, y, 8, 6, 0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(x + 7, y + 2, 5, 4, 0.2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.strokeStyle = '#c4a574'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x - 16, y)
      ctx.lineTo(x + 16, y)
      ctx.moveTo(x - 10, y)
      ctx.lineTo(x - 10, y - 8)
      ctx.moveTo(x + 6, y)
      ctx.lineTo(x + 6, y - 8)
      ctx.stroke()
    }
  }

  for (let i = 0; i < 420; i++) {
    const x = rand() * WORLD.w
    const y = rand() * WORLD.h
    ctx.strokeStyle = pal.speckle
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 1.5, y - 4)
    ctx.stroke()
  }

  baked.set(key, canvas)
  return canvas
}

function spawnBits(match: Match) {
  for (const event of match.events) {
    if (event.t === 'shoot') {
      bits.push({ kind: 'spark', x: event.x + Math.cos(event.angle) * 16, y: event.y + Math.sin(event.angle) * 16, vx: Math.cos(event.angle) * 40, vy: Math.sin(event.angle) * 40, life: 0.12, max: 0.12, color: '#ffe7b0' })
    } else if (event.t === 'hit') {
      const n = event.splash > 20 ? 8 : 3
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        bits.push({ kind: 'spark', x: event.x, y: event.y, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, life: 0.28, max: 0.28, color: event.kind === 'frost' ? '#d7f4ff' : '#ffd27a' })
      }
      if (event.splash > 0) {
        bits.push({ kind: 'ring', x: event.x, y: event.y, vx: 0, vy: 0, life: 0.28, max: 0.28, color: event.kind === 'frost' ? '#bfefff' : '#ffb15a', r: event.splash })
      }
    } else if (event.t === 'tracer') {
      bits.push({ kind: 'line', x: event.x1, y: event.y1, x2: event.x2, y2: event.y2, vx: 0, vy: 0, life: 0.12, max: 0.12, color: '#fff6d8' })
    } else if (event.t === 'kill' && event.gold >= 8) {
      bits.push({ kind: 'text', x: event.x, y: event.y - 10, vx: 0, vy: -28, life: 0.7, max: 0.7, text: `+${event.gold}`, color: '#ffe08a' })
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
  while (bits.length > 220) bits.shift()
  for (let i = bits.length - 1; i >= 0; i--) if (bits[i]!.life <= 0) bits.splice(i, 1)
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

function contentFrame(ctx: Ctx, match: Match): Frame {
  const { dpr, viewW, viewH } = viewSize(ctx)
  const worldAspect = WORLD.w / WORLD.h
  if (Math.abs(viewW / viewH - worldAspect) < 0.06) return frameOf(ctx)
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
  const padX = 78
  const padY = 86
  minX -= padX
  maxX += padX
  minY -= padY + 36
  maxY += padY
  const bw = Math.max(120, maxX - minX)
  const bh = Math.max(120, maxY - minY)
  const scale = Math.min(viewW / bw, viewH / bh) || 1
  return {
    dpr,
    viewW,
    viewH,
    scale,
    ox: (viewW - bw * scale) / 2 - minX * scale,
    oy: (viewH - bh * scale) / 2 - minY * scale,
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
  const { match } = view
  spawnBits(match)
  tickBits(view.paused ? 0 : view.simDt)
  const frame = contentFrame(ctx, match)
  playCam = frame
  const jx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  const jy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  ctx.save()
  ctx.setTransform(frame.dpr, 0, 0, frame.dpr, frame.dpr * jx, frame.dpr * jy)
  const field = (PALETTES[match.level.biome] ?? PALETTES.meadow!).base
  ctx.fillStyle = field
  ctx.fillRect(-20, -20, frame.viewW + 40, frame.viewH + 40)
  ctx.setTransform(
    frame.dpr * frame.scale,
    0,
    0,
    frame.dpr * frame.scale,
    frame.dpr * (frame.ox + jx),
    frame.dpr * (frame.oy + jy),
  )
  ctx.drawImage(bake(match), 0, 0)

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
  for (let i = 0; i < match.level.slots.length; i++) {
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

  const ordered = [...match.enemies].sort((a, b) => a.y - b.y)
  for (const enemy of ordered) {
    const bob = Math.sin(view.time * (enemy.flying ? 6 : 10) + enemy.id) * (enemy.flying ? 3 : 1.3)
    if (enemy.flying && enemy.lane !== 0) {
      const nx = Math.cos(enemy.angle + Math.PI / 2)
      const ny = Math.sin(enemy.angle + Math.PI / 2)
      ctx.fillStyle = 'rgba(0,0,0,0.22)'
      ctx.beginPath()
      ctx.ellipse(enemy.x - nx * enemy.lane, enemy.y - ny * enemy.lane + 6, enemy.radius * 0.9, 5, enemy.angle, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.16)'
      ctx.beginPath()
      ctx.ellipse(enemy.x + 3, enemy.y + 8, enemy.radius * 0.7, 4, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.save()
    ctx.translate(enemy.x, enemy.y + bob)
    ctx.rotate(enemy.angle)
    drawCatUnit(ctx, enemy.kind, view.time + enemy.id, enemy.hitFlash, enemy.shield, enemy.maxShield)
    ctx.restore()
    if (enemy.hp < enemy.maxHp || enemy.shield < enemy.maxShield) {
      const w = enemy.kind.startsWith('boss') ? 36 : 22
      const y = enemy.y - enemy.radius - 10
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.fillRect(enemy.x - w / 2, y, w, 4)
      ctx.fillStyle = '#ff5d6c'
      ctx.fillRect(enemy.x - w / 2, y, w * Math.max(0, enemy.hp / enemy.maxHp), 4)
      if (enemy.maxShield > 0) {
        ctx.fillStyle = '#8fd4ff'
        ctx.fillRect(enemy.x - w / 2, y - 3, w * Math.max(0, enemy.shield / enemy.maxShield), 2)
      }
    }
  }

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

  for (const tower of match.towers) {
    ctx.save()
    ctx.translate(tower.x, tower.y)
    if (match.drumLeft > 0 && tower.kind !== 'press' && tower.kind !== 'banner') {
      ctx.strokeStyle = `rgba(255, 214, 120, ${0.4 + Math.sin(view.time * 10) * 0.2})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, 22, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (view.selected === tower.id) {
      ctx.strokeStyle = '#ffe7a8'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, 26, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.save()
    ctx.scale(1.35, 1.35)
    drawTower(ctx, tower.kind, tower.tier, tower.angle, view.time + tower.id)
    ctx.restore()
    ctx.restore()
  }

  if (view.placing && view.hover) {
    const slotIndex = nearestSlotIndex(match, view.hover)
    const slot = slotIndex == null ? null : match.level.slots[slotIndex]
    const at = slot ?? view.hover
    ctx.save()
    ctx.globalAlpha = 0.55
    ctx.translate(at.x, at.y)
    ctx.scale(1.35, 1.35)
    drawTower(ctx, view.placing, 0, 0, view.time)
    ctx.restore()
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
