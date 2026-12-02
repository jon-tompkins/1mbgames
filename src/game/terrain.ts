import { mulberry32, pointAt, WORLD, type Vec } from './geom'
import { terrainPattern } from './sprites'
import type { Match } from './types'
import type { SpriteName } from './sprite-frames'

export function fieldBase(biome: string, id: string): string {
  if (id === 'kite') return '#6eae52'
  const map: Record<string, string> = {
    meadow: '#5f9a3c',
    barley: '#c2a44a',
    creek: '#4c8a3e',
    yarn: '#7c7a56',
    night: '#163238',
  }
  return map[biome] ?? '#5f9a3c'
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

function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  const c = pa.map((v, i) => Math.round(v + ((pb[i] ?? v) - v) * t))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

function grassColors(biome: string, id: string): [string, string, string] {
  if (id === 'kite') return ['#5a9a40', '#7ec45e', '#d8e27a']
  if (biome === 'barley') return ['#b4963c', '#d4c15a', '#8a9a40']
  if (biome === 'creek') return ['#3e7834', '#6aaa52', '#8a7a58']
  if (biome === 'yarn') return ['#7a8a48', '#c6b48a', '#6a5a3c']
  if (biome === 'night') return ['#12282e', '#1e4048', '#2a5048']
  return ['#4e8a34', '#74b84e', '#3e742c']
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
      const n = valueNoise(x / 18, y / 18, seed) * 0.7 + valueNoise(x / 7, y / 7, seed + 3) * 0.3
      const dirt = valueNoise(x / 28, y / 22, seed + 9)
      const t = dirt > 0.74 ? 0.55 : n
      const from = dirt > 0.74 ? B : A
      const to = dirt > 0.74 ? C : B
      const i = (y * w + x) * 4
      data[i] = Math.round((from[0] ?? 0) + ((to[0] ?? 0) - (from[0] ?? 0)) * t)
      data[i + 1] = Math.round((from[1] ?? 0) + ((to[1] ?? 0) - (from[1] ?? 0)) * t)
      data[i + 2] = Math.round((from[2] ?? 0) + ((to[2] ?? 0) - (from[2] ?? 0)) * t)
      data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(off, 0, 0, WORLD.w, WORLD.h)
}

function strokeRoad(ctx: CanvasRenderingContext2D, pts: Vec[], width: number, color: string) {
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

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, kind: string, species: 'round' | 'pine' | 'bush', rand: () => number) {
  ctx.fillStyle = 'rgba(16, 24, 8, 0.38)'
  ctx.beginPath()
  ctx.ellipse(x + r * 0.62, y + r * 0.72, r * 1.15, r * 0.48, 0.1, 0, Math.PI * 2)
  ctx.fill()
  const night = kind === 'night'
  const leaf = night ? ['#143830', '#1e5044', '#8fb8a0'] : kind === 'barley' ? ['#5a7a28', '#8aaa40', '#d6e090'] : kind === 'yarn' ? ['#4a6830', '#6a8844', '#c6d090'] : ['#245c22', '#3e8a34', '#b6e090']
  if (species === 'pine') {
    ctx.fillStyle = '#6b4428'
    ctx.fillRect(x - 2, y, 4, r * 0.4)
    for (let i = 0; i < 3; i++) {
      const rr = r * (0.95 - i * 0.22)
      const yy = y - i * r * 0.38
      const g = ctx.createLinearGradient(x - rr, yy, x + rr * 0.2, yy + rr)
      g.addColorStop(0, leaf[2] ?? '#b6e090')
      g.addColorStop(1, leaf[0] ?? '#245c22')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x, yy - rr)
      ctx.lineTo(x + rr * 0.72, yy + rr * 0.35)
      ctx.lineTo(x - rr * 0.72, yy + rr * 0.35)
      ctx.fill()
    }
    return
  }
  const lobes = species === 'bush' ? 4 : 5
  const scale = species === 'bush' ? 0.62 : 1
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + rand()
    const ox = Math.cos(a) * r * 0.34 * scale
    const oy = Math.sin(a) * r * 0.26 * scale
    const rad = r * scale * (0.46 + rand() * 0.16)
    const g = ctx.createRadialGradient(x + ox - rad * 0.35, y + oy - rad * 0.4, rad * 0.08, x + ox, y + oy, rad)
    g.addColorStop(0, leaf[2] ?? '#b6e090')
    g.addColorStop(0.55, leaf[1] ?? '#3e8a34')
    g.addColorStop(1, leaf[0] ?? '#245c22')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(20, 40, 10, 0.22)'
  for (let i = 0; i < 10; i++) {
    ctx.fillRect(x + (rand() - 0.5) * r * scale, y + (rand() - 0.45) * r * scale * 0.7, 1.6, 1.6)
  }
}

function rock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.beginPath()
  ctx.ellipse(x + 4, y + 5, s, s * 0.4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8d8680'
  ctx.beginPath()
  ctx.moveTo(x - s, y + 2)
  ctx.lineTo(x - s * 0.2, y - s * 0.8)
  ctx.lineTo(x + s * 0.9, y - s * 0.2)
  ctx.lineTo(x + s * 0.4, y + s * 0.45)
  ctx.fill()
  ctx.fillStyle = '#c8c2ba'
  ctx.beginPath()
  ctx.moveTo(x - s * 0.2, y - s * 0.8)
  ctx.lineTo(x + s * 0.15, y - s * 0.35)
  ctx.lineTo(x - s * 0.55, y)
  ctx.fill()
}

function crate(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.fillRect(x + 3, y + 4, 16, 8)
  ctx.fillStyle = '#a56b38'
  ctx.fillRect(x, y, 16, 12)
  ctx.strokeStyle = '#6b3e1c'
  ctx.strokeRect(x, y, 16, 12)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + 16, y + 12)
  ctx.moveTo(x + 16, y)
  ctx.lineTo(x, y + 12)
  ctx.stroke()
}

function hay(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.beginPath()
  ctx.ellipse(x + 4, y + 8, 14, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e2c15a'
  ctx.beginPath()
  ctx.ellipse(x, y, 13, 8, 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#b89030'
  ctx.stroke()
}

function tires(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.beginPath()
  ctx.ellipse(x + 3, y + 8, 10, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#2a2a2a'
    ctx.beginPath()
    ctx.arc(x, y - i * 4, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#5a5a5a'
    ctx.beginPath()
    ctx.arc(x, y - i * 4, 3, 0, Math.PI * 2)
    ctx.fill()
  }
}

function barrel(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath()
  ctx.ellipse(x + 4, y + 8, 10, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8a5a32'
  ctx.fillRect(x - 8, y - 6, 16, 14)
  ctx.fillStyle = '#c4925a'
  ctx.fillRect(x - 8, y - 8, 16, 4)
  ctx.fillRect(x - 8, y + 6, 16, 3)
  ctx.strokeStyle = '#5c3a20'
  ctx.strokeRect(x - 8, y - 6, 16, 14)
}

function log(ctx: CanvasRenderingContext2D, x: number, y: number, rand: () => number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rand() * 2)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.fillRect(2, 2, 28, 8)
  ctx.fillStyle = '#8a5a32'
  ctx.fillRect(0, -4, 28, 8)
  ctx.fillStyle = '#c4925a'
  ctx.beginPath()
  ctx.ellipse(0, 0, 4, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function hulk(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(x + 3, y + 6, 36, 8)
  ctx.fillStyle = '#8a4030'
  ctx.fillRect(x, y - 6, 34, 14)
  ctx.fillStyle = '#c46a48'
  ctx.fillRect(x + 8, y - 12, 14, 8)
  ctx.fillStyle = '#2a241c'
  ctx.beginPath()
  ctx.arc(x + 6, y + 8, 5, 0, Math.PI * 2)
  ctx.arc(x + 26, y + 8, 5, 0, Math.PI * 2)
  ctx.fill()
}

function scrap(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.fillRect(x + 2, y + 4, 20, 8)
  ctx.fillStyle = '#8a8a90'
  ctx.fillRect(x, y, 16, 6)
  ctx.fillStyle = '#a85a38'
  ctx.fillRect(x + 8, y - 6, 12, 8)
  ctx.fillStyle = '#d0d4d8'
  ctx.fillRect(x + 2, y - 4, 6, 3)
}

function ridge(ctx: CanvasRenderingContext2D, match: Match, rand: () => number, blocked: (x: number, y: number, pad: number) => boolean) {
  const y0 = match.level.biome === 'creek' ? 250 : 28
  for (let x = 20; x < WORLD.w; x += 26) {
    const y = y0 + Math.sin(x * 0.02) * 10
    if (blocked(x, y, 50)) continue
    rock(ctx, x, y, 10 + rand() * 8)
  }
}

function wall(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.fillRect(2, 4, len, 6)
  ctx.fillStyle = '#b7aa9a'
  ctx.fillRect(0, -3, len, 8)
  ctx.strokeStyle = '#7a6e60'
  ctx.lineWidth = 1
  for (let i = 8; i < len; i += 10) {
    ctx.beginPath()
    ctx.moveTo(i, -3)
    ctx.lineTo(i, 5)
    ctx.stroke()
  }
  ctx.restore()
}

export function paintField(ctx: CanvasRenderingContext2D, match: Match) {
  const biome = match.level.id === 'kite' ? 'kite' : match.level.biome
  const seed = 400 + match.level.index * 131 + match.level.name.length * 17
  const rand = mulberry32(seed || 1)
  paintGrass(ctx, match.level.biome, match.level.id, seed)
  const shade = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h)
  shade.addColorStop(0, 'rgba(255,255,255,0.08)')
  shade.addColorStop(0.55, 'rgba(0,0,0,0)')
  shade.addColorStop(1, biome === 'night' ? 'rgba(0,0,0,0.28)' : 'rgba(20,36,12,0.14)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, WORLD.w, WORLD.h)
  ctx.save()
  for (let i = 0; i < 22; i++) {
    const x = rand() * WORLD.w
    const y = rand() * WORLD.h
    ctx.globalAlpha = 0.14 + rand() * 0.12
    ctx.fillStyle = rand() > 0.5 ? '#6aaa44' : '#3d782c'
    ctx.beginPath()
    ctx.ellipse(x, y, 40 + rand() * 90, 22 + rand() * 40, rand() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  if (biome === 'night') {
    const moon = ctx.createRadialGradient(150, 80, 8, 150, 80, 280)
    moon.addColorStop(0, 'rgba(230, 236, 210, 0.22)')
    moon.addColorStop(1, 'rgba(230, 236, 210, 0)')
    ctx.fillStyle = moon
    ctx.fillRect(0, 0, WORLD.w, WORLD.h)
  }
  if (match.level.biome === 'creek') {
    ctx.fillStyle = '#6a5848'
    ctx.fillRect(0, 300, WORLD.w, 170)
    for (let x = 0; x < WORLD.w; x += 18) {
      ctx.fillStyle = x % 36 === 0 ? '#8a7868' : '#5a4a3c'
      ctx.fillRect(x, 292 + Math.sin(x * 0.08) * 6, 16, 18)
      ctx.fillRect(x, 452 + Math.sin(x * 0.05) * 5, 16, 16)
    }
    ctx.fillStyle = '#2f86b0'
    ctx.fillRect(0, 330, WORLD.w, 110)
    ctx.fillStyle = 'rgba(210, 240, 255, 0.25)'
    for (let x = 20; x < WORLD.w; x += 64) {
      ctx.beginPath()
      ctx.ellipse(x, 380, 22, 4, 0.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const pts = match.level.points
  const dirt = biome === 'night' ? '#5a4a38' : biome === 'yarn' ? '#b89a6a' : '#c4925a'
  const edge = biome === 'night' ? '#2a241c' : '#5c3e24'
  strokeRoad(ctx, pts, 78, '#3a2c1c')
  strokeRoad(ctx, pts, 66, edge)
  strokeRoad(ctx, pts, 54, dirt)

  const path = match.level.path
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const side of [-1, 1] as const) {
    ctx.beginPath()
    let drawing = false
    const phase = rand() * 6
    for (let d = 0; d <= path.total; d += 7) {
      const p = pointAt(path, Math.min(path.total, d))
      const nx = Math.cos(p.angle + Math.PI / 2)
      const ny = Math.sin(p.angle + Math.PI / 2)
      const wobble = Math.sin(d * 0.07 + phase) * 2.4 + Math.sin(d * 0.19 + side) * 1.2
      const x = p.x + nx * (side * 12 + wobble)
      const y = p.y + ny * (side * 12 + wobble)
      const broken = Math.sin(d * 0.045 + side * 2 + phase) > 0.62
      if (broken) {
        drawing = false
        continue
      }
      if (!drawing) {
        ctx.moveTo(x, y)
        drawing = true
      } else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = 'rgba(74, 48, 24, 0.32)'
    ctx.lineWidth = 2.4
    ctx.stroke()
  }

  for (let i = 0; i < 36; i++) {
    const d = rand() * path.total
    const p = pointAt(path, d)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    const off = (rand() - 0.5) * 28
    ctx.fillStyle = rand() > 0.5 ? 'rgba(110, 82, 52, 0.55)' : 'rgba(70, 54, 36, 0.4)'
    ctx.beginPath()
    ctx.ellipse(p.x + nx * off, p.y + ny * off, 1 + rand() * 1.4, 0.7 + rand(), p.angle + rand(), 0, Math.PI * 2)
    ctx.fill()
  }

  for (let d = 10; d < path.total; d += 16) {
    if (rand() > 0.62) continue
    const p = pointAt(path, d)
    const side = rand() > 0.5 ? 1 : -1
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    const off = side * (30 + rand() * 8)
    ctx.fillStyle = rand() > 0.45 ? 'rgba(62, 120, 38, 0.9)' : 'rgba(36, 84, 26, 0.85)'
    ctx.beginPath()
    ctx.ellipse(p.x + nx * off, p.y + ny * off, 6 + rand() * 7, 2.4 + rand() * 2, p.angle + (rand() - 0.5) * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }

  if (match.level.biome === 'creek') {
    for (let d = 0; d < path.total; d += 14) {
      const p = pointAt(path, d)
      if (p.y < 328 || p.y > 442) continue
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle + Math.PI / 2)
      ctx.strokeStyle = '#8a5a32'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-22, 0)
      ctx.lineTo(22, 0)
      ctx.stroke()
      ctx.restore()
    }
  }

  const blocked = (x: number, y: number, pad: number) => {
    for (const s of match.level.samples) {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < pad * pad) return true
    }
    for (const slot of match.level.slots) {
      if ((slot.x - x) ** 2 + (slot.y - y) ** 2 < 54 * 54) return true
    }
    return x < 16 || y < 16 || x > WORLD.w - 16 || y > WORLD.h - 16
  }

  const speciesOff = ['round', 'pine', 'bush'] as const
  void speciesOff
  if (false) {
  const species = ['round', 'pine', 'bush'] as const
  const clusters = [
    [70, 70],
    [180, 90],
    [1120, 80],
    [1210, 180],
    [80, 620],
    [220, 650],
    [1080, 640],
    [1200, 540],
    [640, 40],
    [640, 680],
  ]
  for (const [cx, cy] of clusters) {
    const n = 4 + Math.floor(rand() * 3)
    for (let i = 0; i < n; i++) {
      const x = (cx ?? 0) + (rand() - 0.5) * 90
      const y = (cy ?? 0) + (rand() - 0.5) * 70
      if (blocked(x, y, 78)) continue
      const spec = species[Math.floor(rand() * species.length)] ?? 'round'
      tree(ctx, x, y, spec === 'bush' ? 18 + rand() * 10 : 28 + rand() * 18, biome, spec, rand)
    }
  }

  for (let i = 0; i < 8; i++) {
    const d = 80 + rand() * (path.total - 120)
    const p = pointAt(path, d)
    const side = rand() > 0.5 ? 1 : -1
    const dist = 120 + rand() * 40
    const x = p.x + Math.cos(p.angle + Math.PI / 2) * side * dist
    const y = p.y + Math.sin(p.angle + Math.PI / 2) * side * dist
    if (blocked(x, y, 24)) continue
    const roll = rand()
    if (biome === 'yarn') {
      if (roll > 0.66) hulk(ctx, x, y)
      else if (roll > 0.33) tires(ctx, x, y)
      else scrap(ctx, x, y)
    } else if (roll > 0.72) barrel(ctx, x, y)
    else if (roll > 0.48) hay(ctx, x, y)
    else if (roll > 0.24) crate(ctx, x, y)
    else log(ctx, x, y, rand)
  }
  }

  if (biome === 'yarn') {
    for (let i = 0; i < 10; i++) {
      const x = 60 + rand() * 1160
      const y = 50 + rand() * 620
      if (blocked(x, y, 40)) continue
      ctx.fillStyle = 'rgba(30, 24, 16, 0.35)'
      ctx.beginPath()
      ctx.ellipse(x, y, 18 + rand() * 16, 8 + rand() * 6, rand(), 0, Math.PI * 2)
      ctx.fill()
    }
  }

  void blocked
  for (const block of fieldBlocks(match)) {
    const spec = block.x % 2 ? 'pine' : 'round'
    tree(ctx, block.x, block.y, spec === 'pine' ? 26 : 22, biome, spec, rand)
  }
}

export interface FieldBlock {
  x: number
  y: number
  r: number
}

const coverCache = new Map<string, FieldBlock[]>()

export function fieldBlocks(match: Match): FieldBlock[] {
  const key = match.level.id === 'skirmish' ? match.level.name : match.level.id
  const hit = coverCache.get(key)
  if (hit) return hit
  const rand = mulberry32(900 + match.level.index * 17 + match.level.name.length)
  const spots = [
    [70, 48], [220, 48], [520, 48], [860, 48], [1180, 48],
    [48, 200], [48, 400], [48, 600],
    [1230, 180], [1230, 360], [1230, 560],
    [200, 680], [520, 680], [860, 680], [1100, 680],
    [400, 200], [700, 360], [500, 560],
  ]
  const out: FieldBlock[] = []
  const far = (x: number, y: number) => {
    for (const s of match.level.samples) {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < 120 * 120) return false
    }
    return x > 24 && y > 24 && x < WORLD.w - 24 && y < WORLD.h - 24
  }
  for (const [sx, sy] of spots) {
    const x = (sx ?? 0) + (rand() - 0.5) * 40
    const y = (sy ?? 0) + (rand() - 0.5) * 28
    if (!far(x, y)) continue
    out.push({ x, y, r: 28 })
  }
  coverCache.set(key, out)
  return out
}

const grassTiles = new Map<string, HTMLCanvasElement>()

export function paintGrassCover(ctx: CanvasRenderingContext2D, w: number, h: number, biome: string, id: string) {
  const key = `${biome}:${id}`
  let tile = grassTiles.get(key)
  if (!tile) {
    tile = document.createElement('canvas')
    tile.width = 160
    tile.height = 90
    const g = tile.getContext('2d')
    if (!g) return
    const full = document.createElement('canvas')
    full.width = WORLD.w
    full.height = WORLD.h
    const fg = full.getContext('2d')
    if (!fg) return
    paintGrass(fg, biome, id, 400 + id.length * 17)
    g.imageSmoothingEnabled = true
    g.drawImage(full, 0, 0, 160, 90)
    grassTiles.set(key, tile)
  }
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(tile, 0, 0, w, h)
}

export interface FieldProp {
  name: SpriteName
  x: number
  y: number
  h: number
}

const propCache = new Map<string, FieldProp[]>()

export function fieldProps(match: Match): FieldProp[] {
  const key = match.level.id === 'skirmish' ? match.level.name : match.level.id
  const hit = propCache.get(key)
  if (hit) return hit
  const rand = mulberry32(900 + match.level.index * 17 + match.level.name.length)
  const biome = match.level.id === 'kite' ? 'kite' : match.level.biome
  const pool: SpriteName[] =
    biome === 'yarn' ? ['tire-a', 'tire-c', 'barrel-a', 'crate-a', 'hulk', 'hay-a', 'bush']
    : biome === 'night' ? ['pine-a', 'pine-b', 'rocks', 'tree-m', 'bush']
    : biome === 'creek' ? ['pine-a', 'rocks', 'tree-l', 'bush', 'barrel-b']
    : biome === 'barley' ? ['hay-a', 'hay-b', 'tree-m', 'tree-s', 'crate-b', 'bush']
    : ['tree-l', 'tree-m', 'tree-s', 'bush', 'pine-b', 'rocks', 'crate-a']
  const spots = [
    [70, 60], [160, 90], [260, 50], [980, 60], [1100, 70], [1200, 160],
    [60, 300], [40, 480], [80, 620], [200, 660], [1000, 650], [1160, 560],
    [1220, 400], [640, 36], [640, 690],
  ]
  const props: FieldProp[] = []
  const far = (x: number, y: number) => {
    for (const s of match.level.samples) {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < 130 * 130) return false
    }
    return x > 20 && y > 20 && x < WORLD.w - 20 && y < WORLD.h - 20
  }
  for (const [sx, sy] of spots) {
    for (let i = 0; i < 4; i++) {
      const x = (sx ?? 0) + (rand() - 0.5) * 70
      const y = (sy ?? 0) + (rand() - 0.5) * 50
      if (!far(x, y)) continue
      const name = pool[Math.floor(rand() * pool.length)] ?? 'bush'
      const h = name.startsWith('tree') ? 84 : name.startsWith('pine') ? 92 : name === 'hulk' ? 42 : name === 'rocks' ? 54 : 48
      props.push({ name, x, y, h })
    }
  }
  propCache.set(key, props)
  return props
}
