import { ENEMIES } from './content'
import type { ActorId, Emote, EnemyId, SceneId, TowerId } from './types'

type Ctx = CanvasRenderingContext2D

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function mix(hex: string, to: string, t: number): string {
  const a = rgb(hex)
  const b = rgb(to)
  const c = a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * t))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

function fillStroke(ctx: Ctx, fill: string, stroke = '#2a1d14', width = 3) {
  ctx.fillStyle = fill
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.fill()
  ctx.stroke()
}

function ear(ctx: Ctx, x: number, y: number, r: number, fur: string, tilt: number) {
  ctx.beginPath()
  ctx.ellipse(x, y, r * 0.62, r, tilt, 0, Math.PI * 2)
  fillStroke(ctx, fur, '#2a1d14', 3)
  ctx.beginPath()
  ctx.ellipse(x + Math.cos(tilt) * 2, y + 3, r * 0.32, r * 0.48, tilt, 0, Math.PI * 2)
  ctx.fillStyle = '#f4a3b8'
  ctx.fill()
}

function eye(ctx: Ctx, x: number, y: number, emote: Emote, blink: boolean, cat = false) {
  ctx.strokeStyle = '#2a1d14'
  ctx.lineWidth = 2
  if (blink) {
    ctx.beginPath()
    ctx.moveTo(x - 6, y)
    ctx.quadraticCurveTo(x, y + 3, x + 6, y)
    ctx.stroke()
    return
  }
  ctx.fillStyle = '#fffaf2'
  ctx.beginPath()
  if (emote === 'happy') ctx.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2)
  else if (cat && emote === 'smug') ctx.ellipse(x, y, 7, 3.2, -0.4, 0, Math.PI * 2)
  else ctx.ellipse(x, y, cat ? 6.5 : 6.5, cat ? 7.5 : 7.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  if (emote === 'happy') return
  ctx.fillStyle = '#24170f'
  ctx.beginPath()
  ctx.arc(x + (emote === 'worry' ? -1 : 1.4), y + 0.6, cat ? 2.6 : 2.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(x + 3, y - 1.4, 1.15, 0, Math.PI * 2)
  ctx.fill()
}

function brow(ctx: Ctx, x: number, y: number, emote: Emote) {
  ctx.strokeStyle = '#3a2718'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (emote === 'mad' || emote === 'shout') {
    ctx.moveTo(x - 8, y - 2)
    ctx.lineTo(x + 8, y + 3)
  } else if (emote === 'worry') {
    ctx.moveTo(x - 8, y + 3)
    ctx.quadraticCurveTo(x, y - 4, x + 8, y + 2)
  } else if (emote === 'smug') {
    ctx.moveTo(x - 7, y + 2)
    ctx.quadraticCurveTo(x + 2, y - 4, x + 8, y - 1)
  } else {
    ctx.moveTo(x - 7, y)
    ctx.lineTo(x + 7, y)
  }
  ctx.stroke()
}

function mouth(ctx: Ctx, x: number, y: number, emote: Emote) {
  ctx.strokeStyle = '#6d3540'
  ctx.fillStyle = '#c45a68'
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (emote === 'happy') {
    ctx.moveTo(x - 8, y)
    ctx.quadraticCurveTo(x, y + 10, x + 9, y - 1)
    ctx.stroke()
  } else if (emote === 'smug') {
    ctx.moveTo(x - 5, y)
    ctx.quadraticCurveTo(x + 4, y + 6, x + 10, y - 2)
    ctx.stroke()
  } else if (emote === 'worry') {
    ctx.moveTo(x - 7, y + 4)
    ctx.quadraticCurveTo(x, y - 2, x + 7, y + 5)
    ctx.stroke()
  } else if (emote === 'mad') {
    ctx.moveTo(x - 7, y + 2)
    ctx.lineTo(x + 8, y + 2)
    ctx.stroke()
  } else if (emote === 'shout') {
    ctx.ellipse(x, y + 4, 6, 7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else {
    ctx.moveTo(x - 6, y + 2)
    ctx.quadraticCurveTo(x, y + 6, x + 7, y + 1)
    ctx.stroke()
  }
}

interface Look {
  fur: string
  cloth: string
  extra?: 'scarf' | 'bandana' | 'chain' | 'shawl' | 'cape' | 'vest'
  chubby?: boolean
  glasses?: boolean
}

function drawRat(ctx: Ctx, emote: Emote, look: Look, time: number) {
  const blink = emote !== 'shout' && time % 4.2 < 0.14
  const sway = Math.sin(time * 1.6) * 2
  ctx.save()
  ctx.translate(sway, 0)

  ctx.strokeStyle = '#e7a0b4'
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-16, -34)
  ctx.bezierCurveTo(-70, 6, -102, -70, -62, -112)
  ctx.stroke()

  ear(ctx, -26, -158, 24, look.fur, -0.5)

  ctx.beginPath()
  ctx.ellipse(0, -74, look.chubby ? 48 : 40, look.chubby ? 54 : 46, 0, 0, Math.PI * 2)
  fillStroke(ctx, look.cloth, '#2a1d14', 4)
  ctx.beginPath()
  ctx.ellipse(8, -70, 16, 24, 0.1, 0, Math.PI * 2)
  ctx.fillStyle = '#ffe3c2'
  ctx.fill()

  ctx.fillStyle = look.fur
  ctx.beginPath()
  ctx.ellipse(-16, -28, 12, 7, 0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(14, -26, 12, 7, -0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#2a1d14'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.strokeStyle = look.fur
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(22, -96)
  ctx.quadraticCurveTo(48, -70, 36, -40)
  ctx.stroke()
  ctx.fillStyle = look.fur
  ctx.beginPath()
  ctx.arc(36, -36, 7, 0, Math.PI * 2)
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(16, -142, 38, 32, 0.08, 0, Math.PI * 2)
  fillStroke(ctx, look.fur, '#2a1d14', 4)
  ear(ctx, 4, -176, 26, look.fur, -0.2)

  ctx.beginPath()
  ctx.ellipse(46, -136, 16, 12, 0.2, 0, Math.PI * 2)
  fillStroke(ctx, mix(look.fur, '#ffe7d0', 0.45), '#2a1d14', 3)
  ctx.fillStyle = '#e48aa0'
  ctx.beginPath()
  ctx.ellipse(58, -136, 5, 4, 0.2, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = 'rgba(244, 140, 150, 0.45)'
  ctx.beginPath()
  ctx.ellipse(28, -128, 7, 4, 0, 0, Math.PI * 2)
  ctx.fill()

  eye(ctx, 30, -150, emote, blink)
  brow(ctx, 30, -164, emote)
  mouth(ctx, 40, -128, emote)

  ctx.strokeStyle = 'rgba(80, 50, 40, 0.7)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(52, -140)
  ctx.lineTo(78, -148)
  ctx.moveTo(52, -136)
  ctx.lineTo(80, -136)
  ctx.moveTo(52, -132)
  ctx.lineTo(76, -126)
  ctx.stroke()

  if (look.extra === 'scarf') {
    ctx.fillStyle = '#f2c14a'
    ctx.beginPath()
    ctx.ellipse(8, -108, 18, 7, 0.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#8a6420'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = '#e0ae3a'
    ctx.beginPath()
    ctx.moveTo(2, -106)
    ctx.lineTo(10, -106)
    ctx.lineTo(6, -78)
    ctx.closePath()
    ctx.fill()
  } else if (look.extra === 'bandana') {
    ctx.fillStyle = '#2f9d62'
    ctx.beginPath()
    ctx.ellipse(8, -108, 16, 6, 0.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(14, -108)
    ctx.lineTo(24, -96)
    ctx.lineTo(12, -98)
    ctx.fill()
  } else if (look.extra === 'chain') {
    ctx.strokeStyle = '#e6c15a'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(6, -96, 14, 0.2, 2.2)
    ctx.stroke()
    ctx.fillStyle = '#f0d36a'
    ctx.beginPath()
    ctx.arc(18, -88, 5, 0, Math.PI * 2)
    ctx.fill()
  } else if (look.extra === 'shawl') {
    ctx.fillStyle = '#7d4c86'
    ctx.beginPath()
    ctx.moveTo(-28, -100)
    ctx.quadraticCurveTo(0, -70, 30, -104)
    ctx.quadraticCurveTo(8, -60, -30, -96)
    ctx.fill()
  }
  if (look.glasses) {
    ctx.strokeStyle = '#3a2a22'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(26, -150, 9, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(35, -150)
    ctx.lineTo(46, -148)
    ctx.stroke()
  }
  ctx.restore()
}

function drawCatPortrait(ctx: Ctx, emote: Emote, look: Look, time: number) {
  const blink = emote !== 'shout' && time % 3.6 < 0.12
  const sway = Math.sin(time * 1.3) * 1.5
  ctx.save()
  ctx.translate(sway, 0)
  if (look.extra === 'cape') {
    ctx.fillStyle = '#9e2430'
    ctx.beginPath()
    ctx.moveTo(-10, -150)
    ctx.quadraticCurveTo(-70, -40, -20, 0)
    ctx.lineTo(30, -10)
    ctx.quadraticCurveTo(-10, -80, 10, -150)
    ctx.fill()
    ctx.strokeStyle = '#5c121c'
    ctx.lineWidth = 3
    ctx.stroke()
  }

  ctx.strokeStyle = look.fur
  ctx.lineWidth = 10
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-8, -40)
  ctx.quadraticCurveTo(-40, -20, -36, -78)
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(0, -70, look.chubby ? 46 : 38, 50, 0, 0, Math.PI * 2)
  fillStroke(ctx, look.cloth, '#2a1d14', 4)
  ctx.beginPath()
  ctx.ellipse(4, -66, 16, 26, 0, 0, Math.PI * 2)
  ctx.fillStyle = mix(look.fur, '#fff4e4', 0.55)
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(8, -150, 40, 34, 0, 0, Math.PI * 2)
  fillStroke(ctx, look.fur, '#2a1d14', 4)

  const earFur = look.fur
  ctx.beginPath()
  ctx.moveTo(-20, -168)
  ctx.lineTo(-34, -214)
  ctx.lineTo(2, -176)
  ctx.closePath()
  fillStroke(ctx, earFur, '#2a1d14', 3)
  ctx.beginPath()
  ctx.moveTo(10, -176)
  ctx.lineTo(18, -220)
  ctx.lineTo(40, -168)
  ctx.closePath()
  fillStroke(ctx, earFur, '#2a1d14', 3)
  ctx.fillStyle = '#f3a0b4'
  ctx.beginPath()
  ctx.moveTo(-16, -172)
  ctx.lineTo(-24, -200)
  ctx.lineTo(-2, -176)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(16, -176)
  ctx.lineTo(22, -204)
  ctx.lineTo(34, -170)
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(36, -146, 14, 10, 0.15, 0, Math.PI * 2)
  ctx.fillStyle = mix(look.fur, '#fff', 0.35)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e48aa0'
  ctx.beginPath()
  ctx.ellipse(46, -146, 4, 3, 0, 0, Math.PI * 2)
  ctx.fill()

  eye(ctx, 18, -156, emote, blink, true)
  brow(ctx, 18, -172, emote)
  mouth(ctx, 30, -136, emote)

  ctx.strokeStyle = 'rgba(60,40,30,0.75)'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(40, -150)
  ctx.lineTo(74, -158)
  ctx.moveTo(42, -146)
  ctx.lineTo(78, -146)
  ctx.moveTo(40, -142)
  ctx.lineTo(72, -134)
  ctx.stroke()

  if (look.extra === 'cape') {
    ctx.fillStyle = '#f0d36a'
    ctx.beginPath()
    ctx.arc(-2, -92, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#8a6420'
    ctx.stroke()
  } else if (look.extra === 'vest') {
    ctx.strokeStyle = '#d7dee8'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(-8, -100)
    ctx.lineTo(-8, -48)
    ctx.moveTo(12, -104)
    ctx.lineTo(8, -46)
    ctx.stroke()
  }
  ctx.restore()
}

const LOOKS: Record<ActorId, Look & { cat?: boolean }> = {
  brie: { fur: '#d08a52', cloth: '#3c6fbe', extra: 'scarf' },
  pip: { fur: '#e0a868', cloth: '#efd3a4', extra: 'bandana' },
  nib: { fur: '#b68455', cloth: '#8d3a3a', extra: 'chain', chubby: true },
  granny: { fur: '#cbb59a', cloth: '#6d4a86', extra: 'shawl', glasses: true },
  purr: { fur: '#f0923c', cloth: '#f0923c', extra: 'cape', cat: true, chubby: true },
  mew: { fur: '#9aa3b0', cloth: '#2f3b4c', extra: 'vest', cat: true },
}

export function drawActor(ctx: Ctx, id: ActorId, emote: Emote, x: number, y: number, scale: number, flip: boolean, time: number) {
  const look = LOOKS[id]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(flip ? -scale : scale, scale)
  ctx.fillStyle = 'rgba(40, 24, 10, 0.2)'
  ctx.beginPath()
  ctx.ellipse(10, -6, 46, 12, 0, 0, Math.PI * 2)
  ctx.fill()
  if (look.cat) drawCatPortrait(ctx, emote, look, time)
  else drawRat(ctx, emote, look, time)
  ctx.restore()
}

function sky(ctx: Ctx, top: string, mid: string, low: string) {
  const g = ctx.createLinearGradient(0, 0, 0, 520)
  g.addColorStop(0, top)
  g.addColorStop(0.55, mid)
  g.addColorStop(1, low)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1280, 720)
}

function cloud(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath()
  ctx.ellipse(x, y, 28 * s, 16 * s, 0, 0, Math.PI * 2)
  ctx.ellipse(x + 24 * s, y + 4 * s, 22 * s, 14 * s, 0, 0, Math.PI * 2)
  ctx.ellipse(x - 22 * s, y + 6 * s, 18 * s, 12 * s, 0, 0, Math.PI * 2)
  ctx.fill()
}

function hill(ctx: Ctx, y: number, color: string, amp: number, phase: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, 720)
  ctx.lineTo(0, y)
  for (let x = 0; x <= 1280; x += 20) {
    ctx.lineTo(x, y + Math.sin(x * 0.01 + phase) * amp)
  }
  ctx.lineTo(1280, 720)
  ctx.fill()
}

function burrow(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = '#6d8f45'
  ctx.beginPath()
  ctx.ellipse(x, y, 70 * s, 36 * s, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#7ea356'
  ctx.beginPath()
  ctx.ellipse(x - 6, y - 8, 54 * s, 26 * s, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3a2a22'
  ctx.beginPath()
  ctx.ellipse(x, y + 4, 16 * s, 20 * s, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f2c14a'
  ctx.beginPath()
  ctx.arc(x + 34 * s, y - 16, 14 * s, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e0a83a'
  ctx.beginPath()
  ctx.arc(x + 30 * s, y - 18, 4 * s, 0, Math.PI * 2)
  ctx.arc(x + 40 * s, y - 12, 3 * s, 0, Math.PI * 2)
  ctx.fill()
}

function flower(ctx: Ctx, x: number, y: number, color: string) {
  ctx.strokeStyle = '#3e7a32'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x, y - 10)
  ctx.stroke()
  ctx.fillStyle = color
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(x + Math.cos(a) * 4, y - 12 + Math.sin(a) * 4, 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#f2d15a'
  ctx.beginPath()
  ctx.arc(x, y - 12, 2, 0, Math.PI * 2)
  ctx.fill()
}

export function paintScene(ctx: Ctx, scene: SceneId, time: number) {
  if (scene === 'throne') {
    sky(ctx, '#4a2030', '#6d3042', '#3a1c28')
    ctx.fillStyle = '#7a2434'
    ctx.fillRect(0, 0, 80, 520)
    ctx.fillRect(1200, 0, 80, 520)
    ctx.fillStyle = '#f0d2a4'
    for (const x of [70, 1210]) {
      ctx.fillRect(x, 150, 10, 70)
      ctx.beginPath()
      ctx.arc(x + 5, 145, 14, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#6a2a3c'
    ctx.fillRect(0, 430, 1280, 290)
    ctx.fillStyle = '#8d3a48'
    ctx.beginPath()
    ctx.moveTo(520, 430)
    ctx.lineTo(760, 430)
    ctx.lineTo(860, 720)
    ctx.lineTo(420, 720)
    ctx.fill()
    ctx.fillStyle = '#c45460'
    ctx.beginPath()
    ctx.ellipse(640, 470, 90, 36, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e8d2a0'
    ctx.beginPath()
    ctx.arc(560, 500, 16, 0, Math.PI * 2)
    ctx.arc(730, 520, 12, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  if (scene === 'night') {
    sky(ctx, '#14243a', '#243e58', '#1b3344')
    ctx.fillStyle = '#f4ecd2'
    ctx.beginPath()
    ctx.arc(1040, 110, 36, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1b3348'
    ctx.beginPath()
    ctx.arc(1052, 102, 30, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f4ecd2'
    for (const [x, y, r] of [
      [120, 80, 1.4],
      [240, 140, 1.2],
      [400, 60, 1.6],
      [680, 100, 1],
      [860, 50, 1.5],
    ] as const) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    hill(ctx, 430, '#1d4a44', 16, 1)
    hill(ctx, 490, '#163832', 10, 2)
    ctx.fillStyle = '#245248'
    ctx.fillRect(0, 520, 1280, 200)
    return
  }

  if (scene === 'dawn') {
    sky(ctx, '#f6b7c4', '#ffd7a4', '#fff0c8')
    ctx.fillStyle = '#ffe7b0'
    ctx.beginPath()
    ctx.arc(180, 360, 70, 0, Math.PI * 2)
    ctx.fill()
    hill(ctx, 400, '#7dae58', 18, 0.4)
    hill(ctx, 470, '#5e9444', 12, 1.2)
    ctx.fillStyle = '#6ea24e'
    ctx.fillRect(0, 520, 1280, 200)
    burrow(ctx, 860, 500, 1.3)
    burrow(ctx, 1040, 520, 1)
    return
  }

  const warm = scene === 'barley' || scene === 'yarn'
  sky(ctx, warm ? '#8ec8ef' : '#7ec8f0', warm ? '#f3d7a2' : '#c7ecff', warm ? '#f6e2b0' : '#e7f6c8')
  ctx.fillStyle = '#fff4c8'
  ctx.beginPath()
  ctx.arc(1040, 150, 46, 0, Math.PI * 2)
  ctx.fill()
  cloud(ctx, 180 + (time * 12) % 1400, 90, 1.1)
  cloud(ctx, 640 + (time * 8) % 900, 130, 0.8)
  if (scene === 'barley') {
    hill(ctx, 390, '#d2c15a', 16, 0.2)
    hill(ctx, 460, '#c2a84a', 12, 1)
    ctx.fillStyle = '#c6b050'
  } else if (scene === 'creek') {
    hill(ctx, 400, '#67a84e', 16, 0.5)
    hill(ctx, 470, '#4e8f55', 10, 1.4)
    ctx.fillStyle = '#3e98b8'
    ctx.fillRect(0, 500, 1280, 70)
    ctx.fillStyle = '#5eae64'
  } else if (scene === 'yarn') {
    hill(ctx, 400, '#8d8a62', 12, 0.3)
    ctx.fillStyle = '#a85a48'
    ctx.fillRect(80, 300, 70, 150)
    ctx.fillRect(150, 250, 46, 200)
    ctx.fillStyle = '#7a6a4e'
  } else {
    hill(ctx, 390, '#7dba55', 18, 0.3)
    hill(ctx, 460, '#5c9a40', 12, 1.1)
    ctx.fillStyle = '#6eaf4a'
  }
  ctx.fillRect(0, 520, 1280, 200)
  if (scene === 'village' || scene === 'meadow') {
    burrow(ctx, 780, 500, 1.15)
    burrow(ctx, 980, 530, 0.9)
    burrow(ctx, 1120, 500, 0.75)
    flower(ctx, 700, 540, '#f07a9a')
    flower(ctx, 740, 560, '#f2d15a')
    flower(ctx, 900, 560, '#fff')
  }
  if (scene === 'barley') {
    ctx.strokeStyle = '#e6c85a'
    ctx.lineWidth = 2
    for (let i = 0; i < 18; i++) {
      const x = 760 + (i % 9) * 16
      const y = 500 + Math.floor(i / 9) * 18
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + 4, y - 16, x + 1, y - 22)
      ctx.stroke()
    }
  }
  if (scene === 'meadow') {
    ctx.fillStyle = '#6b4228'
    ctx.fillRect(860, 430, 16, 90)
    ctx.fillRect(980, 430, 16, 90)
    ctx.fillStyle = '#8d5a34'
    ctx.fillRect(860, 430, 136, 14)
  }
}

const INK = '#2a1d14'

function ink(ctx: Ctx, width = 1.5) {
  ctx.strokeStyle = INK
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
}

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, width = 1.5) {
  ctx.beginPath()
  ctx.ellipse(x, y, Math.max(0.4, rx), Math.max(0.4, ry), rot, 0, Math.PI * 2)
  fillStroke(ctx, fill, INK, width)
}

function triEar(ctx: Ctx, x: number, y: number, fur: string, s = 1) {
  ctx.beginPath()
  ctx.moveTo(x - 3.1 * s, y + 2 * s)
  ctx.lineTo(x, y - 7 * s)
  ctx.lineTo(x + 3.2 * s, y + 2 * s)
  ctx.closePath()
  fillStroke(ctx, fur, INK, 1.25)
  ctx.beginPath()
  ctx.moveTo(x - 1.3 * s, y + 0.8 * s)
  ctx.lineTo(x, y - 3 * s)
  ctx.lineTo(x + 1.3 * s, y + 0.8 * s)
  ctx.closePath()
  ctx.fillStyle = '#f4a3b8'
  ctx.fill()
}

function whiskers(ctx: Ctx, x: number, y: number) {
  ink(ctx, 0.7)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + 7, y - 1.4)
  ctx.moveTo(x, y + 1.2)
  ctx.lineTo(x + 7, y + 1.4)
  ctx.stroke()
}

function face(ctx: Ctx, x: number, y: number, fur: string, flash: number, look: 'mad' | 'smug' | 'ok' = 'mad') {
  const coat = flash > 0 ? mix(fur, '#ffffff', 0.72) : fur
  triEar(ctx, x - 3.6, y - 3.6, coat, 0.95)
  triEar(ctx, x + 3.6, y - 3.6, coat, 0.95)
  blob(ctx, x, y, 6.2, 5.5, coat, 0, 1.45)
  blob(ctx, x + 2.2, y + 1.5, 2.7, 1.9, mix(coat, '#fff6ee', 0.7), 0.15, 1)
  ctx.beginPath()
  if (look === 'smug') ctx.ellipse(x + 0.2, y - 0.5, 2.15, 1.05, -0.25, 0, Math.PI * 2)
  else ctx.ellipse(x + 0.5, y - 0.9, 2.05, 2.35, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#fffaf2'
  ctx.fill()
  ink(ctx, 1)
  ctx.stroke()
  if (look !== 'smug') {
    ctx.fillStyle = look === 'mad' ? '#b4232c' : '#24170f'
    ctx.beginPath()
    ctx.arc(x + 1.15, y - 0.55, 1.05, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(x + 1.5, y - 1, 0.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#e48aa0'
  ctx.beginPath()
  ctx.ellipse(x + 3.3, y + 1.15, 0.95, 0.65, 0, 0, Math.PI * 2)
  ctx.fill()
  whiskers(ctx, x + 4, y + 0.6)
}

function tail(ctx: Ctx, fur: string, wag: number) {
  ctx.beginPath()
  ctx.moveTo(-6, 1)
  ctx.quadraticCurveTo(-14, -1 + wag, -11, -10 + wag)
  ctx.strokeStyle = fur
  ctx.lineWidth = 3.1
  ctx.lineCap = 'round'
  ctx.stroke()
  ink(ctx, 1.15)
  ctx.stroke()
}

function legs(ctx: Ctx, fur: string, step: number) {
  for (const [x, dir] of [[-6, 1], [-2, -1], [4, 1], [8, -1]] as const) {
    ctx.beginPath()
    ctx.moveTo(x, 2)
    ctx.lineTo(x + step * dir, 8)
    ctx.strokeStyle = fur
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.stroke()
    ink(ctx, 1.05)
    ctx.stroke()
  }
}

function groundShadow(ctx: Ctx, rx = 11) {
  ctx.fillStyle = 'rgba(36, 24, 12, 0.28)'
  ctx.beginPath()
  ctx.ellipse(1, 7, rx, 3.2, 0, 0, Math.PI * 2)
  ctx.fill()
}

function standCat(ctx: Ctx, fur: string, flash: number, time: number, look: 'mad' | 'smug' | 'ok', pace = 14) {
  const coat = flash > 0 ? mix(fur, '#ffffff', 0.7) : fur
  const step = Math.sin(time * pace)
  tail(ctx, coat, step * 1.6)
  blob(ctx, 0, 1, 9.2, 5.2, coat)
  legs(ctx, coat, step * 2.2)
  face(ctx, 6.5, -4.5, fur, flash, look)
}

function wheel(ctx: Ctx, x: number, y: number, r: number, time: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(time * 10)
  blob(ctx, 0, 0, r, r, '#241c14', 0, 1.2)
  ink(ctx, 1)
  ctx.beginPath()
  ctx.moveTo(-r + 1, 0)
  ctx.lineTo(r - 1, 0)
  ctx.moveTo(0, -r + 1)
  ctx.lineTo(0, r - 1)
  ctx.stroke()
  ctx.restore()
}

function ratCrew(ctx: Ctx) {
  triEar(ctx, -4.5, -10, '#d29a72', 0.85)
  triEar(ctx, 4.5, -10, '#d29a72', 0.85)
  blob(ctx, 0, -6.5, 5.2, 4.2, '#d29a72', 0, 1.35)
  ctx.fillStyle = '#24170f'
  ctx.beginPath()
  ctx.arc(-1.4, -7, 0.85, 0, Math.PI * 2)
  ctx.arc(1.6, -7, 0.85, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e48aa0'
  ctx.beginPath()
  ctx.ellipse(3.2, -5.2, 1.3, 0.8, 0.2, 0, Math.PI * 2)
  ctx.fill()
}

function stump(ctx: Ctx, tier: 0 | 1 | 2) {
  groundShadow(ctx, 16)
  blob(ctx, 0, 5, 15, 6.5, '#6a4328', 0, 1.8)
  const top = tier === 2 ? '#e7c56a' : tier === 1 ? '#d7a45a' : '#c4844a'
  blob(ctx, 0, 1, 13, 6, top, 0, 1.7)
  if (tier > 0) {
    ctx.strokeStyle = tier === 2 ? '#fff1c0' : '#f0d48a'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.ellipse(0, 1, 8, 3.2, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function cheeseLog(ctx: Ctx, len: number, h: number) {
  ctx.fillStyle = '#f4c84a'
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(0, -h / 2, len, h, 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e0a83a'
  ctx.beginPath()
  ctx.arc(len * 0.38, -1, 1.5, 0, Math.PI * 2)
  ctx.arc(len * 0.66, 1.6, 1.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#6b3e22'
  ctx.fillRect(len - 3.5, -h / 2 - 1, 4.5, h + 2)
  ink(ctx, 1.2)
  ctx.strokeRect(len - 3.5, -h / 2 - 1, 4.5, h + 2)
}

function muzzle(ctx: Ctx, x: number, color: string, recoil: number) {
  if (recoil < 0.08) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = color
  ctx.globalAlpha = Math.min(1, recoil * 2)
  ctx.beginPath()
  ctx.arc(x, 0, 4 + recoil * 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function paintTowerIcon(canvas: HTMLCanvasElement, kind: TowerId) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height * 0.68)
  const s = Math.min(canvas.width, canvas.height) / 52
  ctx.scale(s, s)
  drawTower(ctx, kind, 0, -0.55, 0.4, 0)
  ctx.restore()
}

export function drawTower(ctx: Ctx, kind: TowerId, tier: 0 | 1 | 2, angle: number, time: number, recoil = 0) {
  ctx.save()
  if (kind === 'press') {
    groundShadow(ctx, 15)
    blob(ctx, 0, 4, 14, 6, '#6a4328', 0, 1.7)
    const squeeze = Math.sin(time * 2.4) * 2.2
    ctx.fillStyle = '#8d5a34'
    ctx.fillRect(-8, -14, 4, 16)
    ctx.fillRect(5, -14, 4, 16)
    ink(ctx, 1.3)
    ctx.strokeRect(-8, -14, 4, 16)
    ctx.strokeRect(5, -14, 4, 16)
    ctx.fillStyle = '#a56b3c'
    ctx.fillRect(-10, -16 + squeeze, 21, 4)
    ink(ctx, 1.3)
    ctx.strokeRect(-10, -16 + squeeze, 21, 4)
    blob(ctx, 0, 0, 8, 7.2, '#f2c14a', 0, 1.6)
    ctx.fillStyle = '#e0a83a'
    ctx.beginPath()
    ctx.arc(-2, -1, 1.5, 0, Math.PI * 2)
    ctx.arc(2.4, 1.5, 1.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }
  if (kind === 'banner') {
    groundShadow(ctx, 12)
    ratCrew(ctx)
    stump(ctx, tier)
    ink(ctx, 2.2)
    ctx.beginPath()
    ctx.moveTo(0, 2)
    ctx.lineTo(0, -22)
    ctx.stroke()
    const wave = Math.sin(time * 3.2) * 2.4
    ctx.beginPath()
    ctx.moveTo(0, -21)
    ctx.quadraticCurveTo(10, -16 + wave, 16, -12 + wave)
    ctx.quadraticCurveTo(10, -8 + wave, 0, -6)
    ctx.closePath()
    fillStroke(ctx, tier === 2 ? '#f0d36a' : '#d64545', INK, 1.4)
    ctx.beginPath()
    ctx.moveTo(5, -15 + wave * 0.4)
    ctx.lineTo(9, -12 + wave * 0.3)
    ctx.lineTo(5, -9 + wave * 0.2)
    ctx.closePath()
    ctx.fillStyle = '#f2c14a'
    ctx.fill()
    ctx.restore()
    return
  }
  ratCrew(ctx)
  stump(ctx, tier)
  ctx.save()
  ctx.rotate(angle)
  ctx.translate(-recoil * 4.5, 0)
  const trim = tier === 2 ? '#fff1c4' : tier === 1 ? '#f0d48a' : '#c9b49a'
  if (kind === 'crumb') {
    cheeseLog(ctx, 22 + tier * 3, 8)
    muzzle(ctx, 24 + tier * 3, '#ffe7a0', recoil)
  } else if (kind === 'gatling') {
    const n = 3 + tier
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) / 2) * 2.5
      ctx.fillStyle = '#3a2c22'
      ctx.fillRect(2, y - 0.7, 20 + tier, 1.5)
    }
    ctx.fillStyle = trim
    ctx.fillRect(12, -5, 3, 10)
    muzzle(ctx, 22 + tier, '#fff1c2', recoil)
  } else if (kind === 'mortar') {
    ctx.rotate(-0.85)
    ctx.fillStyle = '#6a8f4a'
    ctx.beginPath()
    ctx.roundRect(-2, -6, 20 + tier * 2, 12, 3)
    ctx.fill()
    ink(ctx, 1.5)
    ctx.stroke()
    ctx.fillStyle = '#1c1810'
    ctx.beginPath()
    ctx.ellipse(18 + tier * 2, 0, 5, 5.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f2c14a'
    ctx.beginPath()
    ctx.arc(8, 0, 2.2, 0, Math.PI * 2)
    ctx.fill()
    muzzle(ctx, 20 + tier * 2, '#ffe7a0', recoil)
  } else if (kind === 'sniper') {
    ctx.strokeStyle = '#5c3b22'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-8, 8)
    ctx.lineTo(2, 1)
    ctx.lineTo(8, 8)
    ctx.stroke()
    ctx.fillStyle = '#6b4a32'
    ctx.fillRect(0, -2, 34 + tier * 3, 4)
    ink(ctx, 1.3)
    ctx.strokeRect(0, -2, 34 + tier * 3, 4)
    ctx.fillStyle = '#d7dee8'
    ctx.fillRect(10, -5, 7, 3)
    muzzle(ctx, 36 + tier * 3, '#fffaf0', recoil)
  } else if (kind === 'flak') {
    const guns = tier === 2 ? 2 : 1
    for (let i = 0; i < guns; i++) {
      ctx.save()
      ctx.translate(0, i === 0 ? -2 : 2)
      ctx.rotate(i === 0 ? -0.45 : 0.2)
      ctx.fillStyle = '#3e4a38'
      ctx.fillRect(2, -2.2, 14 + tier * 2, 4.4)
      ink(ctx, 1.3)
      ctx.strokeRect(2, -2.2, 14 + tier * 2, 4.4)
      ctx.restore()
    }
    blob(ctx, 0, 0, 3.4, 3.4, '#f0d36a', 0, 1.2)
    muzzle(ctx, 16, '#ffe7a0', recoil)
  } else if (kind === 'sam') {
    const tubes = 1 + tier
    for (let i = 0; i < tubes; i++) {
      const y = (i - (tubes - 1) / 2) * 5
      ctx.fillStyle = '#5c4636'
      ctx.fillRect(2, y - 1.8, 14, 3.6)
      ink(ctx, 1.1)
      ctx.strokeRect(2, y - 1.8, 14, 3.6)
      ctx.beginPath()
      ctx.moveTo(16, y - 2.4)
      ctx.lineTo(22, y)
      ctx.lineTo(16, y + 2.4)
      ctx.closePath()
      fillStroke(ctx, '#f2c14a', INK, 1.1)
    }
    muzzle(ctx, 18, '#ffe7a0', recoil)
  } else if (kind === 'frost') {
    ctx.fillStyle = '#e7f6fb'
    ctx.beginPath()
    ctx.roundRect(2, -3.2, 16 + tier * 2, 6.4, 2)
    ctx.fill()
    ink(ctx, 1.3)
    ctx.stroke()
    ctx.fillStyle = '#7dcea0'
    ctx.beginPath()
    ctx.ellipse(8, -3, 3.2, 1.6, -0.4, 0, Math.PI * 2)
    ctx.fill()
    ink(ctx, 1)
    ctx.stroke()
    ctx.strokeStyle = `rgba(210, 245, 255, ${0.45 + Math.sin(time * 6) * 0.25})`
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(0, 0, 11 + tier, time, time + 1.3)
    ctx.stroke()
    muzzle(ctx, 18 + tier * 2, '#e7f7ff', recoil)
  }
  ctx.restore()
  ctx.restore()
}

function crown(ctx: Ctx) {
  ctx.fillStyle = '#f0d36a'
  ctx.beginPath()
  ctx.moveTo(-5, -12)
  ctx.lineTo(-3, -17)
  ctx.lineTo(-1, -12)
  ctx.lineTo(1, -17)
  ctx.lineTo(3, -12)
  ctx.lineTo(5, -17)
  ctx.lineTo(6, -11)
  ctx.lineTo(-6, -11)
  ctx.closePath()
  fillStroke(ctx, '#f0d36a', INK, 1.1)
}

export function drawCatUnit(
  ctx: Ctx,
  kind: EnemyId,
  time: number,
  flash: number,
  shield: number,
  maxShield: number,
) {
  const def = ENEMIES[kind]
  const fur = def.tint
  const accent = def.accent
  const rig = def.rig
  ctx.save()
  if (def.boss) {
    ctx.scale(1.18, 1.18)
    ctx.beginPath()
    ctx.moveTo(-4, -2)
    ctx.quadraticCurveTo(-16, 4, -6, 10)
    ctx.lineTo(-1, 2)
    ctx.closePath()
    fillStroke(ctx, accent, INK, 1.2)
  }
  if (!def.flying) groundShadow(ctx, rig === 'mech' || rig === 'tank' ? 14 : 11)

  if (rig === 'foot') {
    if (kind === 'runner') ctx.rotate(-0.18)
    standCat(ctx, fur, flash, time, 'mad', kind === 'runner' ? 18 : kind === 'swarm' ? 16 : 12)
  } else if (rig === 'buggy') {
    wheel(ctx, -8, 6, 3.6, time)
    wheel(ctx, 8, 6, 3.6, time)
    ctx.beginPath()
    ctx.moveTo(-11, 1)
    ctx.quadraticCurveTo(-12, 8, 0, 8)
    ctx.quadraticCurveTo(12, 8, 11, 1)
    ctx.closePath()
    fillStroke(ctx, '#a56b3c', INK, 1.4)
    ctx.fillStyle = '#f2c14a'
    ctx.beginPath()
    ctx.arc(-4, 4, 1.3, 0, Math.PI * 2)
    ctx.fill()
    face(ctx, 1, -3, fur, flash, 'smug')
    tail(ctx, flash > 0 ? '#fff' : fur, Math.sin(time * 8))
  } else if (rig === 'car') {
    standCat(ctx, fur, flash, time, 'mad', 9)
    blob(ctx, 6.5, -8, 6.4, 3.2, '#9aa6b2', 0, 1.3)
    ctx.fillStyle = '#d5dde6'
    ctx.fillRect(4.2, -8.6, 2.2, 2.4)
  } else if (rig === 'truck') {
    standCat(ctx, fur, flash, time, 'ok', 10)
    blob(ctx, -2, 2, 5, 4, '#f7f4ee', 0, 1.3)
    ctx.fillStyle = '#d64545'
    ctx.fillRect(-3.2, -1, 2.2, 5)
    ctx.fillRect(-4.6, 0.6, 5, 1.6)
  } else if (rig === 'tank') {
    standCat(ctx, fur, flash, time, 'mad', 8)
    blob(ctx, 12, 0, 6.2, 6.2, mix(accent, '#d7eef8', 0.55), 0, 1.4)
    ctx.strokeStyle = '#8fd4ee'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(12, 0, 3.2, 0, Math.PI * 2)
    ctx.stroke()
  } else if (rig === 'walker') {
    const step = Math.sin(time * 8)
    const coat = flash > 0 ? mix(fur, '#ffffff', 0.7) : fur
    ink(ctx, 2.4)
    ctx.beginPath()
    ctx.moveTo(-2, 2)
    ctx.lineTo(-6, 13 + step * 2)
    ctx.moveTo(5, 2)
    ctx.lineTo(9, 13 - step * 2)
    ctx.stroke()
    tail(ctx, coat, step)
    blob(ctx, 1, -1, 8, 5, coat)
    face(ctx, 6, -6, fur, flash, 'mad')
  } else if (rig === 'mech') {
    const coat = flash > 0 ? mix(fur, '#ffffff', 0.7) : fur
    blob(ctx, 0, 2, 11, 7.2, mix(coat, '#4a4038', 0.45), 0, 1.7)
    ctx.fillStyle = accent
    ctx.fillRect(-7, 0, 9, 2.4)
    ink(ctx, 1.2)
    ctx.strokeRect(-7, 0, 9, 2.4)
    face(ctx, 1, -5, fur, flash, 'mad')
    ctx.fillStyle = '#3a342c'
    ctx.beginPath()
    ctx.roundRect(8, -2.2, 9, 4, 1)
    ctx.fill()
    ink(ctx, 1.2)
    ctx.stroke()
  } else if (rig === 'plane') {
    const flap = Math.sin(time * 10) * 3
    ctx.beginPath()
    ctx.moveTo(4, 0)
    ctx.lineTo(-12, -9 - flap)
    ctx.lineTo(-2, 0)
    ctx.lineTo(-12, 9 + flap)
    ctx.closePath()
    fillStroke(ctx, '#f7f1e4', INK, 1.3)
    face(ctx, 6, -1, fur, flash, 'smug')
    tail(ctx, fur, flap)
  } else if (rig === 'jet') {
    ctx.beginPath()
    ctx.moveTo(12, 0)
    ctx.lineTo(-8, -3.5)
    ctx.lineTo(-4, 0)
    ctx.lineTo(-8, 3.5)
    ctx.closePath()
    fillStroke(ctx, fur, INK, 1.4)
    ctx.beginPath()
    ctx.moveTo(2, 0)
    ctx.lineTo(-6, -8)
    ctx.lineTo(-1, 0)
    ctx.lineTo(-6, 8)
    ctx.closePath()
    fillStroke(ctx, accent, INK, 1.2)
    const burn = 0.45 + Math.sin(time * 28) * 0.35
    ctx.fillStyle = `rgba(255, 150, 70, ${burn})`
    ctx.beginPath()
    ctx.moveTo(-8, -1.5)
    ctx.lineTo(-16 - burn * 6, 0)
    ctx.lineTo(-8, 1.5)
    ctx.fill()
    face(ctx, 6, -1, fur, flash, 'mad')
  } else if (rig === 'bomber') {
    blob(ctx, 0, 1, 8, 5, '#f2c14a', 0, 1.4)
    ctx.fillStyle = '#e0a83a'
    ctx.beginPath()
    ctx.arc(-2, 0, 1.2, 0, Math.PI * 2)
    ctx.arc(3, 2, 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-14, -7)
    ctx.lineTo(-6, 0)
    ctx.lineTo(-14, 7)
    ctx.closePath()
    fillStroke(ctx, '#f7f1e4', INK, 1.2)
    face(ctx, 6, -3, fur, flash, 'smug')
  } else if (rig === 'gyro') {
    blob(ctx, 0, 2, 7, 4.5, fur, 0, 1.4)
    face(ctx, 2, -2, fur, flash, 'ok')
    ctx.save()
    ctx.translate(0, -10)
    ctx.rotate(time * 14)
    ink(ctx, 1.6)
    ctx.beginPath()
    ctx.moveTo(-12, 0)
    ctx.lineTo(12, 0)
    ctx.moveTo(0, -3)
    ctx.lineTo(0, 3)
    ctx.stroke()
    ctx.restore()
    ink(ctx, 1.4)
    ctx.beginPath()
    ctx.moveTo(0, -4)
    ctx.lineTo(0, -10)
    ctx.stroke()
  } else if (rig === 'balloon') {
    const bob = Math.sin(time * 2) * 1.5
    ink(ctx, 1)
    ctx.beginPath()
    ctx.moveTo(0, 6)
    ctx.lineTo(0, -2 + bob)
    ctx.stroke()
    blob(ctx, 0, -8 + bob, 8, 9, fur, 0, 1.4)
    ctx.fillStyle = accent
    ctx.fillRect(-5, -9 + bob, 10, 2.4)
    blob(ctx, 0, 7, 5, 3, '#8d6b4a', 0, 1.2)
    face(ctx, 0, 6, '#c9956a', flash, 'ok')
  }

  if (def.boss) crown(ctx)
  if (maxShield > 0 && shield > 0) {
    ctx.strokeStyle = `rgba(150, 220, 255, ${0.35 + (shield / maxShield) * 0.55})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(2, 0, 14, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawPad(ctx: Ctx, x: number, y: number, mode: 'idle' | 'go' | 'no' | 'hot', pulse: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(20, 14, 8, 0.28)'
  ctx.beginPath()
  ctx.ellipse(3, 8, 20, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 8
    const r = i % 2 === 0 ? 16 : 14
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  const hot = mode === 'hot' || mode === 'go'
  ctx.fillStyle = mode === 'no' ? '#c46a62' : '#b7aa9a'
  ctx.fill()
  ctx.strokeStyle = mode === 'no' ? '#8a2820' : hot ? '#f0d48a' : '#6e6458'
  ctx.lineWidth = mode === 'hot' ? 3 : 2
  ctx.stroke()
  if (hot) {
    ctx.strokeStyle = `rgba(240, 212, 138, ${0.35 + pulse * 0.45})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 20, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = '#8d8478'
  ctx.fillRect(-6, -2, 12, 4)
  ctx.restore()
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line = 'rgba(18,15,10,0.6)') {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = line
  ctx.stroke()
}

/** Player HQ at the end of the road. Local +x is the direction of travel. */
export function drawCheeseDoor(ctx: Ctx, flash: number) {
  ctx.save()
  ctx.translate(26, 0)
  ctx.fillStyle = 'rgba(30,20,8,0.3)'
  ctx.beginPath()
  ctx.roundRect(-26, -26, 58, 58, 8)
  ctx.fill()
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    if (Math.cos(a) < -0.6) continue
    ctx.save()
    ctx.translate(Math.cos(a) * 30, Math.sin(a) * 30)
    ctx.rotate(a + Math.PI / 2)
    rect(ctx, -7, -3, 14, 6, 3, i % 3 ? '#b49d70' : '#a8916a', 'rgba(60,44,20,0.6)')
    ctx.restore()
  }
  const g = ctx.createLinearGradient(-22, -22, 22, 22)
  g.addColorStop(0, '#b8b1a0')
  g.addColorStop(1, '#7e786a')
  rect(ctx, -22, -22, 44, 44, 5, g)
  rect(ctx, -16, -16, 32, 32, 3, '#8f897a')
  ctx.strokeStyle = 'rgba(0,0,0,0.15)'
  ctx.lineWidth = 0.8
  for (let x = -12; x <= 12; x += 6) {
    ctx.beginPath()
    ctx.moveTo(x, -16)
    ctx.lineTo(x, 16)
    ctx.stroke()
  }
  rect(ctx, -26, -9, 8, 18, 1.5, flash > 0 ? '#e0584a' : '#4a4d44')
  ctx.fillStyle = flash > 0 ? 'rgba(255,200,190,0.8)' : 'rgba(242,207,92,0.85)'
  for (let y = -7; y < 8; y += 4) ctx.fillRect(-24.5, y, 5, 1.6)
  ctx.fillStyle = '#5a5d54'
  ctx.beginPath()
  ctx.arc(6, -6, 4.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#2a2a24'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.strokeStyle = '#1e1e1a'
  ctx.beginPath()
  ctx.moveTo(8, 6)
  ctx.lineTo(18, -4)
  ctx.stroke()
  ctx.fillStyle = '#c43a2a'
  ctx.beginPath()
  ctx.arc(18, -4, 1.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#38608c'
  ctx.fillRect(-4, 4, 12, 8)
  ctx.fillStyle = '#f2cf5c'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const r = i % 2 ? 1.3 : 3
    ctx.lineTo(2 + Math.cos(a) * r, 8 + Math.sin(a) * r)
  }
  ctx.fill()
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,80,60,${Math.min(0.45, flash)})`
    ctx.beginPath()
    ctx.roundRect(-26, -26, 52, 52, 6)
    ctx.fill()
  }
  ctx.restore()
}

/** Enemy staging post at the start of the road. */
export function drawWarFlag(ctx: Ctx, time: number) {
  ctx.save()
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(-6, side * 34)
    ctx.fillStyle = 'rgba(30,20,8,0.3)'
    ctx.fillRect(-9, -2, 22, 8)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#2b2924' : '#c9a83a'
      ctx.beginPath()
      ctx.moveTo(-10 + i * 5, -3)
      ctx.lineTo(-5 + i * 5, -3)
      ctx.lineTo(-7 + i * 5, 3)
      ctx.lineTo(-12 + i * 5, 3)
      ctx.fill()
    }
    ctx.strokeStyle = 'rgba(18,15,10,0.7)'
    ctx.lineWidth = 1
    ctx.strokeRect(-11, -3, 20, 6)
    ctx.restore()
  }
  ctx.fillStyle = 'rgba(30,20,8,0.3)'
  ctx.beginPath()
  ctx.arc(-3, 3, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#4a4841'
  ctx.beginPath()
  ctx.arc(-4, 0, 3, 0, Math.PI * 2)
  ctx.fill()
  const w = Math.sin(time * 4) * 1.6
  ctx.beginPath()
  ctx.moveTo(-4, -2)
  ctx.quadraticCurveTo(4, -4 + w, 12, -1 + w * 0.6)
  ctx.lineTo(12, 7 + w * 0.6)
  ctx.quadraticCurveTo(4, 5 + w, -4, 6)
  ctx.closePath()
  ctx.fillStyle = '#9c2f25'
  ctx.fill()
  ctx.strokeStyle = 'rgba(18,15,10,0.6)'
  ctx.lineWidth = 0.8
  ctx.stroke()
  ctx.fillStyle = '#1e1c18'
  ctx.fillRect(1, 1, 6, 2)
  ctx.restore()
}
