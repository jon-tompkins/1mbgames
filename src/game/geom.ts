export interface Vec {
  x: number
  y: number
}

export interface PathPoint extends Vec {
  angle: number
}

export interface PathSeg {
  ax: number
  ay: number
  bx: number
  by: number
  len: number
  start: number
  angle: number
}

export interface Path {
  pts: Vec[]
  segs: PathSeg[]
  total: number
}

export const WORLD = { w: 1280, h: 720 }

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function dist2(a: Vec, b: Vec): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function wrapAngle(d: number): number {
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

export function buildPath(pts: Vec[]): Path {
  const segs: PathSeg[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (!a || !b) continue
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 0.001) continue
    segs.push({
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      len,
      start: total,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    })
    total += len
  }
  return { pts, segs, total }
}

export function pointAt(path: Path, d: number): PathPoint {
  if (path.segs.length === 0) return { x: 0, y: 0, angle: 0 }
  if (d <= 0) {
    const s = path.segs[0]!
    return { x: s.ax, y: s.ay, angle: s.angle }
  }
  if (d >= path.total) {
    const s = path.segs[path.segs.length - 1]!
    return { x: s.bx, y: s.by, angle: s.angle }
  }
  for (const s of path.segs) {
    if (d <= s.start + s.len) {
      const t = (d - s.start) / s.len
      return {
        x: s.ax + (s.bx - s.ax) * t,
        y: s.ay + (s.by - s.ay) * t,
        angle: s.angle,
      }
    }
  }
  const s = path.segs[path.segs.length - 1]!
  return { x: s.bx, y: s.by, angle: s.angle }
}

export function distToPath(path: Path, p: Vec): { d: number; x: number; y: number; along: number } {
  let best = Infinity
  let x = 0
  let y = 0
  let along = 0
  for (const s of path.segs) {
    const vx = s.bx - s.ax
    const vy = s.by - s.ay
    const t = clamp(((p.x - s.ax) * vx + (p.y - s.ay) * vy) / (s.len * s.len), 0, 1)
    const px = s.ax + vx * t
    const py = s.ay + vy * t
    const dd = Math.hypot(p.x - px, p.y - py)
    if (dd < best) {
      best = dd
      x = px
      y = py
      along = s.start + s.len * t
    }
  }
  return { d: best, x, y, along }
}

export function samplePath(path: Path, step: number): PathPoint[] {
  const out: PathPoint[] = []
  if (path.total <= 0) return out
  for (let d = 0; d <= path.total; d += step) out.push(pointAt(path, d))
  const last = pointAt(path, path.total)
  const prev = out[out.length - 1]
  if (!prev || prev.x !== last.x || prev.y !== last.y) out.push(last)
  return out
}

export function airOffset(path: Path, dist: number): number {
  const fade = Math.min(dist, Math.max(0, path.total - dist))
  if (fade >= 90) return 18
  return (18 * fade) / 90
}

export function sideLane(path: Path, dist: number, offset: number): PathPoint {
  const p = pointAt(path, dist)
  const back = pointAt(path, Math.max(0, dist - 90))
  const fore = pointAt(path, Math.min(path.total, dist + 90))
  const ang = Math.atan2(
    Math.sin(back.angle) + Math.sin(p.angle) + Math.sin(fore.angle),
    Math.cos(back.angle) + Math.cos(p.angle) + Math.cos(fore.angle),
  )
  const nx = Math.cos(ang + Math.PI / 2)
  const ny = Math.sin(ang + Math.PI / 2)
  return { x: p.x + nx * offset, y: p.y + ny * offset, angle: ang }
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
