/**
 * Top-down unit art. Every unit faces +x in local space.
 *
 * Shading follows one world light (upper left). Callers pass the world angle
 * of the local frame so highlights and cast shadows stay put while units turn.
 */
type Ctx = CanvasRenderingContext2D
type Tier = 0 | 1 | 2

const TAU = Math.PI * 2
const SUN_X = -0.6
const SUN_Y = -0.8

/** Light direction in local space (points toward the light). */
let LX = SUN_X
let LY = SUN_Y

function light(angle: number) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  LX = SUN_X * c + SUN_Y * s
  LY = -SUN_X * s + SUN_Y * c
}

/* ---------- colour ---------- */

const toneCache = new Map<string, string>()
function tone(hex: string, k: number): string {
  const key = hex + k
  const hit = toneCache.get(key)
  if (hit) return hit
  const n = parseInt(hex.slice(1), 16)
  let r = (n >> 16) & 255
  let g = (n >> 8) & 255
  let b = n & 255
  if (k >= 0) {
    r += (255 - r) * k
    g += (255 - g) * k
    b += (255 - b) * k
  } else {
    r *= 1 + k
    g *= 1 + k
    b *= 1 + k
  }
  const out = `rgb(${r | 0},${g | 0},${b | 0})`
  toneCache.set(key, out)
  return out
}

const INK = 'rgba(18,15,10,0.6)'

/* enemy palette: gunmetal with crimson markings */
const EH = '#6b6e64'
const ED = '#36382f'
const ER = '#9c2f25'
const GLASS = '#24343c'
const RUBBER = '#22211e'

/* friendly palette: olive drab with sand trim */
const FO = '#6f7650'
const FD = '#3c4130'
const FS = '#c7b27a'
const STEEL = '#5d625e'

/* ---------- primitives ---------- */

function sheen(ctx: Ctx, cx: number, cy: number, e: number, base: string) {
  const g = ctx.createLinearGradient(cx + LX * e, cy + LY * e, cx - LX * e, cy - LY * e)
  g.addColorStop(0, tone(base, 0.2))
  g.addColorStop(0.55, base)
  g.addColorStop(1, tone(base, -0.22))
  return g
}

function finish(ctx: Ctx, fill: string | CanvasGradient, line = 0.8) {
  ctx.fillStyle = fill
  ctx.fill()
  if (line > 0) {
    ctx.lineWidth = line
    ctx.strokeStyle = INK
    ctx.stroke()
  }
}

function plate(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, base: string, line = 0.8) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
  finish(ctx, sheen(ctx, x + w / 2, y + h / 2, Math.max(w, h) / 2, base), line)
}

function flat(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
  ctx.fillStyle = fill
  ctx.fill()
}

function poly(ctx: Ctx, pts: number[], mirror = false) {
  ctx.beginPath()
  ctx.moveTo(pts[0]!, pts[1]!)
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!)
  if (mirror) for (let i = pts.length - 2; i >= 0; i -= 2) ctx.lineTo(pts[i]!, -pts[i + 1]!)
  ctx.closePath()
}

function shape(ctx: Ctx, pts: number[], base: string, e: number, mirror = false, line = 0.8, cx = 0) {
  poly(ctx, pts, mirror)
  finish(ctx, sheen(ctx, cx, 0, e, base), line)
}

function disc(ctx: Ctx, x: number, y: number, r: number, base: string, line = 0.8) {
  const g = ctx.createRadialGradient(x + LX * r * 0.45, y + LY * r * 0.45, r * 0.1, x, y, r)
  g.addColorStop(0, tone(base, 0.25))
  g.addColorStop(0.6, base)
  g.addColorStop(1, tone(base, -0.3))
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  finish(ctx, g, line)
}

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fillStyle = fill
  ctx.fill()
}

function stroke(ctx: Ctx, pts: number[], width: number, color: string) {
  ctx.beginPath()
  ctx.moveTo(pts[0]!, pts[1]!)
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!)
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

/** Shadow from a silhouette path, offset away from the light. */
function cast(ctx: Ctx, depth: number, alpha: number, sil: () => void) {
  ctx.save()
  ctx.translate(-LX * depth, -LY * depth)
  sil()
  ctx.fillStyle = `rgba(30,20,8,${alpha})`
  ctx.fill()
  ctx.restore()
}

function barrel(ctx: Ctx, x: number, y: number, len: number, w: number, base: string, brake = 0) {
  plate(ctx, x, y - w / 2, len, w, w / 2, base, 0.7)
  if (brake > 0) plate(ctx, x + len - brake, y - w * 0.85, brake, w * 1.7, 0.8, tone(base, -0.15), 0.7)
  dot(ctx, x + len - 0.4, y, w * 0.28, 'rgba(0,0,0,0.65)')
}

function wheel(ctx: Ctx, x: number, y: number, len: number, w: number) {
  flat(ctx, x - len / 2, y - w / 2, len, w, w * 0.4, RUBBER)
  flat(ctx, x - len / 2 + 1, y - w * 0.15, len - 2, w * 0.3, 1, 'rgba(255,255,255,0.08)')
}

function tread(ctx: Ctx, x: number, y: number, len: number, w: number, time: number) {
  flat(ctx, x, y - w / 2, len, w, 1.5, RUBBER)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y - w / 2, len, w)
  ctx.clip()
  ctx.strokeStyle = 'rgba(150,140,115,0.28)'
  ctx.lineWidth = 0.9
  const step = 2.6
  const shift = (time * 18) % step
  ctx.beginPath()
  for (let i = x + len + shift - step; i > x; i -= step) {
    ctx.moveTo(i, y - w / 2)
    ctx.lineTo(i, y + w / 2)
  }
  ctx.stroke()
  ctx.restore()
}

function grille(ctx: Ctx, x: number, y: number, w: number, h: number, n: number) {
  flat(ctx, x, y, w, h, 0.8, 'rgba(0,0,0,0.28)')
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  for (let i = 1; i < n; i++) {
    const gx = x + (w * i) / n
    ctx.moveTo(gx, y + 0.6)
    ctx.lineTo(gx, y + h - 0.6)
  }
  ctx.stroke()
}

function hatch(ctx: Ctx, x: number, y: number, r: number, base: string) {
  disc(ctx, x, y, r, base, 0.6)
  ctx.beginPath()
  ctx.arc(x, y, r * 0.55, 0, TAU)
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'
  ctx.lineWidth = 0.6
  ctx.stroke()
}

function rotor(ctx: Ctx, x: number, y: number, r: number, blades: number, spin: number, width = 1.6) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(25,25,22,0.13)'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.fill()
  ctx.rotate(spin)
  ctx.fillStyle = 'rgba(25,25,22,0.55)'
  for (let i = 0; i < blades; i++) {
    ctx.rotate(TAU / blades)
    ctx.fillRect(0, -width / 2, r, width)
  }
  dot(ctx, 0, 0, width, '#2d2e2a')
  ctx.restore()
}

function star(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2
    const rr = i % 2 ? r * 0.45 : r
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

/* ---------- enemies ---------- */

interface Art {
  /** Builds the silhouette path (for shadows and hit flashes). */
  sil: (ctx: Ctx) => void
  draw: (ctx: Ctx, time: number) => void
  air?: boolean
  /** Rough half-length in local units, for health bar placement. */
  size: number
}

function buggy(ctx: Ctx, time: number) {
  for (const x of [-9, 9]) for (const y of [-8.5, 8.5]) wheel(ctx, x, y, 7.5, 4.2)
  shape(ctx, [-14, -7, 8, -7, 15, -4, 15, 4, 8, 7, -14, 7], EH, 15)
  grille(ctx, -14, -5, 3, 10, 3)
  flat(ctx, 5, -6.5, 1.6, 13, 0.5, ER)
  flat(ctx, -6, -5.2, 10, 10.4, 1.5, '#2b2d28')
  ctx.strokeStyle = '#1a1b18'
  ctx.lineWidth = 1.1
  ctx.strokeRect(-7, -6, 12, 12)
  stroke(ctx, [-7, -6, 5, 6], 0.8, '#1a1b18')
  disc(ctx, 0.5, -2.4, 2.1, '#4d5143', 0.5)
  disc(ctx, 0.5, 2.4, 2.1, '#4d5143', 0.5)
  const sw = Math.sin(time * 1.3) * 0.6
  ctx.save()
  ctx.translate(-9, 0)
  ctx.rotate(sw)
  barrel(ctx, 0, 0, 9, 1.4, '#2a2b27')
  disc(ctx, 0, 0, 2.4, '#3a3c35', 0.5)
  ctx.restore()
  dot(ctx, 14.4, -3.2, 0.9, '#f4ecc8')
  dot(ctx, 14.4, 3.2, 0.9, '#f4ecc8')
}

function bike(ctx: Ctx) {
  wheel(ctx, 8.5, 0, 7, 2.6)
  wheel(ctx, -8.5, 0, 7.5, 3.2)
  plate(ctx, -7, -2.4, 13, 4.8, 2, EH, 0.6)
  stroke(ctx, [5, -4.2, 5, 4.2], 1.1, '#1d1e1b')
  ctx.beginPath()
  ctx.ellipse(-1.5, 0, 4, 4.4, 0, 0, TAU)
  finish(ctx, sheen(ctx, -1.5, 0, 4.4, '#4d5040'), 0.6)
  stroke(ctx, [0, -3, 4.6, -3.8], 1.1, '#4d5040')
  stroke(ctx, [0, 3, 4.6, 3.8], 1.1, '#4d5040')
  disc(ctx, 1.2, 0, 2.4, ER, 0.6)
  flat(ctx, 2.2, -1.2, 0.9, 2.4, 0.4, GLASS)
}

function quad(ctx: Ctx) {
  for (const x of [-5.5, 5.5]) for (const y of [-6, 6]) wheel(ctx, x, y, 5.5, 3.2)
  plate(ctx, -7.5, -4.5, 15, 9, 2.5, EH, 0.7)
  ctx.strokeStyle = '#25261f'
  ctx.lineWidth = 0.7
  ctx.strokeRect(-7, -3.5, 3.5, 7)
  stroke(ctx, [4.5, -5, 4.5, 5], 1, '#1d1e1b')
  disc(ctx, 0, 0, 2.7, ER, 0.6)
}

function apc(ctx: Ctx) {
  for (const x of [-15, -6, 3, 12]) for (const y of [-9.6, 9.6]) wheel(ctx, x, y, 6.2, 3.4)
  shape(ctx, [-21, -9.5, 13, -9.5, 22, -5, 22, 0], EH, 22, true)
  shape(ctx, [13, -9, 21, -4.6, 21, 0], tone(EH, 0.08), 22, true, 0)
  grille(ctx, -20, -6, 4, 12, 4)
  plate(ctx, -14, -7, 6, 5.5, 1, tone(EH, -0.08), 0.6)
  plate(ctx, -14, 1.5, 6, 5.5, 1, tone(EH, -0.08), 0.6)
  flat(ctx, -4, -9.6, 7, 1.4, 0.5, ER)
  flat(ctx, -4, 8.2, 7, 1.4, 0.5, ER)
  barrel(ctx, 5, 0, 15, 2.2, '#34362f')
  disc(ctx, 2, 0, 5.6, tone(EH, -0.05))
  hatch(ctx, 0.5, -1.8, 1.8, tone(EH, 0.05))
}

interface TankSpec {
  len: number
  wid: number
  hull: string
  turretX: number
  turretW: number
  turretH: number
  gun: number
  gunW: number
  twin?: boolean
  era?: boolean
  skirt?: boolean
}

function tank(ctx: Ctx, time: number, s: TankSpec) {
  const tw = s.wid * 0.26
  const l = s.len / 2
  const w = s.wid / 2
  tread(ctx, -l, -w + tw / 2, s.len, tw, time)
  tread(ctx, -l, w - tw / 2, s.len, tw, time)
  if (s.skirt) {
    plate(ctx, -l + 2, -w - 0.4, s.len - 5, tw * 0.55, 0.8, tone(s.hull, -0.1), 0.6)
    plate(ctx, -l + 2, w - tw * 0.55 + 0.4, s.len - 5, tw * 0.55, 0.8, tone(s.hull, -0.1), 0.6)
  }
  const hw = w - tw * 0.55
  shape(ctx, [-l + 1, -hw, l - 5, -hw, l - 1, -hw + 3, l - 1, 0], s.hull, s.len / 2, true)
  stroke(ctx, [l - 5, -hw + 0.6, l - 5, hw - 0.6], 0.7, 'rgba(0,0,0,0.25)')
  grille(ctx, -l + 2.5, -hw + 2, s.len * 0.14, hw * 2 - 4, 5)
  if (s.era) {
    for (let x = -l + s.len * 0.28; x < l - 6; x += 4.2) {
      plate(ctx, x, -hw + 0.4, 3.4, 2.6, 0.5, tone(s.hull, 0.06), 0.5)
      plate(ctx, x, hw - 3, 3.4, 2.6, 0.5, tone(s.hull, 0.06), 0.5)
    }
  }
  flat(ctx, l - 12, -hw + 0.6, 2.2, hw * 2 - 1.2, 0.5, ER)
  const tx = s.turretX
  const gunAt = tx + s.turretW * 0.42
  if (s.twin) {
    barrel(ctx, gunAt, -s.gunW * 0.9, s.gun, s.gunW, '#30322b', 3)
    barrel(ctx, gunAt, s.gunW * 0.9, s.gun, s.gunW, '#30322b', 3)
  } else barrel(ctx, gunAt, 0, s.gun, s.gunW, '#30322b', s.gunW > 2.6 ? 3.5 : 2.5)
  const th = s.turretH / 2
  const tl = s.turretW / 2
  shape(ctx, [tx - tl, -th * 0.8, tx - tl * 0.6, -th, tx + tl * 0.55, -th, tx + tl, -th * 0.5, tx + tl, 0], tone(s.hull, 0.1), tl * 1.2, true, 0.8, tx)
  if (s.era) {
    for (let i = -1; i <= 1; i += 2) {
      plate(ctx, tx + tl * 0.1, i * th * 0.78 - 1.4, tl * 0.75, 2.8, 0.5, tone(s.hull, 0.1), 0.5)
    }
  }
  hatch(ctx, tx - tl * 0.35, -th * 0.38, Math.max(1.6, th * 0.28), tone(s.hull, 0.08))
  plate(ctx, tx - tl * 0.55, th * 0.2, tl * 0.4, th * 0.4, 0.6, tone(s.hull, -0.12), 0.5)
}

function truck(ctx: Ctx) {
  for (const x of [-14, -8]) for (const y of [-8.6, 8.6]) wheel(ctx, x, y, 5.6, 3.2)
  for (const y of [-8.6, 8.6]) wheel(ctx, 13, y, 5.6, 3.2)
  shape(ctx, [7, -8, 17, -8, 21, -5.5, 21, 0], EH, 10, true)
  flat(ctx, 16, -6.5, 2.4, 13, 0.6, GLASS)
  flat(ctx, 16.6, -5.8, 0.7, 5, 0.3, 'rgba(255,255,255,0.25)')
  plate(ctx, -21, -9, 27.5, 18, 1.5, '#cbc6b5')
  stroke(ctx, [-21, -3, 6.5, -3], 0.5, 'rgba(0,0,0,0.12)')
  stroke(ctx, [-21, 3, 6.5, 3], 0.5, 'rgba(0,0,0,0.12)')
  flat(ctx, -10.5, -5.5, 4, 11, 0.4, '#b03026')
  flat(ctx, -14, -2, 11, 4, 0.4, '#b03026')
  flat(ctx, -18.5, -7, 3, 2, 0.4, 'rgba(0,0,0,0.25)')
}

function propPlane(ctx: Ctx, time: number) {
  shape(ctx, [6, -2, 2, -17, -4, -17, -6, -2], '#6a6e62', 17, true)
  shape(ctx, [-11, -1.2, -13, -6.5, -17, -6.5, -17, 0], '#64685c', 8, true)
  ctx.beginPath()
  ctx.ellipse(1, 0, 16.5, 3.4, 0, 0, TAU)
  finish(ctx, sheen(ctx, 1, 0, 16, '#70746a'))
  ctx.beginPath()
  ctx.ellipse(3, 0, 3.6, 1.9, 0, 0, TAU)
  finish(ctx, sheen(ctx, 3, 0, 3.6, GLASS), 0.5)
  for (const y of [-11.5, 11.5]) {
    dot(ctx, -0.6, y, 2.4, '#f0ebe0')
    dot(ctx, -0.6, y, 1.4, ER)
  }
  rotor(ctx, 17.6, 0, 6.5, 3, time * 40, 1.2)
}

function jet(ctx: Ctx, time: number) {
  shape(ctx, [6, -2.2, -8, -15, -12, -15, -9.5, -2.2], '#5f6460', 17, true)
  shape(ctx, [-11, -2, -16.5, -7.5, -19, -7.5, -17, -1], '#5a5e58', 10, true)
  shape(ctx, [22, 0, 15, -2, 6, -3, -17, -3], '#666b65', 20, true)
  ctx.beginPath()
  ctx.ellipse(9, 0, 4.5, 1.7, 0, 0, TAU)
  finish(ctx, sheen(ctx, 9, 0, 4.5, GLASS), 0.5)
  flat(ctx, -8, -12.5, 2, 3, 0.4, ER)
  flat(ctx, -8, 9.5, 2, 3, 0.4, ER)
  const f = 0.75 + Math.sin(time * 40) * 0.25
  const g = ctx.createRadialGradient(-18, 0, 0.5, -18, 0, 6 * f)
  g.addColorStop(0, 'rgba(255,240,200,0.95)')
  g.addColorStop(0.4, 'rgba(255,150,60,0.7)')
  g.addColorStop(1, 'rgba(255,90,30,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(-20, 0, 6 * f, 2.6, 0, 0, TAU)
  ctx.fill()
}

function bomber(ctx: Ctx, time: number) {
  shape(ctx, [6, -3.5, 1, -30, -6, -30, -6, -3.5], '#64675e', 30, true)
  shape(ctx, [-18, -1.5, -21, -10, -26, -10, -26, 0], '#5e6158', 12, true)
  for (const y of [-11, -21, 11, 21]) {
    plate(ctx, 0, y - 2, 9, 4, 2, '#4e5149', 0.6)
    rotor(ctx, 10, y, 4.6, 3, time * 36 + y, 1)
  }
  ctx.beginPath()
  ctx.ellipse(0, 0, 25, 4.6, 0, 0, TAU)
  finish(ctx, sheen(ctx, 0, 0, 25, '#6c6f66'))
  ctx.beginPath()
  ctx.ellipse(21.5, 0, 3.2, 2.6, 0, 0, TAU)
  finish(ctx, sheen(ctx, 21.5, 0, 3, GLASS), 0.5)
  flat(ctx, 6, -1.2, 2.4, 2.4, 0.4, GLASS)
  for (const y of [-25, 25]) {
    dot(ctx, -2.5, y, 2.6, '#f0ebe0')
    dot(ctx, -2.5, y, 1.5, ER)
  }
}

function heli(ctx: Ctx, time: number) {
  plate(ctx, -19, -1.1, 17, 2.2, 1.1, '#53574c', 0.6)
  plate(ctx, -20, -4.2, 2.4, 8.4, 1, '#4c5046', 0.6)
  plate(ctx, -3, -8.5, 5, 17, 1.2, '#4c5046', 0.6)
  for (const y of [-8.5, 8.5]) disc(ctx, -0.5, y, 1.8, '#3a3c35', 0.5)
  ctx.beginPath()
  ctx.ellipse(3, 0, 11, 4.4, 0, 0, TAU)
  finish(ctx, sheen(ctx, 3, 0, 11, '#5c6054'))
  ctx.beginPath()
  ctx.ellipse(9, 0, 4.4, 2.8, 0, 0, TAU)
  finish(ctx, sheen(ctx, 9, 0, 4.4, GLASS), 0.5)
  flat(ctx, -6, -3.6, 1.8, 7.2, 0.4, ER)
  ctx.save()
  ctx.translate(-19, -5)
  ctx.rotate(time * 50)
  ctx.fillStyle = 'rgba(25,25,22,0.5)'
  ctx.fillRect(-3.5, -0.5, 7, 1)
  ctx.restore()
  rotor(ctx, 1.5, 0, 20, 4, time * 22, 1.5)
}

function blimp(ctx: Ctx, time: number) {
  shape(ctx, [-15, -5, -22, -12, -25, -12, -23, -3, -23, 0], '#8e8c80', 12, true)
  for (const y of [-11, 11]) {
    plate(ctx, -7, y - 1.6, 6, 3.2, 1.4, '#4e5149', 0.5)
    rotor(ctx, -7.5, y, 3.2, 2, time * 30, 0.8)
  }
  const g = ctx.createRadialGradient(LX * 8, LY * 4, 2, 0, 0, 22)
  g.addColorStop(0, '#d8d5c8')
  g.addColorStop(0.6, '#aaa799')
  g.addColorStop(1, '#6d6b62')
  ctx.beginPath()
  ctx.ellipse(0, 0, 23, 9.5, 0, 0, TAU)
  finish(ctx, g)
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'
  ctx.lineWidth = 0.6
  for (const x of [-12, -4, 4, 12]) {
    const h = 9.5 * Math.sqrt(1 - (x / 23) ** 2)
    stroke(ctx, [x, -h, x, h], 0.6, 'rgba(0,0,0,0.12)')
  }
  flat(ctx, 8, -8.6, 2.6, 17.2, 0.6, ER)
}

function commandCar(ctx: Ctx, time: number) {
  for (const x of [-12, -3, 11]) for (const y of [-10.4, 10.4]) wheel(ctx, x, y, 7, 4)
  shape(ctx, [-20, -10, 12, -10, 21, -6, 21, 0], '#5d6056', 21, true)
  shape(ctx, [12, -9.4, 20, -5.6, 20, 0], tone('#5d6056', 0.08), 21, true, 0)
  flat(ctx, 10, -7, 2, 14, 0.6, GLASS)
  grille(ctx, -19, -6.5, 4, 13, 4)
  plate(ctx, -10, -6.5, 14, 13, 1.5, '#43463e', 0.6)
  ctx.save()
  ctx.translate(-4, 0)
  ctx.rotate(time * 2)
  plate(ctx, -1, -5, 2, 10, 1, '#c9c5b6', 0.5)
  ctx.restore()
  disc(ctx, -4, 0, 1.6, '#30322b', 0.4)
  stroke(ctx, [-16, -8, -24, -14], 0.6, '#1a1a17')
  stroke(ctx, [-16, 8, -25, 12], 0.6, '#1a1a17')
  const flap = Math.sin(time * 9) * 1.2
  poly(ctx, [6, -9, 2, -11 + flap, -3, -9.8 - flap * 0.5, 0, -8])
  ctx.fillStyle = ER
  ctx.fill()
  flat(ctx, 6, -9.6, 5, 1.6, 0.5, ER)
  flat(ctx, 6, 8, 5, 1.6, 0.5, ER)
  barrel(ctx, 4, 3.5, 11, 1.6, '#2a2b27')
  disc(ctx, 4, 3.5, 2.4, '#3a3c35', 0.5)
}

function rocketCarrier(ctx: Ctx) {
  for (const x of [-22, -14, 6, 14]) for (const y of [-11.4, 11.4]) wheel(ctx, x, y, 7, 4)
  shape(ctx, [-29, -11, 18, -11, 29, -6, 29, 0], '#62655b', 29, true)
  flat(ctx, 21, -8, 2.4, 16, 0.6, GLASS)
  plate(ctx, 9, -9.5, 11, 19, 1.5, '#5a5d53', 0.6)
  plate(ctx, -27, -9.5, 32, 19, 1.5, '#474a42')
  for (let x = 0; x < 6; x++) {
    for (let y = 0; y < 4; y++) {
      dot(ctx, -23 + x * 5, -6 + y * 4, 1.6, '#1d1e1a')
      dot(ctx, -23.4 + x * 5, -6.4 + y * 4, 0.7, ER)
    }
  }
  flat(ctx, 6, -10.8, 2, 21.6, 0.5, ER)
}

const T_SHIELD: TankSpec = { len: 36, wid: 22, hull: '#686c60', turretX: -1, turretW: 13, turretH: 11, gun: 13, gunW: 1.6 }
const T_SPG: TankSpec = { len: 40, wid: 22, hull: EH, turretX: -6, turretW: 18, turretH: 15, gun: 25, gunW: 2.6 }
const T_MBT: TankSpec = { len: 46, wid: 26, hull: '#666a5f', turretX: -2, turretW: 20, turretH: 17, gun: 26, gunW: 3, skirt: true }
const T_BOSS1: TankSpec = { len: 54, wid: 32, hull: '#62665c', turretX: -9, turretW: 26, turretH: 22, gun: 34, gunW: 4.2, skirt: true }
const T_BOSS3: TankSpec = { len: 54, wid: 32, hull: '#63665b', turretX: -3, turretW: 24, turretH: 21, gun: 30, gunW: 3.6, era: true, skirt: true }

function fortress(ctx: Ctx, time: number) {
  tank(ctx, time, { len: 64, wid: 38, hull: '#5f6259', turretX: 6, turretW: 26, turretH: 22, gun: 32, gunW: 4, era: true, twin: true, skirt: true })
  ctx.save()
  ctx.translate(-16, 0)
  ctx.rotate(Math.sin(time * 0.8) * 0.5)
  barrel(ctx, 4, 0, 14, 2, '#30322b', 2)
  disc(ctx, 0, 0, 6.5, '#545850')
  hatch(ctx, -1.5, -1.5, 1.8, '#5f6359')
  ctx.restore()
  star(ctx, 6, 0, 3.2, ER)
}

const ENEMY_ART: Record<string, Art> = {
  scout: { size: 15, sil: (c) => roundSil(c, -15, -9, 30, 18, 4), draw: buggy },
  runner: { size: 12, sil: (c) => roundSil(c, -12.5, -4, 25, 8, 4), draw: bike },
  swarm: { size: 9, sil: (c) => roundSil(c, -9, -7.5, 18, 15, 3), draw: quad },
  armor: { size: 22, sil: (c) => roundSil(c, -21, -11, 43, 22, 3), draw: apc },
  shield: { size: 18, sil: (c) => roundSil(c, -18, -11, 36, 22, 2), draw: (c, t) => {
    tank(c, t, T_SHIELD)
    disc(c, -12, 0, 3.6, '#3c4a4c', 0.6)
    disc(c, -12, 0, 1.6, '#8fd6e0', 0)
  } },
  healer: { size: 21, sil: (c) => roundSil(c, -21, -10.5, 42, 21, 2), draw: truck },
  walker: { size: 20, sil: (c) => roundSil(c, -20, -11, 40, 22, 2), draw: (c, t) => tank(c, t, T_SPG) },
  heavy: { size: 23, sil: (c) => roundSil(c, -23, -13.4, 46, 26.8, 2), draw: (c, t) => tank(c, t, T_MBT) },
  flyer: { air: true, size: 17, sil: (c) => planeSil(c, 18, 17, 3.4), draw: propPlane },
  jet: { air: true, size: 20, sil: (c) => planeSil(c, 22, 15, 3), draw: jet },
  bomber: { air: true, size: 26, sil: (c) => planeSil(c, 25, 30, 4.6), draw: bomber },
  gyro: { air: true, size: 15, sil: (c) => roundSil(c, -20, -4.5, 34, 9, 4), draw: heli },
  balloon: { air: true, size: 23, sil: (c) => ellipseSil(c, 23, 9.5), draw: blimp },
  boss1: { size: 27, sil: (c) => roundSil(c, -27, -16.5, 54, 33, 2), draw: (c, t) => tank(c, t, T_BOSS1) },
  boss2: { size: 21, sil: (c) => roundSil(c, -20, -12.4, 41, 24.8, 3), draw: commandCar },
  boss3: { size: 27, sil: (c) => roundSil(c, -27, -16.5, 54, 33, 2), draw: (c, t) => tank(c, t, T_BOSS3) },
  boss4: { size: 29, sil: (c) => roundSil(c, -29, -13.4, 58, 26.8, 2), draw: rocketCarrier },
  boss5: { size: 32, sil: (c) => roundSil(c, -32, -19.5, 64, 39, 2), draw: fortress },
}

function roundSil(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function ellipseSil(ctx: Ctx, rx: number, ry: number) {
  ctx.beginPath()
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU)
}

function planeSil(ctx: Ctx, nose: number, span: number, body: number) {
  ctx.beginPath()
  ctx.ellipse(0, 0, nose, body, 0, 0, TAU)
  poly(ctx, [5, -2, 0, -span, -5, -span, -6, 0], true)
  ctx.moveTo(-nose * 0.6, 0)
  poly(ctx, [-nose * 0.62, -1, -nose * 0.78, -span * 0.36, -nose * 0.95, -span * 0.36, -nose * 0.95, 0], true)
}

/** Local half-length of an enemy before scaling. */
export function enemySize(kind: string): number {
  return ENEMY_ART[kind]?.size ?? 16
}

/**
 * Draw an enemy at the origin. `angle` is the world rotation already applied
 * to the context. `flash` (0..1) whitens the hull on a hit.
 */
export function drawEnemy(ctx: Ctx, kind: string, time: number, scale: number, angle: number, flash = 0, lift = 0) {
  const art = ENEMY_ART[kind] ?? ENEMY_ART.scout!
  light(angle)
  ctx.save()
  ctx.scale(scale, scale)
  if (art.air) cast(ctx, 14 + lift, 0.2, () => art.sil(ctx))
  else cast(ctx, 2.6, 0.38, () => art.sil(ctx))
  art.draw(ctx, time)
  if (flash > 0) {
    art.sil(ctx)
    ctx.fillStyle = `rgba(255,250,235,${Math.min(0.7, flash)})`
    ctx.fill()
  }
  ctx.restore()
}

/* ---------- towers ---------- */

function octagon(ctx: Ctx, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
}

function sandbags(ctx: Ctx, r: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU
    ctx.save()
    ctx.translate(Math.cos(a) * r, Math.sin(a) * r)
    ctx.rotate(a + Math.PI / 2)
    const len = ((TAU * r) / n) * 1.08
    plate(ctx, -len / 2, -2.6, len, 5.2, 2.4, i % 3 ? '#b49d70' : '#a8916a', 0.6)
    ctx.restore()
  }
}

/** Ground footprint radius of a tower base, before scaling. */
export function baseRadius(tier: Tier): number {
  return tier === 0 ? 18 : tier === 1 ? 19 : 21
}

/** Unrotated platform under a tower. Its look steps up with each tier. */
export function drawTowerBase(ctx: Ctx, kind: string, tier: Tier, scale: number, time: number) {
  light(0)
  ctx.save()
  ctx.scale(scale, scale)
  const r = baseRadius(tier)
  cast(ctx, 3, 0.3, () => {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
  })
  if (tier === 0) {
    disc(ctx, 0, 0, r - 3, '#8c7a58', 0)
    ctx.fillStyle = 'rgba(60,44,24,0.25)'
    ctx.beginPath()
    ctx.arc(0, 0, r - 6, 0, TAU)
    ctx.fill()
    sandbags(ctx, r - 3, 11)
  } else if (tier === 1) {
    octagon(ctx, r)
    finish(ctx, sheen(ctx, 0, 0, r, '#a9a291'), 1)
    octagon(ctx, r - 3.5)
    ctx.fillStyle = '#958e7e'
    ctx.fill()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8
      dot(ctx, Math.cos(a) * (r - 1.8), Math.sin(a) * (r - 1.8), 0.8, '#5f5a50')
    }
    stroke(ctx, [-r + 4, 4, r - 4, 4], 0.5, 'rgba(0,0,0,0.1)')
  } else {
    octagon(ctx, r)
    finish(ctx, sheen(ctx, 0, 0, r, '#8d8a7e'), 1)
    ctx.save()
    octagon(ctx, r - 0.8)
    ctx.clip()
    ctx.lineWidth = 2.4
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * TAU
      ctx.strokeStyle = i % 2 ? '#d8b23a' : '#2b2924'
      ctx.beginPath()
      ctx.arc(0, 0, r - 2, a0, a0 + TAU / 24)
      ctx.stroke()
    }
    ctx.restore()
    octagon(ctx, r - 4)
    finish(ctx, sheen(ctx, 0, 0, r, '#77746a'), 0.8)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8
      dot(ctx, Math.cos(a) * (r - 5.6), Math.sin(a) * (r - 5.6), 0.9, '#45433d')
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4
      const x = Math.cos(a) * (r + 0.5)
      const y = Math.sin(a) * (r + 0.5)
      disc(ctx, x, y, 2, '#4a4841', 0.6)
      const on = 0.55 + 0.45 * Math.sin(time * 3 + i * 1.7)
      dot(ctx, x, y, 1, `rgba(255,${kind === 'frost' ? 230 : 200},120,${on})`)
    }
  }
  if (tier > 0) {
    for (let i = 0; i < tier; i++) chevron(ctx, 0, r + 2.5 + i * 3.2)
  }
  ctx.restore()
}

function chevron(ctx: Ctx, x: number, y: number) {
  ctx.beginPath()
  ctx.moveTo(x - 4.5, y - 1.6)
  ctx.lineTo(x, y + 1.2)
  ctx.lineTo(x + 4.5, y - 1.6)
  ctx.lineTo(x + 4.5, y)
  ctx.lineTo(x, y + 2.8)
  ctx.lineTo(x - 4.5, y)
  ctx.closePath()
  ctx.fillStyle = '#f2cf5c'
  ctx.fill()
  ctx.lineWidth = 0.6
  ctx.strokeStyle = 'rgba(40,28,8,0.8)'
  ctx.stroke()
}

/** Where the barrel ends, in local units, for muzzle flashes. */
export function muzzleReach(kind: string, tier: Tier): number {
  const table: Record<string, [number, number, number]> = {
    crumb: [17, 20, 22],
    gatling: [15, 19, 20],
    frost: [14, 15, 17],
    mortar: [12, 12, 13],
    flak: [17, 18, 19],
    sniper: [22, 27, 31],
    sam: [12, 13, 14],
  }
  return table[kind]?.[tier] ?? 16
}

function cannon(ctx: Ctx, tier: Tier, kick: number) {
  const k = -kick * 4
  if (tier === 0) {
    barrel(ctx, 3 + k, 0, 14, 3, FD, 0)
    disc(ctx, 0, 0, 7.5, FO)
    hatch(ctx, -2.5, -2.2, 2, tone(FO, 0.06))
  } else if (tier === 1) {
    barrel(ctx, 4 + k, 0, 16, 3.4, FD, 3)
    plate(ctx, 9 + k, -2.2, 3, 4.4, 1, tone(FD, 0.1), 0.6)
    shape(ctx, [-9, -6, -5, -8, 5, -8, 9, -4, 9, 0], FO, 9, true)
    hatch(ctx, -3, -3, 2.2, tone(FO, 0.06))
    plate(ctx, -8, 2, 4, 4, 0.6, FD, 0.5)
  } else {
    barrel(ctx, 4 + k, -2.8, 18, 3, FD, 3)
    barrel(ctx, 4 + k * 0.6, 2.8, 18, 3, FD, 3)
    shape(ctx, [-11, -7, -7, -10, 6, -10, 11, -5, 11, 0], tone(FO, -0.04), 11, true)
    flat(ctx, -6, -10, 9, 1.4, 0.4, FS)
    hatch(ctx, -4, -3.8, 2.4, tone(FO, 0.06))
    hatch(ctx, -4, 3.8, 1.8, tone(FO, 0.06))
    grille(ctx, -10.5, -4, 2.6, 8, 3)
  }
}

function rotary(ctx: Ctx, y: number, len: number, spin: number, k: number) {
  plate(ctx, 4 + k, y - 3, len, 6, 1.6, '#2e302a', 0.6)
  for (let i = 0; i < 6; i++) {
    const a = spin + (i / 6) * TAU
    const z = Math.sin(a)
    if (z < -0.2) continue
    const by = y + Math.cos(a) * 2
    flat(ctx, 4.5 + k, by - 0.6, len - 1, 1.2, 0.6, z > 0.5 ? '#6a6c64' : '#4a4c46')
  }
  plate(ctx, 4 + k + len - 2, y - 3.3, 2, 6.6, 0.6, '#3a3c36', 0.5)
}

function gatling(ctx: Ctx, tier: Tier, kick: number, spin: number) {
  const k = -kick * 1.5
  if (tier === 0) {
    barrel(ctx, 3 + k, -1.8, 12, 1.5, FD)
    barrel(ctx, 3 + k, 1.8, 12, 1.5, FD)
    plate(ctx, -7, 3.5, 6, 4.4, 0.8, '#5c5a3e', 0.6)
    disc(ctx, 0, 0, 6, FO)
    dot(ctx, -1, 0, 1.6, FD)
  } else if (tier === 1) {
    rotary(ctx, 0, 15, spin, k)
    disc(ctx, -6, 6, 4, '#5c5a3e', 0.6)
    plate(ctx, -8, -6, 14, 12, 3, FO)
    flat(ctx, -6, -6, 8, 1.2, 0.4, FS)
    hatch(ctx, -3, 0, 2, tone(FO, 0.06))
  } else {
    rotary(ctx, -5, 16, spin, k)
    rotary(ctx, 5, 16, spin + 1, k)
    plate(ctx, -10, -9.5, 17, 19, 3.5, tone(FO, -0.04))
    flat(ctx, -8, -9.5, 10, 1.4, 0.4, FS)
    grille(ctx, -9.5, -4, 3, 8, 3)
    hatch(ctx, -2, 0, 2.4, tone(FO, 0.06))
    plate(ctx, -13, -7, 3.5, 5, 0.6, '#5c5a3e', 0.5)
    plate(ctx, -13, 2, 3.5, 5, 0.6, '#5c5a3e', 0.5)
  }
}

function cryoTank(ctx: Ctx, x: number, y: number, len: number, r: number) {
  plate(ctx, x, y - r, len, r * 2, r, '#d3dfe4', 0.7)
  stroke(ctx, [x + len * 0.3, y - r + 0.4, x + len * 0.3, y + r - 0.4], 0.8, 'rgba(60,90,110,0.45)')
  stroke(ctx, [x + len * 0.7, y - r + 0.4, x + len * 0.7, y + r - 0.4], 0.8, 'rgba(60,90,110,0.45)')
}

function frostGlow(ctx: Ctx, x: number, r: number, time: number) {
  const p = 0.75 + Math.sin(time * 5) * 0.25
  const g = ctx.createRadialGradient(x, 0, 0, x, 0, r * p)
  g.addColorStop(0, 'rgba(235,250,255,0.95)')
  g.addColorStop(0.5, 'rgba(140,215,245,0.45)')
  g.addColorStop(1, 'rgba(140,215,245,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, 0, r * p, 0, TAU)
  ctx.fill()
}

function cryo(ctx: Ctx, tier: Tier, time: number) {
  if (tier === 0) {
    cryoTank(ctx, -11, 0, 9, 3)
    shape(ctx, [4, -2.4, 13, -1.4, 13, 0], STEEL, 7, true)
    disc(ctx, 1, 0, 5.5, '#6c7a7e')
    frostGlow(ctx, 13.5, 3.5, time)
  } else if (tier === 1) {
    cryoTank(ctx, -12, -3.8, 10, 3)
    cryoTank(ctx, -12, 3.8, 10, 3)
    shape(ctx, [4, -3, 12, -2.4, 14.5, -3.6, 14.5, 0], STEEL, 8, true)
    plate(ctx, -5, -6, 11, 12, 3, '#6c7a7e')
    stroke(ctx, [-3, -6, -3, 6], 0.6, 'rgba(0,0,0,0.25)')
    frostGlow(ctx, 15, 4.4, time)
  } else {
    cryoTank(ctx, -13, -6.4, 10, 2.8)
    cryoTank(ctx, -13, 0, 10, 2.8)
    cryoTank(ctx, -13, 6.4, 10, 2.8)
    plate(ctx, 4, -2, 10, 4, 1, STEEL, 0.6)
    for (const x of [6, 9, 12]) plate(ctx, x, -3.6, 1.4, 7.2, 0.6, '#b07a3a', 0.4)
    ctx.beginPath()
    ctx.arc(15, 0, 4.4, 0, TAU)
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#8a9aa0'
    ctx.stroke()
    plate(ctx, -6, -8, 12, 16, 3.5, '#66757a')
    flat(ctx, -4, -8, 6, 1.4, 0.4, '#a8d8e8')
    hatch(ctx, -1, 0, 2.2, '#7a888c')
    frostGlow(ctx, 15, 6, time)
  }
}

function tube(ctx: Ctx, x: number, y: number, len: number, r: number) {
  plate(ctx, x, y - r, len, r * 2, r, FO, 0.7)
  disc(ctx, x + len - r * 0.5, y, r * 1.05, tone(FO, -0.1), 0.6)
  dot(ctx, x + len - r * 0.5, y, r * 0.7, '#12110d')
}

function mortar(ctx: Ctx, tier: Tier, kick: number) {
  const k = -kick * 2
  if (tier === 0) {
    disc(ctx, -2, 0, 6, '#4c4f44')
    stroke(ctx, [6, 0, 2, -6], 1, FD)
    stroke(ctx, [6, 0, 2, 6], 1, FD)
    tube(ctx, -3 + k, 0, 14, 2.8)
  } else if (tier === 1) {
    plate(ctx, -10, -8, 4.5, 5, 0.6, '#7a6440', 0.5)
    plate(ctx, -10, 3, 4.5, 5, 0.6, '#7a6440', 0.5)
    disc(ctx, -1, 0, 7.5, '#4c4f44')
    tube(ctx, -4 + k, -4, 15, 2.8)
    tube(ctx, -4 + k * 0.5, 4, 15, 2.8)
  } else {
    plate(ctx, -11, -10, 22, 20, 2, tone(FO, -0.06))
    flat(ctx, -11, -10, 22, 1.6, 0.5, FS)
    grille(ctx, -10, -6, 3, 12, 3)
    for (const y of [-5, 5]) for (const x of [0, 6.5]) {
      disc(ctx, x, y, 3.4, tone(FO, -0.15), 0.6)
      dot(ctx, x, y, 2.3 + (kick > 0.3 ? 0.4 : 0), '#12110d')
    }
  }
}

function flak(ctx: Ctx, tier: Tier, kick: number, time: number) {
  const k = -kick * 3
  if (tier === 0) {
    barrel(ctx, 2 + k, -2.2, 15, 1.8, FD, 2)
    barrel(ctx, 2 + k * 0.4, 2.2, 15, 1.8, FD, 2)
    disc(ctx, 0, 0, 6.5, FO)
    plate(ctx, -7, -7.5, 4, 3, 0.8, FD, 0.5)
    plate(ctx, -7, 4.5, 4, 3, 0.8, FD, 0.5)
  } else {
    for (const [y, d] of [[-5, 1], [-1.7, 0.5], [1.7, 0.8], [5, 0.3]] as const) barrel(ctx, 3 + k * d, y, 15, 1.6, FD, 2)
    ctx.beginPath()
    ctx.arc(-2, 0, 10.5, -0.95, 0.95)
    ctx.arc(-2, 0, 8, 0.95, -0.95, true)
    ctx.closePath()
    finish(ctx, sheen(ctx, 6, 0, 8, FO), 0.7)
    disc(ctx, -2, 0, 7, FO)
    hatch(ctx, -3, 0, 2, tone(FO, 0.06))
    if (tier === 2) {
      ctx.save()
      ctx.translate(-10, 0)
      ctx.rotate(time * 2.4)
      plate(ctx, -1.2, -5.5, 2.4, 11, 1, '#9aa09a', 0.5)
      ctx.restore()
      disc(ctx, -10, 0, 1.6, FD, 0.5)
    }
  }
}

function rifle(ctx: Ctx, tier: Tier, kick: number, time: number) {
  const k = -kick * 3
  if (tier === 0) {
    plate(ctx, -10 + k, -1.6, 9, 3.2, 1, '#5c4a32', 0.6)
    barrel(ctx, -1 + k, 0, 23, 1.6, FD, 1.6)
    plate(ctx, -3 + k, -3.4, 8, 1.8, 0.9, '#1d1e1a', 0.4)
    dot(ctx, 5 + k, -2.5, 0.8, '#bfe8ff')
    disc(ctx, -2, 0, 4.5, FO)
  } else if (tier === 1) {
    plate(ctx, -11 + k, -1.8, 9, 3.6, 1, FD, 0.6)
    barrel(ctx, -2 + k, 0, 29, 2, FD, 3)
    plate(ctx, -3 + k, -3.8, 9, 2, 1, '#1d1e1a', 0.4)
    dot(ctx, 6 + k, -2.8, 0.9, '#bfe8ff')
    plate(ctx, 3, -7, 2.6, 14, 1, FO, 0.6)
    disc(ctx, -3, 0, 5, FO)
  } else {
    plate(ctx, -12, -6, 10, 12, 2, '#4a5040')
    flat(ctx, -11, -4, 1.4, 8, 0.6, 'rgba(140,220,255,0.75)')
    barrel(ctx, -2 + k, -2, 33, 1.6, '#3a3d38')
    barrel(ctx, -2 + k, 2, 33, 1.6, '#3a3d38')
    for (const x of [6, 13, 20, 27]) plate(ctx, x + k, -3.8, 1.6, 7.6, 0.6, '#b07a3a', 0.4)
    plate(ctx, 1, -8, 2.6, 16, 1, FO, 0.6)
    disc(ctx, -4, 0, 5.4, FO)
    frostGlow(ctx, 31 + k, 2.6 + Math.sin(time * 9) * 0.6, time)
  }
}

function missile(ctx: Ctx, x: number, y: number, len: number, r: number) {
  plate(ctx, x, y - r, len, r * 2, r, '#d9d8cc', 0.6)
  flat(ctx, x + len - 3, y - r, 3, r * 2, r, '#7d8456')
  flat(ctx, x + 1, y - r - 1, 2, r * 2 + 2, 0.4, '#5a5f48')
}

function sam(ctx: Ctx, tier: Tier, time: number) {
  if (tier === 0) {
    disc(ctx, -2, 0, 5.5, FO)
    plate(ctx, -8, -6.4, 18, 2.2, 0.6, FD, 0.5)
    plate(ctx, -8, 4.2, 18, 2.2, 0.6, FD, 0.5)
    missile(ctx, -6, -5.3, 18, 1.5)
    missile(ctx, -6, 5.3, 18, 1.5)
  } else {
    const rows = tier === 1 ? 2 : 3
    const h = rows * 6 + 2
    if (tier === 2) {
      ctx.save()
      ctx.translate(-13, 0)
      ctx.rotate(Math.sin(time * 1.6) * 0.6)
      plate(ctx, -1.5, -7, 3, 14, 0.8, '#8c928a', 0.6)
      ctx.restore()
    }
    plate(ctx, -9, -h / 2, 20, h, 2, FO)
    flat(ctx, -9, -h / 2, 20, 1.4, 0.4, FS)
    for (let i = 0; i < rows; i++) {
      for (const x of [1.5, 7.5]) {
        const y = -h / 2 + 4 + i * 6
        disc(ctx, x, y, 2.5, tone(FO, -0.2), 0.5)
        dot(ctx, x, y, 1.6, '#e4e2d6')
        dot(ctx, x + 0.5, y - 0.4, 0.8, '#7d8456')
      }
    }
    grille(ctx, -8, -h / 2 + 2, 2.6, h - 4, 3)
  }
}

function crate(ctx: Ctx, x: number, y: number, w: number, h: number, wood = '#9a7a4c') {
  plate(ctx, x, y, w, h, 0.8, wood, 0.7)
  stroke(ctx, [x + 0.8, y + 0.8, x + w - 0.8, y + h - 0.8], 0.7, 'rgba(60,40,20,0.5)')
  stroke(ctx, [x + w - 0.8, y + 0.8, x + 0.8, y + h - 0.8], 0.7, 'rgba(60,40,20,0.5)')
}

function drum(ctx: Ctx, x: number, y: number) {
  disc(ctx, x, y, 2.7, '#4f5d3c', 0.6)
  ctx.beginPath()
  ctx.arc(x, y, 1.7, 0, TAU)
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'
  ctx.lineWidth = 0.5
  ctx.stroke()
  dot(ctx, x + 0.8, y - 0.8, 0.5, '#2a2a22')
}

function supply(ctx: Ctx, tier: Tier) {
  if (tier === 0) {
    plate(ctx, -11, -10, 22, 20, 1, '#7a6648', 0.6)
    crate(ctx, -10, -9, 9, 8.5)
    crate(ctx, 1, -9, 9, 8.5, '#8e7046')
    crate(ctx, -10, 0.5, 9, 8.5, '#8e7046')
    crate(ctx, 1, 0.5, 9, 8.5)
  } else if (tier === 1) {
    crate(ctx, -12, -11, 10, 9)
    crate(ctx, -1, -11, 10, 9, '#8e7046')
    crate(ctx, -12, -1, 10, 9, '#8e7046')
    drum(ctx, 4, 2)
    drum(ctx, 9.5, 2.6)
    drum(ctx, 6.5, 7.6)
    ctx.save()
    ctx.globalAlpha = 0.72
    ctx.beginPath()
    ctx.moveTo(-14, -6)
    ctx.quadraticCurveTo(-6, -15, 4, -12)
    ctx.quadraticCurveTo(12, -10, 8, -3)
    ctx.quadraticCurveTo(-2, 2, -14, -6)
    ctx.fillStyle = '#5b6440'
    ctx.fill()
    ctx.fillStyle = '#3e4530'
    for (let i = 0; i < 7; i++) dot(ctx, -9 + i * 2.6, -9 + (i % 3) * 1.6, 1.1, '#3e4530')
    ctx.restore()
  } else {
    plate(ctx, -15, -13, 18, 26, 1, '#7e817b')
    for (let x = -13; x < 3; x += 2.2) stroke(ctx, [x, -12.4, x, 12.4], 0.5, 'rgba(0,0,0,0.18)')
    stroke(ctx, [-6, -13, -6, 13], 1.2, 'rgba(255,255,255,0.22)')
    crate(ctx, 4, -12, 8.5, 8)
    crate(ctx, 4, -3.4, 8.5, 8, '#8e7046')
    drum(ctx, 7, 8.4)
    drum(ctx, 12.5, 8)
    flat(ctx, 3.5, 11.5, 11, 1.6, 0.4, '#d8b23a')
  }
}

function flag(ctx: Ctx, x: number, y: number, len: number, time: number) {
  const w = Math.sin(time * 4) * 1.5
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + len * 0.5, y - 1.5 + w, x + len, y + w * 0.6)
  ctx.lineTo(x + len, y + 6 + w * 0.6)
  ctx.quadraticCurveTo(x + len * 0.5, y + 4.5 + w, x, y + 6)
  ctx.closePath()
  finish(ctx, '#38608c', 0.6)
  star(ctx, x + len * 0.45, y + 3 + w * 0.6, 1.9, '#f2cf5c')
  disc(ctx, x, y + 0.2, 1.3, '#c9c4b4', 0.5)
}

function command(ctx: Ctx, tier: Tier, time: number) {
  if (tier >= 1) {
    plate(ctx, tier === 2 ? 1 : -10, tier === 2 ? 4 : 2, 9, 6, 1, FD, 0.6)
    dot(ctx, (tier === 2 ? 1 : -10) + 2, (tier === 2 ? 4 : 2) + 2, 0.7, '#7ae07a')
    stroke(ctx, [tier === 2 ? 9 : -2, tier === 2 ? 5 : 3, tier === 2 ? 14 : 4, tier === 2 ? -3 : -6], 0.6, '#1a1a17')
    dot(ctx, tier === 2 ? 14 : 4, tier === 2 ? -3 : -6, 0.9, '#c43a2a')
  }
  if (tier === 2) {
    shape(ctx, [-14, -10, -2, -10, -2, 10, -14, 10], '#646c48', 12, false)
    stroke(ctx, [-8, -10, -8, 10], 1.1, 'rgba(255,255,255,0.18)')
    stroke(ctx, [-14, -10, -8, -10, -2, -10], 0.5, 'rgba(0,0,0,0.3)')
    ctx.beginPath()
    ctx.ellipse(8, -7, 4.2, 3.2, -0.6, 0, TAU)
    finish(ctx, sheen(ctx, 8, -7, 4, '#c9c6ba'), 0.6)
    dot(ctx, 8, -7, 0.8, '#3a3a34')
  }
  disc(ctx, tier === 2 ? 3 : 0, tier === 2 ? 9 : 0, 2.6, '#6c6a60', 0.6)
  flag(ctx, tier === 2 ? 3 : 0, (tier === 2 ? 9 : 0) - 0.5, 13, time)
}

export function turretSpins(kind: string): boolean {
  return kind !== 'press' && kind !== 'banner'
}

/**
 * The rotating part of a tower at the origin. `angle` is the world rotation
 * already on the context; `kick` (0..1) is fresh recoil.
 */
export function drawTurret(ctx: Ctx, kind: string, tier: Tier, time: number, scale: number, angle: number, kick = 0) {
  light(angle)
  ctx.save()
  ctx.scale(scale, scale)
  switch (kind) {
    case 'crumb':
      cannon(ctx, tier, kick)
      break
    case 'gatling':
      gatling(ctx, tier, kick, time * (kick > 0 ? 30 : 4))
      break
    case 'frost':
      cryo(ctx, tier, time)
      break
    case 'mortar':
      mortar(ctx, tier, kick)
      break
    case 'flak':
      flak(ctx, tier, kick, time)
      break
    case 'sniper':
      rifle(ctx, tier, kick, time)
      break
    case 'sam':
      sam(ctx, tier, time)
      break
    case 'press':
      supply(ctx, tier)
      break
    default:
      command(ctx, tier, time)
  }
  ctx.restore()
}

/** Icons and previews: a tier-0 tower on its base, or an enemy. */
export function drawUnit(ctx: Ctx, id: string, time: number, scale = 1, angle = -0.5, tier: Tier = 0) {
  if (ENEMY_ART[id]) {
    ctx.save()
    ctx.rotate(angle)
    drawEnemy(ctx, id, time, scale * 0.85, angle)
    ctx.restore()
    return
  }
  drawTowerBase(ctx, id, tier, scale, time)
  ctx.save()
  const a = turretSpins(id) ? angle : 0
  ctx.rotate(a)
  drawTurret(ctx, id, tier, time, scale, a)
  ctx.restore()
}
