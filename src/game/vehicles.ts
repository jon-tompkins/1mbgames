type Ctx = CanvasRenderingContext2D

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = 'rgba(236, 220, 184, 0.45)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 244, 214, 0.18)'
  ctx.fillRect(x + 2, y + 1.5, w * 0.45, 1.4)
}

function wheels(ctx: Ctx, w: number, h: number, time: number) {
  ctx.fillStyle = '#2a2824'
  const spin = time * 9
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.save()
      ctx.translate(sx * w * 0.36, sy * h * 0.34)
      ctx.rotate(spin)
      ctx.fillRect(-4.5, -2, 9, 4)
      ctx.restore()
    }
  }
}

export function drawShadow(ctx: Ctx, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(48, 36, 18, 0.28)'
  ctx.beginPath()
  ctx.ellipse(2, 5, rx, ry, 0.1, 0, Math.PI * 2)
  ctx.fill()
}

function jeep(ctx: Ctx, fill: string, time: number, small: number) {
  ctx.save()
  ctx.scale(small, small)
  wheels(ctx, 30, 16, time)
  box(ctx, -15, -8, 30, 16, 4, fill)
  box(ctx, -5, -5, 11, 8, 2, '#3c4436')
  ctx.fillStyle = '#c2b48a'
  ctx.fillRect(8, -1.6, 7, 3.2)
  ctx.restore()
}

function apc(ctx: Ctx, time: number) {
  wheels(ctx, 40, 18, time * 0.7)
  box(ctx, -21, -9, 42, 18, 3, '#4a5440')
  box(ctx, -8, -6, 16, 12, 2, '#34382e')
  ctx.fillStyle = '#6e684c'
  ctx.fillRect(8, -1.6, 11, 3.2)
}

function tank(ctx: Ctx, time: number, big: number) {
  ctx.save()
  ctx.scale(big, big)
  box(ctx, -18, -11, 36, 22, 3, '#454c3e')
  ctx.fillStyle = '#2a2e28'
  ctx.fillRect(-18, -11, 36, 4.5)
  ctx.fillRect(-18, 6.5, 36, 4.5)
  ctx.strokeStyle = 'rgba(190, 176, 140, 0.4)'
  ctx.lineWidth = 1
  const shift = (time * 24) % 6
  for (let i = -15 + shift; i < 16; i += 6) {
    ctx.beginPath()
    ctx.moveTo(i, -11)
    ctx.lineTo(i, -7)
    ctx.moveTo(i, 7)
    ctx.lineTo(i, 11)
    ctx.stroke()
  }
  ctx.fillStyle = '#5c664c'
  ctx.beginPath()
  ctx.arc(-1, 0, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2e332c'
  ctx.fillRect(3, -1.5, 16, 3)
  ctx.restore()
}

function truck(ctx: Ctx, time: number) {
  wheels(ctx, 44, 16, time)
  box(ctx, -22, -8, 18, 16, 3, '#5c4038')
  box(ctx, -4, -8, 26, 16, 2, '#5a6248')
  ctx.strokeStyle = '#3a3428'
  ctx.strokeRect(-2, -6, 20, 12)
}

function plane(ctx: Ctx, wide: number, slim: number) {
  ctx.save()
  ctx.scale(wide, slim)
  ctx.fillStyle = '#5c6660'
  ctx.beginPath()
  ctx.moveTo(22, 0)
  ctx.lineTo(-14, 4.5)
  ctx.lineTo(-10, 0)
  ctx.lineTo(-14, -4.5)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#6e7870'
  ctx.beginPath()
  ctx.moveTo(2, 0)
  ctx.lineTo(-8, 15)
  ctx.lineTo(-2, 0)
  ctx.lineTo(-8, -15)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#3a4038'
  ctx.fillRect(-16, -3.5, 7, 7)
  ctx.restore()
}

function heli(ctx: Ctx, time: number) {
  box(ctx, -14, -6, 28, 12, 6, '#566048')
  ctx.fillStyle = '#3a4034'
  ctx.fillRect(6, -1.6, 14, 3.2)
  ctx.save()
  ctx.rotate(time * 16)
  ctx.globalAlpha = 0.55
  ctx.strokeStyle = '#2a2820'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(-20, 0)
  ctx.lineTo(20, 0)
  ctx.moveTo(0, -20)
  ctx.lineTo(0, 20)
  ctx.stroke()
  ctx.restore()
}

function gun(ctx: Ctx, barrels: number, length: number) {
  box(ctx, -12, -9, 22, 18, 4, '#5a5848')
  ctx.fillStyle = '#4a5240'
  ctx.beginPath()
  ctx.arc(-1, 0, 6.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2c3028'
  for (let i = 0; i < barrels; i++) {
    ctx.fillRect(3, (i - (barrels - 1) / 2) * 3.2 - 1.2, length, 2.4)
  }
}

export function drawUnit(ctx: Ctx, id: string, time: number, scale = 1) {
  ctx.save()
  ctx.scale(scale, scale)
  if (id === 'scout' || id === 'runner' || id === 'swarm') jeep(ctx, id === 'runner' ? '#6a6450' : '#5a6244', time, id === 'swarm' ? 0.7 : id === 'runner' ? 0.84 : 1)
  else if (id === 'armor' || id === 'shield') apc(ctx, time)
  else if (id === 'walker' || id === 'heavy' || id.startsWith('boss')) tank(ctx, time, id.startsWith('boss') ? 1.25 : 1)
  else if (id === 'healer') truck(ctx, time)
  else if (id === 'gyro') heli(ctx, time)
  else if (id === 'jet') plane(ctx, 0.85, 0.62)
  else if (id === 'bomber' || id === 'balloon') plane(ctx, 1.2, 1.05)
  else if (id === 'flyer') plane(ctx, 1, 0.9)
  else if (id === 'gatling') gun(ctx, 3, 12)
  else if (id === 'flak') gun(ctx, 2, 11)
  else if (id === 'sniper') gun(ctx, 1, 20)
  else if (id === 'crumb') gun(ctx, 1, 14)
  else if (id === 'mortar') {
    box(ctx, -10, -8, 20, 16, 4, '#5c5848')
    ctx.strokeStyle = '#34382e'
    ctx.lineWidth = 3.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-2, 3)
    ctx.lineTo(12, -8)
    ctx.stroke()
  } else if (id === 'frost') {
    box(ctx, -9, -8, 18, 16, 4, '#5a6468')
    ctx.fillStyle = '#9aabb4'
    ctx.beginPath()
    ctx.ellipse(2, 0, 8, 5, 0.5, 0, Math.PI * 2)
    ctx.fill()
  } else if (id === 'sam') {
    box(ctx, -11, -8, 22, 16, 3, '#4c5644')
    ctx.fillStyle = '#7a7058'
    for (let i = -1; i <= 1; i++) ctx.fillRect(2, i * 4 - 1.2, 12, 2.4)
  } else if (id === 'press') {
    box(ctx, -13, -8, 26, 16, 2, '#6a5c44')
    ctx.strokeStyle = '#3a3428'
    ctx.strokeRect(-6, -5, 14, 10)
  } else {
    ctx.strokeStyle = '#5a5844'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.lineTo(0, -14)
    ctx.stroke()
    ctx.fillStyle = '#7a3430'
    ctx.beginPath()
    ctx.moveTo(0, -16)
    ctx.lineTo(7, -6)
    ctx.lineTo(-7, -6)
    ctx.fill()
  }
  ctx.restore()
}
