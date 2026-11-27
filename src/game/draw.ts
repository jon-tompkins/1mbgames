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

function disc(ctx: Ctx, tier: 0 | 1 | 2, fill: string) {
  ctx.fillStyle = 'rgba(20, 14, 8, 0.4)'
  ctx.beginPath()
  ctx.ellipse(4, 10, 22, 9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    const px = Math.cos(a) * 17
    const py = Math.sin(a) * 17
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  fillStroke(ctx, '#6a645c', '#2a241c', 3)
  ctx.fillStyle = tier === 2 ? '#e7c27a' : tier === 1 ? '#c9a56a' : fill
  ctx.fillRect(-9, -9, 18, 18)
  ctx.strokeStyle = '#2a241c'
  ctx.lineWidth = 2
  ctx.strokeRect(-9, -9, 18, 18)
  ctx.fillStyle = '#efe6d4'
  for (const [x, y] of [[-12, -12], [12, -12], [-12, 12], [12, 12]] as const) {
    ctx.beginPath()
    ctx.arc(x, y, 1.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

function barrel(ctx: Ctx, length: number, height: number, color: string, trim: string) {
  ctx.fillStyle = color
  ctx.fillRect(0, -height / 2, length, height)
  ctx.fillStyle = trim
  ctx.fillRect(length - 4, -height / 2 - 1, 4, height + 2)
}

export function drawTower(ctx: Ctx, kind: TowerId, tier: 0 | 1 | 2, angle: number, time: number, recoil = 0) {
  ctx.save()
  if (kind === 'press') {
    disc(ctx, tier, '#b88858')
    ctx.fillStyle = '#f2c14a'
    ctx.beginPath()
    ctx.arc(0, 0, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#c48a28'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(0, 0, 5, time, time + 1.4)
    ctx.stroke()
    ctx.strokeStyle = '#5c3b22'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, -16)
    ctx.lineTo(0, -6)
    ctx.stroke()
    ctx.restore()
    return
  }
  if (kind === 'banner') {
    disc(ctx, tier, '#a07848')
    ctx.strokeStyle = '#5c3b22'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, 6)
    ctx.lineTo(0, -20)
    ctx.stroke()
    const wave = Math.sin(time * 3) * 3
    ctx.fillStyle = tier === 2 ? '#f0d36a' : '#d64545'
    ctx.beginPath()
    ctx.moveTo(0, -20)
    ctx.lineTo(16, -14 + wave)
    ctx.lineTo(0, -6)
    ctx.fill()
    ctx.fillStyle = '#f2c14a'
    ctx.beginPath()
    ctx.moveTo(6, -16 + wave * 0.4)
    ctx.lineTo(10, -12)
    ctx.lineTo(6, -10)
    ctx.fill()
    ctx.restore()
    return
  }
  const base =
    kind === 'gatling' ? '#5c4636'
    : kind === 'flak' ? '#3e4a38'
    : kind === 'sam' ? '#4a4038'
    : kind === 'sniper' ? '#6a5648'
    : kind === 'frost' ? '#d5e4ee'
    : '#b88858'
  disc(ctx, tier, base)
  ctx.save()
  ctx.rotate(angle)
  ctx.translate(-recoil * 3.5, 0)
  const trim = tier === 2 ? '#ffe7a8' : tier === 1 ? '#e7c27a' : '#c8b49a'
  if (kind === 'crumb') {
    barrel(ctx, 26 + tier * 4, 9, '#6e4a2c', trim)
    if (tier > 0) barrel(ctx, 14 + tier * 2, 4, '#8a5a32', trim)
    ctx.fillStyle = '#2a1c12'
    ctx.beginPath()
    ctx.arc(18 + tier * 3, 0, 3.2, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'gatling') {
    const barrels = 2 + tier
    ctx.fillStyle = '#2c241c'
    for (let i = 0; i < barrels; i++) {
      const y = (i - (barrels - 1) / 2) * 3.1
      ctx.fillRect(2, y - 1.3, 24 + tier * 2, 2.6)
    }
    ctx.fillStyle = trim
    ctx.fillRect(14, -6, 3, 12)
  } else if (kind === 'mortar') {
    ctx.rotate(-0.9)
    ctx.fillStyle = '#3e4634'
    ctx.fillRect(-4, -7, 22 + tier * 3, 14)
    ctx.fillStyle = trim
    ctx.fillRect(10, -7, 4, 14)
    ctx.fillStyle = '#1c1810'
    ctx.beginPath()
    ctx.ellipse(18 + tier * 3, 0, 6, 7, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'sniper') {
    ctx.strokeStyle = '#3a2e26'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-10, 10)
    ctx.lineTo(0, 0)
    ctx.lineTo(10, 10)
    ctx.stroke()
    barrel(ctx, 38 + tier * 4, 4, '#4a3a30', trim)
    ctx.fillStyle = '#d7dee8'
    ctx.fillRect(12, -6, 7, 3)
    if (tier === 2) ctx.fillRect(8, 3, 8, 2)
  } else if (kind === 'flak') {
    const guns = tier === 2 ? 2 : 1
    for (let i = 0; i < guns; i++) {
      ctx.save()
      ctx.translate(0, i === 0 ? -3 : 3)
      ctx.rotate(i === 0 ? -0.5 : 0.15)
      barrel(ctx, 16 + tier * 2, 5, '#2e3828', trim)
      ctx.restore()
    }
    ctx.fillStyle = '#c9a24a'
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'sam') {
    const tubes = 1 + tier
    for (let i = 0; i < tubes; i++) {
      const y = (i - (tubes - 1) / 2) * 5
      ctx.fillStyle = '#2a2622'
      ctx.fillRect(2, y - 2, 16, 4)
      ctx.fillStyle = '#f4f0e6'
      ctx.beginPath()
      ctx.moveTo(16, y - 2)
      ctx.lineTo(22, y)
      ctx.lineTo(16, y + 2)
      ctx.fill()
    }
    ctx.fillStyle = trim
    ctx.fillRect(-2, -8, 4, 16)
  }
  ctx.restore()
  if (kind === 'frost') {
    ctx.fillStyle = '#8fd4ee'
    const nozzles = 3 + tier
    for (let i = 0; i < nozzles; i++) {
      const a = angle + (i - (nozzles - 1) / 2) * 0.35
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4)
      ctx.lineTo(Math.cos(a) * (14 + tier * 2), Math.sin(a) * (14 + tier * 2))
      ctx.lineTo(Math.cos(a + 0.4) * 6, Math.sin(a + 0.4) * 6)
      ctx.fill()
    }
    ctx.fillStyle = '#f7fbff'
    ctx.beginPath()
    ctx.arc(0, 0, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = `rgba(220, 245, 255, ${0.35 + Math.sin(time * 6) * 0.2})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 12 + tier * 2, time, time + 1.2)
    ctx.stroke()
  }
  ctx.restore()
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
  const body = flash > 0 ? mix(def.tint, '#ffffff', 0.7) : def.tint
  const accent = def.accent
  ctx.save()
  ctx.scale(def.boss ? 1.85 : 1.15, def.boss ? 1.85 : 1.15)
  const rig = def.rig
  if (rig === 'foot') {
    const step = Math.sin(time * 14) * 3
    ctx.fillStyle = body
    ctx.fillRect(-4, -6, 10, 8)
    ctx.fillRect(-6, 2, 3, 6 + step)
    ctx.fillRect(3, 2, 3, 6 - step)
    ears(ctx, 2, -6, body)
    ctx.fillStyle = accent
    ctx.fillRect(6, -2, 8, 2)
    ctx.fillStyle = '#2a1d14'
    ctx.fillRect(4, -4, 2, 2)
  } else if (rig === 'buggy') {
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.roundRect(-12, -6, 24, 10, 3)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.fillRect(-4, -10, 10, 5)
    ears(ctx, -2, -10, body)
    wheel(ctx, -7, 5, 4, time)
    wheel(ctx, 7, 5, 4, time)
    ctx.fillStyle = '#fff6c8'
    ctx.fillRect(10, -3, 3, 2)
    smoke(ctx, -12, -2, time)
  } else if (rig === 'car') {
    ctx.fillStyle = '#8d99a6'
    ctx.fillRect(-16, -4, 32, 10)
    ctx.fillStyle = body
    ctx.fillRect(-8, -10, 16, 7)
    ctx.fillStyle = accent
    ctx.fillRect(-14, -2, 6, 4)
    ctx.fillRect(8, -2, 6, 4)
    ears(ctx, -4, -10, body)
    wheel(ctx, -10, 7, 4.2, time)
    wheel(ctx, 10, 7, 4.2, time)
    ctx.save()
    ctx.translate(4, -8)
    ctx.rotate(Math.sin(time * 2) * 0.4)
    ctx.fillStyle = '#3a424c'
    ctx.fillRect(0, -2, 12, 4)
    ctx.restore()
    ctx.fillStyle = '#fff2a8'
    ctx.fillRect(14, -2, 3, 2)
  } else if (rig === 'tank') {
    ctx.fillStyle = '#3a342c'
    ctx.fillRect(-16, 2, 32, 7)
    const shift = (time * 20) % 6
    ctx.strokeStyle = '#c8b49a'
    ctx.lineWidth = 1
    for (let x = -14 + shift; x < 14; x += 6) {
      ctx.beginPath()
      ctx.moveTo(x, 3)
      ctx.lineTo(x, 8)
      ctx.stroke()
    }
    ctx.fillStyle = body
    ctx.fillRect(-10, -6, 20, 9)
    ctx.fillStyle = accent
    ctx.fillRect(-8, -5, 16, 2)
    ctx.save()
    ctx.translate(2, -4)
    ctx.rotate(Math.sin(time) * 0.3)
    ctx.fillStyle = '#2c2824'
    ctx.fillRect(0, -2.5, 16, 5)
    ctx.restore()
    smoke(ctx, -16, 0, time)
    ears(ctx, -6, -6, body)
  } else if (rig === 'truck') {
    ctx.fillStyle = body
    ctx.fillRect(-6, -5, 12, 8)
    ctx.fillStyle = '#f7f4ee'
    ctx.fillRect(-18, -8, 14, 12)
    ctx.fillStyle = '#d64545'
    ctx.fillRect(-14, -4, 6, 2)
    ctx.fillRect(-12, -6, 2, 6)
    wheel(ctx, -12, 6, 3.6, time)
    wheel(ctx, 4, 6, 3.6, time)
    ears(ctx, -2, -5, body)
  } else if (rig === 'walker' || rig === 'mech') {
    const step = Math.sin(time * 8)
    ctx.strokeStyle = '#3a342c'
    ctx.lineWidth = rig === 'mech' ? 4 : 3
    ctx.beginPath()
    ctx.moveTo(-4, 0)
    ctx.lineTo(-8, 8 + step * 4)
    ctx.moveTo(4, 0)
    ctx.lineTo(8, 8 - step * 4)
    ctx.stroke()
    ctx.fillStyle = body
    ctx.fillRect(rig === 'mech' ? -12 : -8, -10, rig === 'mech' ? 24 : 16, 12)
    ctx.fillStyle = accent
    ctx.fillRect(-6, -8, 8, 3)
    ears(ctx, -2, -10, body)
    ctx.fillStyle = '#2c2824'
    ctx.fillRect(6, -4, rig === 'mech' ? 14 : 10, 3)
    if (rig === 'mech') smoke(ctx, -12, -8, time)
  } else if (rig === 'plane') {
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(0, 0, 16, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.moveTo(-2, 0)
    ctx.lineTo(-14, -12)
    ctx.lineTo(2, 0)
    ctx.lineTo(-14, 12)
    ctx.fill()
    ctx.save()
    ctx.translate(14, 0)
    ctx.rotate(time * 24)
    ctx.strokeStyle = '#2a1d14'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-6, 0)
    ctx.lineTo(6, 0)
    ctx.moveTo(0, -6)
    ctx.lineTo(0, 6)
    ctx.stroke()
    ctx.restore()
  } else if (rig === 'jet') {
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.moveTo(16, 0)
    ctx.lineTo(-12, -4)
    ctx.lineTo(-8, 0)
    ctx.lineTo(-12, 4)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.moveTo(2, 0)
    ctx.lineTo(-10, -11)
    ctx.lineTo(-4, 0)
    ctx.lineTo(-10, 11)
    ctx.fill()
    ctx.fillStyle = `rgba(255, 140, 60, ${0.45 + Math.sin(time * 30) * 0.3})`
    ctx.beginPath()
    ctx.moveTo(-12, -2)
    ctx.lineTo(-20, 0)
    ctx.lineTo(-12, 2)
    ctx.fill()
  } else if (rig === 'bomber') {
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.fillRect(-8, -3, 16, 4)
    ctx.fillRect(-14, -2, 6, 8)
    ctx.fillRect(6, -2, 6, 8)
    ctx.save()
    ctx.translate(-11, 6)
    ctx.rotate(time * 18)
    ctx.strokeStyle = '#2a1d14'
    ctx.beginPath()
    ctx.moveTo(-4, 0)
    ctx.lineTo(4, 0)
    ctx.stroke()
    ctx.restore()
    ctx.fillStyle = '#3a342c'
    ctx.fillRect(-2, 5, 4, 4)
  } else if (rig === 'gyro') {
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(0, 2, 12, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#2a1d14'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-8, 2)
    ctx.lineTo(-16, 4)
    ctx.stroke()
    ctx.save()
    ctx.translate(0, -6)
    ctx.rotate(time * 16)
    ctx.strokeStyle = 'rgba(40,40,40,0.8)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-16, 0)
    ctx.lineTo(16, 0)
    ctx.stroke()
    ctx.restore()
    ears(ctx, -2, -2, body)
  } else if (rig === 'balloon') {
    ctx.strokeStyle = '#6b4328'
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.lineTo(0, -2)
    ctx.stroke()
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(0, -8, 10, 13, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.fillRect(-6, -10, 12, 3)
    ctx.fillStyle = '#8d6b4a'
    ctx.fillRect(-5, 8, 10, 5)
    ears(ctx, -2, 8, '#c48a52')
  }
  if (def.boss) {
    ctx.fillStyle = '#f0d36a'
    ctx.beginPath()
    ctx.moveTo(-4, -14)
    ctx.lineTo(-2, -20)
    ctx.lineTo(0, -14)
    ctx.lineTo(2, -20)
    ctx.lineTo(4, -14)
    ctx.fill()
  }
  if (maxShield > 0 && shield > 0) {
    ctx.strokeStyle = `rgba(150, 220, 255, ${0.35 + (shield / maxShield) * 0.5})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 16, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function wheel(ctx: Ctx, x: number, y: number, r: number, time: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(time * 10)
  ctx.fillStyle = '#241c14'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#d9cbb8'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(-r + 1, 0)
  ctx.lineTo(r - 1, 0)
  ctx.moveTo(0, -r + 1)
  ctx.lineTo(0, r - 1)
  ctx.stroke()
  ctx.restore()
}

function smoke(ctx: Ctx, x: number, y: number, time: number) {
  const puff = (time * 2) % 1
  ctx.fillStyle = `rgba(90, 90, 90, ${0.35 * (1 - puff)})`
  ctx.beginPath()
  ctx.arc(x - 6 - puff * 10, y - puff * 8, 2 + puff * 3, 0, Math.PI * 2)
  ctx.fill()
}

function ears(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x - 3, y)
  ctx.lineTo(x - 1, y - 6)
  ctx.lineTo(x + 1, y)
  ctx.moveTo(x + 2, y)
  ctx.lineTo(x + 4, y - 6)
  ctx.lineTo(x + 6, y)
  ctx.fill()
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

export function drawCheeseDoor(ctx: Ctx, flash: number) {
  ctx.save()
  ctx.translate(18, 0)
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.beginPath()
  ctx.ellipse(0, 8, 22, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#6b4228'
  ctx.beginPath()
  ctx.moveTo(-18, 8)
  ctx.lineTo(-18, -8)
  ctx.quadraticCurveTo(-18, -28, 0, -30)
  ctx.quadraticCurveTo(18, -28, 18, -8)
  ctx.lineTo(18, 8)
  ctx.fill()
  ctx.fillStyle = flash > 0 ? '#ffb4a8' : '#f2c14a'
  ctx.beginPath()
  ctx.arc(0, -6, 14, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e0a83a'
  ctx.beginPath()
  ctx.arc(-4, -10, 3, 0, Math.PI * 2)
  ctx.arc(5, -4, 2.4, 0, Math.PI * 2)
  ctx.arc(-2, 0, 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function drawWarFlag(ctx: Ctx, time: number) {
  ctx.save()
  ctx.strokeStyle = '#4a301c'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, 10)
  ctx.lineTo(0, -16)
  ctx.stroke()
  const w = Math.sin(time * 3) * 2
  ctx.fillStyle = '#c62828'
  ctx.beginPath()
  ctx.moveTo(0, -16)
  ctx.lineTo(16, -10 + w)
  ctx.lineTo(0, -2)
  ctx.fill()
  ctx.restore()
}
