import { distToPath, mulberry32, pointAt, WORLD } from './geom'
import type { Match } from './types'

export function fieldBase(biome: string, id: string): string {
  if (id === 'kite') return '#7a7048'
  const map: Record<string, string> = {
    meadow: '#6e6844',
    barley: '#8a7848',
    creek: '#5a6044',
    yarn: '#6a6450',
    night: '#1a2420',
  }
  return map[biome] ?? '#6e6844'
}

function hash(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 17.3) * 43758.5453
  return n - Math.floor(n)
}

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash(x0, y0, seed)
  const b = hash(x0 + 1, y0, seed)
  const c = hash(x0, y0 + 1, seed)
  const d = hash(x0 + 1, y0 + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function grassColors(biome: string, id: string): [string, string, string] {
  if (id === 'kite') return ['#8a7a52', '#c2a56e', '#6e6444']
  if (biome === 'barley') return ['#a08448', '#d4b478', '#7a6840']
  if (biome === 'creek') return ['#6a7048', '#8a9460', '#5a5840']
  if (biome === 'yarn') return ['#7a7058', '#a89878', '#5c5644']
  if (biome === 'night') return ['#1c2622', '#2c3832', '#141c18']
  return ['#8b784c', '#c6aa74', '#6e6244']
}

function paintGrass(ctx: CanvasRenderingContext2D, biome: string, id: string, seed: number) {
  const [lo, hi, alt] = grassColors(biome, id)
  const w = 480
  const h = 270
  const off = document.createElement('canvas')
  off.width = w
  off.height = h
  const g = off.getContext('2d')
  if (!g) return
  const img = g.createImageData(w, h)
  const data = img.data
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const A = parse(lo)
  const B = parse(hi)
  const C = parse(alt)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = valueNoise(x / 64, y / 64, seed) * 0.78 + valueNoise(x / 28, y / 28, seed + 4) * 0.22
      const sand = valueNoise(x / 46, y / 40, seed + 9)
      const i = (y * w + x) * 4
      const mix = (channel: number) => {
        const soil = (A[channel] ?? 0) + ((B[channel] ?? 0) - (A[channel] ?? 0)) * n
        return soil + ((C[channel] ?? 0) - soil) * sand * 0.45
      }
      const r = mix(0)
      const gv = mix(1)
      const b = mix(2)
      data[i] = r
      data[i + 1] = gv
      data[i + 2] = b
      data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(off, 0, 0, WORLD.w, WORLD.h)
}

function strokeRoad(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], width: number, color: string) {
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

function castShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(48, 36, 18, 0.22)'
  ctx.beginPath()
  ctx.ellipse(x + rx * 0.28, y + 9, rx * 1.25, ry * 1.2, 0.15, 0, Math.PI * 2)
  ctx.fill()
}

function scrubClump(ctx: CanvasRenderingContext2D, x: number, y: number, rand: () => number) {
  castShadow(ctx, x, y, 22, 8)
  for (let i = 0; i < 5; i++) {
    const ox = (rand() - 0.5) * 26
    const oy = (rand() - 0.45) * 12
    ctx.fillStyle = i % 2 ? 'rgba(74, 92, 48, 0.72)' : 'rgba(98, 108, 58, 0.62)'
    ctx.beginPath()
    ctx.ellipse(x + ox, y + oy, 6 + rand() * 5, 3 + rand() * 2, rand() * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, biome: string, species: 'pine' | 'scrub', rand: () => number) {
  castShadow(ctx, x, y + r * 0.15, r * 0.95, r * 0.32)
  const night = biome === 'night'
  const leaf = night ? ['#1a302c', '#2a4840', '#6a8878'] : ['#2c4424', '#3e5c30', '#6a7848']
  if (species === 'pine') {
    ctx.fillStyle = '#5c4030'
    ctx.fillRect(x - 2, y - r * 0.1, 4, r * 0.45)
    for (let i = 0; i < 3; i++) {
      const rr = r * (0.9 - i * 0.2)
      const yy = y - i * r * 0.32
      ctx.fillStyle = i === 0 ? (leaf[0] ?? '#2c4424') : i === 1 ? (leaf[1] ?? '#3e5c30') : (leaf[2] ?? '#6a7848')
      ctx.beginPath()
      ctx.moveTo(x, yy - rr * 0.95)
      ctx.lineTo(x + rr * 0.62, yy + rr * 0.28)
      ctx.lineTo(x - rr * 0.62, yy + rr * 0.28)
      ctx.fill()
    }
    return
  }
  const lobes = 5
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + rand()
    const ox = Math.cos(a) * r * 0.28
    const oy = Math.sin(a) * r * 0.18
    const rad = r * (0.42 + rand() * 0.12)
    ctx.fillStyle = i % 2 ? (leaf[1] ?? '#3e5c30') : (leaf[0] ?? '#2c4424')
    ctx.beginPath()
    ctx.ellipse(x + ox, y + oy - r * 0.15, rad, rad * 0.72, a, 0, Math.PI * 2)
    ctx.fill()
  }
}

function palm(ctx: CanvasRenderingContext2D, x: number, y: number, h: number) {
  castShadow(ctx, x + 4, y, h * 0.7, h * 0.16)
  ctx.strokeStyle = '#6a4a30'
  ctx.lineWidth = 3.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + h * 0.12, y - h * 0.45, x + h * 0.04, y - h)
  ctx.stroke()
  const tx = x + h * 0.04
  const ty = y - h
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.42
    ctx.strokeStyle = i % 2 ? '#3a5a30' : '#2a4424'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(tx, ty)
    ctx.quadraticCurveTo(
      tx + Math.cos(a) * h * 0.35,
      ty + Math.sin(a) * h * 0.08,
      tx + Math.cos(a) * h * 0.62,
      ty + Math.sin(a) * h * 0.22 + 10,
    )
    ctx.stroke()
  }
}

function rock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  castShadow(ctx, x, y, s * 1.05, s * 0.38)
  ctx.fillStyle = '#6e6860'
  ctx.beginPath()
  ctx.moveTo(x - s, y + 2)
  ctx.lineTo(x - s * 0.25, y - s * 0.72)
  ctx.lineTo(x + s * 0.85, y - s * 0.15)
  ctx.lineTo(x + s * 0.35, y + s * 0.42)
  ctx.fill()
  ctx.fillStyle = '#a8a198'
  ctx.beginPath()
  ctx.moveTo(x - s * 0.2, y - s * 0.55)
  ctx.lineTo(x + s * 0.2, y - s * 0.2)
  ctx.lineTo(x - s * 0.45, y)
  ctx.fill()
  ctx.fillStyle = '#4e4a44'
  ctx.beginPath()
  ctx.moveTo(x + s * 0.1, y - s * 0.1)
  ctx.lineTo(x + s * 0.7, y + s * 0.05)
  ctx.lineTo(x + s * 0.2, y + s * 0.32)
  ctx.fill()
}

function barrel(ctx: CanvasRenderingContext2D, x: number, y: number) {
  castShadow(ctx, x, y + 2, 14, 5)
  ctx.fillStyle = '#3e4a32'
  ctx.beginPath()
  ctx.ellipse(x, y - 2, 9, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(x - 9, y - 2, 18, 12)
  ctx.fillStyle = '#2a2418'
  ctx.fillRect(x - 9, y - 1, 18, 2)
  ctx.fillRect(x - 9, y + 7, 18, 2)
  ctx.fillStyle = '#6a5840'
  ctx.beginPath()
  ctx.ellipse(x, y + 10, 9, 4, 0, 0, Math.PI * 2)
  ctx.fill()
}

function tireTracks(ctx: CanvasRenderingContext2D, match: Match) {
  const path = match.level.path
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  for (const side of [-1, 1] as const) {
    ctx.beginPath()
    let drawing = false
    for (let d = 0; d <= path.total; d += 8) {
      const p = pointAt(path, Math.min(path.total, d))
      const nx = Math.cos(p.angle + Math.PI / 2)
      const ny = Math.sin(p.angle + Math.PI / 2)
      const wobble = Math.sin(d * 0.05 + side) * 1.1
      const x = p.x + nx * (side * 16 + wobble)
      const y = p.y + ny * (side * 16 + wobble)
      const gap = Math.sin(d * 0.09 + side * 1.7) > 0.35
      if (gap) {
        drawing = false
        continue
      }
      if (!drawing) {
        ctx.moveTo(x, y)
        drawing = true
      } else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = 'rgba(62, 46, 28, 0.55)'
    ctx.lineWidth = 2.2
    ctx.stroke()
  }
}

function paintAirLane(ctx: CanvasRenderingContext2D, match: Match, dashes: boolean) {
  const path = match.level.air
  ctx.beginPath()
  const start = pointAt(path, 0)
  ctx.moveTo(start.x, start.y)
  for (let d = 12; d <= path.total; d += 12) {
    const p = pointAt(path, Math.min(path.total, d))
    ctx.lineTo(p.x, p.y)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (dashes) {
    ctx.setLineDash([14, 22])
    ctx.strokeStyle = 'rgba(236, 224, 196, 0.55)'
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.setLineDash([])
    return
  }
  ctx.strokeStyle = 'rgba(220, 206, 170, 0.1)'
  ctx.lineWidth = 18
  ctx.stroke()
}

export function paintField(ctx: CanvasRenderingContext2D, match: Match) {
  const biome = match.level.id === 'kite' ? 'kite' : match.level.biome
  const seed = 400 + match.level.index * 131 + match.level.name.length * 17
  const rand = mulberry32(seed || 1)
  paintGrass(ctx, match.level.biome, match.level.id, seed)
  for (let i = 0; i < 5; i++) {
    const x = 80 + rand() * (WORLD.w - 160)
    const y = 60 + rand() * (WORLD.h - 120)
    const wash = ctx.createRadialGradient(x, y, 8, x, y, 120 + rand() * 70)
    wash.addColorStop(0, biome === 'night' ? 'rgba(30, 40, 34, 0.2)' : 'rgba(214, 186, 128, 0.2)')
    wash.addColorStop(1, 'rgba(214, 186, 128, 0)')
    ctx.fillStyle = wash
    ctx.fillRect(x - 220, y - 220, 440, 440)
  }
  for (let i = 0; i < 18; i++) {
    const x = 40 + rand() * (WORLD.w - 80)
    const y = 36 + rand() * (WORLD.h - 72)
    if (distToPath(match.level.path, { x, y }).d < 78) continue
    scrubClump(ctx, x, y, rand)
  }
  const shade = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h)
  shade.addColorStop(0, 'rgba(255, 244, 220, 0.06)')
  shade.addColorStop(0.55, 'rgba(0,0,0,0)')
  shade.addColorStop(1, biome === 'night' ? 'rgba(0,0,0,0.35)' : 'rgba(40, 28, 12, 0.16)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, WORLD.w, WORLD.h)

  if (biome === 'night') {
    const moon = ctx.createRadialGradient(160, 70, 6, 160, 70, 240)
    moon.addColorStop(0, 'rgba(220, 226, 200, 0.16)')
    moon.addColorStop(1, 'rgba(220, 226, 200, 0)')
    ctx.fillStyle = moon
    ctx.fillRect(0, 0, WORLD.w, WORLD.h)
  }

  const pts = match.level.points
  const night = biome === 'night'
  strokeRoad(ctx, pts, 86, night ? '#2a241c' : '#6a4e34')
  strokeRoad(ctx, pts, 70, night ? '#4a4034' : '#c6a56c')
  strokeRoad(ctx, pts, 50, night ? '#5a4e40' : '#d8bc88')
  tireTracks(ctx, match)
  paintAirLane(ctx, match, false)

  for (const block of fieldBlocks(match)) {
    if (block.kind === 'rock') rock(ctx, block.x, block.y, 16 + (block.x % 7))
    else if (block.kind === 'barrel') barrel(ctx, block.x, block.y)
    else if (block.kind === 'palm') palm(ctx, block.x, block.y, 34 + (block.y % 10))
    else if (block.kind === 'pine') tree(ctx, block.x, block.y, 26, biome, 'pine', rand)
    else tree(ctx, block.x, block.y, 18 + (block.x % 6), biome, 'scrub', rand)
  }
  paintAirLane(ctx, match, true)
}

export interface FieldBlock {
  x: number
  y: number
  r: number
  kind: 'pine' | 'palm' | 'scrub' | 'rock' | 'barrel'
}

const coverCache = new Map<string, FieldBlock[]>()

export function fieldBlocks(match: Match): FieldBlock[] {
  const key = match.level.id === 'skirmish' ? match.level.name : match.level.id
  const hit = coverCache.get(key)
  if (hit) return hit
  const rand = mulberry32(900 + match.level.index * 17 + match.level.name.length)
  const biome = match.level.id === 'kite' ? 'kite' : match.level.biome
  const out: FieldBlock[] = []
  const open = (x: number, y: number, r: number) => {
    if (x < 22 || y < 22 || x > WORLD.w - 22 || y > WORLD.h - 22) return false
    if (distToPath(match.level.path, { x, y }).d < 112) return false
    if (distToPath(match.level.air, { x, y }).d < 100) return false
    for (const slot of match.level.slots) {
      if ((slot.x - x) ** 2 + (slot.y - y) ** 2 < 66 * 66) return false
    }
    for (const block of out) {
      const need = block.r + r + 10
      if ((block.x - x) ** 2 + (block.y - y) ** 2 < need * need) return false
    }
    return true
  }
  const pick = (pinch: boolean): FieldBlock['kind'] => {
    const roll = rand()
    if (biome === 'yarn') return roll > 0.58 ? 'barrel' : roll > 0.28 ? 'rock' : 'scrub'
    if (biome === 'night') return roll > 0.52 ? 'pine' : roll > 0.24 ? 'rock' : 'scrub'
    if (biome === 'creek') return roll > 0.5 ? 'pine' : roll > 0.22 ? 'rock' : 'scrub'
    if (pinch) return roll > 0.62 ? 'rock' : roll > 0.34 ? 'scrub' : 'barrel'
    return roll > 0.74 ? 'palm' : roll > 0.46 ? 'pine' : roll > 0.2 ? 'rock' : 'scrub'
  }
  for (let y = 36; y < WORLD.h - 24; y += 54) {
    for (let x = 36; x < WORLD.w - 24; x += 58) {
      const px = x + (rand() - 0.5) * 30
      const py = y + (rand() - 0.5) * 24
      const along = distToPath(match.level.path, { x: px, y: py }).d
      if (along < 112) continue
      const pinch = along < 176
      if (pinch ? rand() > 0.2 : rand() > 0.8) continue
      const kind = pick(pinch)
      const radius = kind === 'barrel' ? 16 : kind === 'rock' ? 22 : kind === 'palm' ? 16 : kind === 'pine' ? 26 : 20
      if (!open(px, py, radius)) continue
      out.push({ x: px, y: py, r: radius, kind })
    }
  }
  coverCache.set(key, out)
  return out
}
