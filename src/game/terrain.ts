import { mulberry32, pointAt, WORLD, type Vec } from './geom'
import type { Match } from './types'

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
  if (biome === 'yarn') return ['#6a6848', '#908c64', '#5a5040']
  if (biome === 'night') return ['#12282e', '#1e4048', '#2a5048']
  return ['#4e8a34', '#74b84e', '#3e742c']
}

function paintGrass(ctx: CanvasRenderingContext2D, biome: string, id: string, seed: number) {
  const [lo, hi, alt] = grassColors(biome, id)
  const w = 160
  const h = 90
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
      const edge = x < 3 || y < 2 || x > w - 4 || y > h - 3
      const t = edge ? 0.35 : dirt > 0.74 ? 0.55 : n
      const from = edge ? A : dirt > 0.74 ? B : A
      const to = edge ? [28, 20, 12] : dirt > 0.74 ? C : B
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

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, kind: string, rand: () => number) {
  ctx.fillStyle = 'rgba(20, 16, 10, 0.28)'
  ctx.beginPath()
  ctx.ellipse(x + r * 0.45, y + r * 0.55, r * 0.95, r * 0.42, 0, 0, Math.PI * 2)
  ctx.fill()
  const trunk = kind === 'night' ? '#2a2420' : '#6b4428'
  ctx.fillStyle = trunk
  ctx.fillRect(x - 2, y - 2, 4, r * 0.45)
  const leaves =
    kind === 'night' ? ['#1a4038', '#143028']
    : kind === 'barley' ? ['#8aaa48', '#c2b25a']
    : kind === 'yarn' ? ['#6a6844', '#8a7048']
    : kind === 'kite' ? ['#3e8a34', '#8ec85a']
    : ['#2f6e28', '#4e9438', '#6aaa48']
  for (let i = 0; i < 3; i++) {
    const ox = (rand() - 0.5) * r * 0.7
    const oy = (rand() - 0.6) * r * 0.5
    ctx.fillStyle = leaves[i % leaves.length] ?? '#3f8f32'
    ctx.beginPath()
    ctx.arc(x + ox, y + oy, r * (0.55 + rand() * 0.35), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.beginPath()
  ctx.arc(x - r * 0.25, y - r * 0.35, r * 0.28, 0, Math.PI * 2)
  ctx.fill()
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
  const dirt = biome === 'night' ? '#5a4a38' : '#c4925a'
  const edge = biome === 'night' ? '#3a3024' : '#7a5430'
  const inner = biome === 'night' ? '#8a7058' : '#e4c48a'
  strokeRoad(ctx, pts, 62, edge)
  strokeRoad(ctx, pts, 48, dirt)
  strokeRoad(ctx, pts, 18, inner)

  const path = match.level.path
  ctx.strokeStyle = 'rgba(70, 42, 18, 0.35)'
  ctx.lineWidth = 2
  ctx.setLineDash([8, 10])
  ctx.beginPath()
  for (let d = 0; d < path.total; d += 10) {
    const p = pointAt(path, d)
    const x = p.x + Math.cos(p.angle + Math.PI / 2) * 8
    const y = p.y + Math.sin(p.angle + Math.PI / 2) * 8
    if (d === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.beginPath()
  for (let d = 0; d < path.total; d += 10) {
    const p = pointAt(path, d)
    const x = p.x - Math.cos(p.angle + Math.PI / 2) * 8
    const y = p.y - Math.sin(p.angle + Math.PI / 2) * 8
    if (d === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.setLineDash([])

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

  for (let d = 12; d < path.total; d += 16) {
    const p = pointAt(path, d)
    const side = rand() > 0.5 ? 1 : -1
    const ox = Math.cos(p.angle + Math.PI / 2) * side * (4 + rand() * 12)
    const oy = Math.sin(p.angle + Math.PI / 2) * side * (4 + rand() * 12)
    ctx.fillStyle = rand() > 0.6 ? 'rgba(90,60,30,0.45)' : 'rgba(255,236,200,0.35)'
    ctx.beginPath()
    ctx.ellipse(p.x + ox, p.y + oy, 1.4 + rand() * 1.6, 1, p.angle, 0, Math.PI * 2)
    ctx.fill()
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

  for (let d = 70; d < path.total - 40; d += 110) {
    const p = pointAt(path, d)
    const side = rand() > 0.5 ? 1 : -1
    const nx = Math.cos(p.angle + Math.PI / 2)
    const ny = Math.sin(p.angle + Math.PI / 2)
    const cx = p.x + nx * side * (100 + rand() * 40)
    const cy = p.y + ny * side * (100 + rand() * 40)
    if (blocked(cx, cy, 36)) continue
    const count = 2 + Math.floor(rand() * 3)
    for (let i = 0; i < count; i++) {
      const x = cx + (rand() - 0.5) * 46
      const y = cy + (rand() - 0.5) * 36
      if (blocked(x, y, 28)) continue
      tree(ctx, x, y, 26 + rand() * 16, biome, rand)
    }
    if (rand() > 0.45) wall(ctx, cx - nx * 20, cy - ny * 10, p.angle, 36 + rand() * 30)
  }

  for (let i = 0; i < 14; i++) {
    const d = 80 + rand() * (path.total - 120)
    const p = pointAt(path, d)
    const side = rand() > 0.5 ? 1 : -1
    const dist = 70 + rand() * 30
    const x = p.x + Math.cos(p.angle + Math.PI / 2) * side * dist
    const y = p.y + Math.sin(p.angle + Math.PI / 2) * side * dist
    if (blocked(x, y, 24)) continue
    const roll = rand()
    if (biome === 'yarn' || roll > 0.82) tires(ctx, x, y)
    else if (biome === 'barley' || roll > 0.55) hay(ctx, x, y)
    else if (roll > 0.3) crate(ctx, x, y)
    else rock(ctx, x, y, 8 + rand() * 6)
  }

  if (biome === 'barley') {
    for (let i = 0; i < 18; i++) {
      const x = 40 + rand() * 1200
      const y = 40 + rand() * 640
      if (blocked(x, y, 30)) continue
      ctx.strokeStyle = '#e6d078'
      ctx.lineWidth = 1.4
      for (let k = 0; k < 5; k++) {
        ctx.beginPath()
        ctx.moveTo(x + k * 3, y)
        ctx.quadraticCurveTo(x + k * 3 + 2, y - 10, x + k * 3, y - 16)
        ctx.stroke()
      }
    }
  }

  const vignette = ctx.createRadialGradient(640, 360, 280, 640, 360, 820)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(20, 14, 8, 0.28)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, WORLD.w, WORLD.h)
}
