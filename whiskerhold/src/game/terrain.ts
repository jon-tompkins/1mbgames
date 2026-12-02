import { distToPath, mulberry32, pointAt, WORLD, type Path } from './geom'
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

function dunes(ctx: CanvasRenderingContext2D, rand: () => number) {
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < 16; i++) {
    const y = 30 + rand() * (WORLD.h - 60)
    const dark = rand() > 0.5
    ctx.strokeStyle = dark ? 'rgba(92, 70, 40, 0.16)' : 'rgba(214, 186, 132, 0.2)'
    ctx.lineWidth = 2 + rand() * 2
    ctx.beginPath()
    let x = -20
    ctx.moveTo(x, y)
    while (x < WORLD.w + 20) {
      const span = 70 + rand() * 50
      ctx.quadraticCurveTo(x + span * 0.5, y + (rand() - 0.5) * 16, x + span, y + (rand() - 0.5) * 6)
      x += span
    }
    ctx.stroke()
  }
  ctx.restore()
}

function groundMarks(ctx: CanvasRenderingContext2D, rand: () => number, path: Path) {
  for (let i = 0; i < 9; i++) {
    const x = rand() * WORLD.w
    const y = rand() * WORLD.h
    ctx.fillStyle = 'rgba(74, 54, 32, 0.14)'
    ctx.beginPath()
    ctx.ellipse(x, y, 40 + rand() * 70, 18 + rand() * 22, rand() * 1.2, 0, Math.PI * 2)
    ctx.fill()
    if (rand() > 0.4) {
      ctx.strokeStyle = 'rgba(62, 46, 28, 0.28)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x - 18, y)
      ctx.lineTo(x - 4, y + 6)
      ctx.lineTo(x + 10, y - 2)
      ctx.lineTo(x + 22, y + 5)
      ctx.stroke()
    }
  }
  for (let i = 0; i < 70; i++) {
    const x = 16 + rand() * (WORLD.w - 32)
    const y = 16 + rand() * (WORLD.h - 32)
    if (distToPath(path, { x, y }).d < 40) continue
    ctx.fillStyle = rand() > 0.5 ? 'rgba(90, 74, 52, 0.55)' : 'rgba(196, 176, 140, 0.7)'
    ctx.beginPath()
    ctx.ellipse(x, y, 1.4 + rand() * 1.6, 1 + rand(), rand(), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(86, 98, 52, 0.55)'
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  for (let i = 0; i < 40; i++) {
    const x = rand() * WORLD.w
    const y = rand() * WORLD.h
    if (distToPath(path, { x, y }).d < 50) continue
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 4, y - 7)
    ctx.moveTo(x + 3, y)
    ctx.lineTo(x + 7, y - 6)
    ctx.stroke()
  }
}

function gravel(ctx: CanvasRenderingContext2D, path: Path, rand: () => number) {
  for (let d = 0; d < path.total; d += 14) {
    const p = pointAt(path, d)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    for (const side of [-1, 1]) {
      if (rand() > 0.55) continue
      const off = 34 + rand() * 10
      const x = p.x + nx * side * off
      const y = p.y + ny * side * off
      ctx.fillStyle = 'rgba(86, 68, 44, 0.45)'
      ctx.fillRect(x, y, 1.6 + rand(), 1.4)
    }
  }
}

function strokeAlong(ctx: CanvasRenderingContext2D, path: Path, width: number, color: string) {
  ctx.beginPath()
  const start = pointAt(path, 0)
  ctx.moveTo(start.x, start.y)
  for (let d = 8; d <= path.total; d += 8) {
    const p = pointAt(path, Math.min(path.total, d))
    ctx.lineTo(p.x, p.y)
  }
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

function acacia(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  castShadow(ctx, x, y, r, r * 0.28)
  ctx.fillStyle = '#6a5438'
  ctx.fillRect(x - 2, y - r * 0.2, 4, r * 0.55)
  ctx.fillStyle = '#3e5a30'
  ctx.beginPath()
  ctx.ellipse(x, y - r * 0.15, r, r * 0.42, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#6e8450'
  ctx.beginPath()
  ctx.ellipse(x - r * 0.2, y - r * 0.28, r * 0.45, r * 0.16, -0.3, 0, Math.PI * 2)
  ctx.fill()
}

function boulder(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  castShadow(ctx, x, y, r, r * 0.35)
  ctx.fillStyle = '#6a6458'
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 0.72, 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8a8478'
  ctx.beginPath()
  ctx.ellipse(x - r * 0.2, y - r * 0.16, r * 0.4, r * 0.22, -0.4, 0, Math.PI * 2)
  ctx.fill()
}

function cluster(ctx: CanvasRenderingContext2D, x: number, y: number) {
  rock(ctx, x - 10, y + 2, 12)
  rock(ctx, x + 8, y - 2, 9)
  rock(ctx, x + 1, y + 8, 7)
}

function bags(ctx: CanvasRenderingContext2D, x: number, y: number) {
  castShadow(ctx, x, y, 16, 6)
  ctx.fillStyle = '#8a7a52'
  for (let i = 0; i < 3; i++) ctx.fillRect(x - 14 + i * 9, y - 5, 8, 12)
  ctx.fillStyle = '#a89468'
  ctx.fillRect(x - 8, y - 12, 16, 8)
}

function hulk(ctx: CanvasRenderingContext2D, x: number, y: number) {
  castShadow(ctx, x, y, 22, 8)
  ctx.fillStyle = '#5a4a38'
  ctx.beginPath()
  ctx.roundRect(x - 16, y - 8, 32, 16, 3)
  ctx.fill()
  ctx.fillStyle = '#3a342c'
  ctx.fillRect(x - 4, y - 5, 10, 8)
  ctx.strokeStyle = 'rgba(40, 28, 16, 0.5)'
  ctx.beginPath()
  ctx.moveTo(x - 10, y - 6)
  ctx.lineTo(x + 6, y + 4)
  ctx.stroke()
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

function alongPath(path: Path, step: number, fn: (x: number, y: number, nx: number, ny: number, d: number, angle: number) => void) {
  for (let d = 0; d <= path.total; d += step) {
    const p = pointAt(path, Math.min(path.total, d))
    fn(p.x, p.y, Math.cos(p.angle + Math.PI / 2), Math.sin(p.angle + Math.PI / 2), d, p.angle)
  }
}

function offsetStroke(ctx: CanvasRenderingContext2D, path: Path, off: (d: number) => number, width: number, color: string) {
  ctx.beginPath()
  let first = true
  alongPath(path, 8, (x, y, nx, ny, d) => {
    const o = off(d)
    if (first) ctx.moveTo(x + nx * o, y + ny * o)
    else ctx.lineTo(x + nx * o, y + ny * o)
    first = false
  })
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

function tireTracks(ctx: CanvasRenderingContext2D, path: Path, night: boolean) {
  const dark = night ? 'rgba(10, 8, 6, 0.22)' : 'rgba(110, 82, 48, 0.16)'
  const lite = night ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 240, 210, 0.12)'
  for (const base of [-12, 12]) {
    const wob = (d: number) => base + Math.sin(d * 0.009 + base) * 3 + Math.sin(d * 0.037) * 1.2
    offsetStroke(ctx, path, (d) => wob(d) + 2.5, 1.5, lite)
    offsetStroke(ctx, path, wob, 5, dark)
  }
}

function roadGrain(ctx: CanvasRenderingContext2D, path: Path, rand: () => number, night: boolean) {
  alongPath(path, 3, (x, y, nx, ny) => {
    for (let i = 0; i < 3; i++) {
      const o = (rand() - 0.5) * 66
      const along = (rand() - 0.5) * 3
      const px = x + nx * o + ny * along
      const py = y + ny * o - nx * along
      const light = rand() > 0.5
      ctx.fillStyle = night
        ? light ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)'
        : light ? 'rgba(250,236,200,0.3)' : 'rgba(110,84,50,0.22)'
      ctx.fillRect(px, py, 1 + rand() * 1.4, 1 + rand())
    }
  })
  for (let d = 30; d < path.total; d += 60 + rand() * 90) {
    const p = pointAt(path, d)
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    const o = (rand() - 0.5) * 40
    ctx.fillStyle = night ? 'rgba(0,0,0,0.12)' : 'rgba(140,108,66,0.14)'
    ctx.beginPath()
    ctx.ellipse(p.x + nx * o, p.y + ny * o, 10 + rand() * 14, 5 + rand() * 6, p.angle, 0, Math.PI * 2)
    ctx.fill()
  }
}

function paintAirLane(ctx: CanvasRenderingContext2D, match: Match, marks: boolean) {
  const path = match.level.air
  if (!marks) {
    ctx.beginPath()
    const start = pointAt(path, 0)
    ctx.moveTo(start.x, start.y)
    for (let d = 12; d <= path.total; d += 12) {
      const p = pointAt(path, Math.min(path.total, d))
      ctx.lineTo(p.x, p.y)
    }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(236, 226, 200, 0.09)'
    ctx.lineWidth = 26
    ctx.stroke()
    return
  }
  ctx.strokeStyle = 'rgba(244, 236, 214, 0.3)'
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let d = 50; d < path.total - 20; d += 120) {
    const p = pointAt(path, d)
    const c = Math.cos(p.angle)
    const s = Math.sin(p.angle)
    ctx.beginPath()
    ctx.moveTo(p.x - c * 4 - s * 6, p.y - s * 4 + c * 6)
    ctx.lineTo(p.x + c * 3, p.y + s * 3)
    ctx.lineTo(p.x - c * 4 + s * 6, p.y - s * 4 - c * 6)
    ctx.stroke()
  }
}

export function paintField(ctx: CanvasRenderingContext2D, match: Match) {
  const biome = match.level.id === 'kite' ? 'kite' : match.level.biome
  const seed = 400 + match.level.index * 131 + match.level.name.length * 17
  const rand = mulberry32(seed || 1)
  paintGrass(ctx, match.level.biome, match.level.id, seed)
  dunes(ctx, rand)
  groundMarks(ctx, rand, match.level.path)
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

  const road = match.level.path
  const night = biome === 'night'
  strokeAlong(ctx, road, 104, night ? 'rgba(20, 18, 14, 0.22)' : 'rgba(110, 86, 52, 0.16)')
  strokeAlong(ctx, road, 92, night ? 'rgba(20, 18, 14, 0.25)' : 'rgba(120, 94, 58, 0.24)')
  strokeAlong(ctx, road, 80, night ? '#352f27' : '#b99a6b')
  strokeAlong(ctx, road, 75, night ? '#3e382f' : '#caad7e')
  roadGrain(ctx, road, rand, night)
  tireTracks(ctx, road, night)
  gravel(ctx, road, rand)
  paintAirLane(ctx, match, false)

  for (const block of fieldBlocks(match)) {
    if (block.kind === 'rock') rock(ctx, block.x, block.y, 16 + (block.x % 7))
    else if (block.kind === 'boulder') boulder(ctx, block.x, block.y, 22 + (block.x % 8))
    else if (block.kind === 'cluster') cluster(ctx, block.x, block.y)
    else if (block.kind === 'bags') bags(ctx, block.x, block.y)
    else if (block.kind === 'hulk') hulk(ctx, block.x, block.y)
    else if (block.kind === 'barrel') barrel(ctx, block.x, block.y)
    else if (block.kind === 'palm') palm(ctx, block.x, block.y, 52 + (block.y % 14))
    else if (block.kind === 'acacia') acacia(ctx, block.x, block.y, 28 + (block.x % 8))
    else if (block.kind === 'pine') tree(ctx, block.x, block.y, 26, biome, 'pine', rand)
    else tree(ctx, block.x, block.y, 18 + (block.x % 6), biome, 'scrub', rand)
  }
  paintAirLane(ctx, match, true)
}

export interface FieldBlock {
  x: number
  y: number
  r: number
  kind: 'pine' | 'palm' | 'acacia' | 'scrub' | 'rock' | 'boulder' | 'cluster' | 'barrel' | 'bags' | 'hulk'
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
    if (distToPath(match.level.path, { x, y }).d < 84) return false
    if (distToPath(match.level.air, { x, y }).d < 48) return false
    for (const slot of match.level.slots) {
      if ((slot.x - x) ** 2 + (slot.y - y) ** 2 < 78 * 78) return false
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
    if (pinch) return roll > 0.55 ? 'scrub' : roll > 0.3 ? 'rock' : 'bags'
    return roll > 0.55 ? 'palm' : roll > 0.32 ? 'acacia' : roll > 0.18 ? 'boulder' : roll > 0.08 ? 'hulk' : 'cluster'
  }
  for (let y = 36; y < WORLD.h - 24; y += 46) {
    for (let x = 36; x < WORLD.w - 24; x += 50) {
      const px = x + (rand() - 0.5) * 30
      const py = y + (rand() - 0.5) * 24
      const along = distToPath(match.level.path, { x: px, y: py }).d
      if (along < 84) continue
      const pinch = along < 150
      if (pinch ? rand() > 0.55 : rand() > 0.22) continue
      const kind = pick(pinch)
      const radius = kind === 'boulder' || kind === 'cluster' || kind === 'pine' || kind === 'acacia' ? 24 : kind === 'hulk' ? 20 : 16
      if (!open(px, py, radius)) continue
      out.push({ x: px, y: py, r: radius, kind })
    }
  }
  const big: FieldBlock['kind'][] = ['palm', 'acacia', 'boulder', 'cluster', 'hulk']
  for (let i = 0; i < 48; i++) {
    const px = 40 + rand() * (WORLD.w - 80)
    const py = 36 + rand() * (WORLD.h - 72)
    const kind = big[Math.floor(rand() * big.length)] ?? 'palm'
    const radius = kind === 'hulk' ? 20 : 24
    if (!open(px, py, radius)) continue
    out.push({ x: px, y: py, r: radius, kind })
  }
  coverCache.set(key, out)
  return out
}
