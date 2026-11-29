import { SPRITE_FRAMES, type SpriteName } from './sprite-frames'

const img = new Image()
img.src = './sprites.webp'

export const spritesReady: Promise<void> = new Promise((resolve) => {
  if (img.complete && img.naturalWidth > 0) resolve()
  else img.addEventListener('load', () => resolve(), { once: true })
})

export function spritesLoaded(): boolean {
  return img.complete && img.naturalWidth > 0
}

const patterns = new Map<string, CanvasPattern | null>()
const slices = new Map<string, HTMLCanvasElement>()

function sliceOf(name: SpriteName): HTMLCanvasElement | null {
  if (!spritesLoaded()) return null
  const hit = slices.get(name)
  if (hit) return hit
  const f = SPRITE_FRAMES[name]
  const canvas = document.createElement('canvas')
  canvas.width = f.w
  canvas.height = f.h
  canvas.getContext('2d')?.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h)
  slices.set(name, canvas)
  return canvas
}

function frameCanvas(name: SpriteName): HTMLCanvasElement | null {
  if (!spritesLoaded()) return null
  const f = SPRITE_FRAMES[name]
  const canvas = document.createElement('canvas')
  canvas.width = f.w
  canvas.height = f.h
  canvas.getContext('2d')?.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h)
  return canvas
}

export function terrainPattern(kind: 'tex-grass' | 'tex-road'): CanvasPattern | null {
  if (!spritesLoaded()) return null
  const hit = patterns.get(kind)
  if (hit !== undefined) return hit
  const canvas = frameCanvas(kind)
  const ctx = canvas?.getContext('2d')
  const pattern = canvas && ctx ? ctx.createPattern(canvas, 'repeat') : null
  patterns.set(kind, pattern)
  return pattern
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  name: SpriteName,
  x: number,
  y: number,
  height: number,
  flip = false,
  bodyOnly = false,
): number {
  const f = SPRITE_FRAMES[name]
  const w = (f.w / f.h) * height
  if (!spritesLoaded()) return w
  ctx.save()
  ctx.translate(x, y)
  if (!bodyOnly) {
    ctx.fillStyle = 'rgba(50, 36, 16, 0.3)'
    ctx.beginPath()
    ctx.ellipse(5, 3, Math.max(10, w * 0.32), Math.max(4, height * 0.07), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  if (flip) ctx.scale(-1, 1)
  const slice = sliceOf(name)
  if (slice) ctx.drawImage(slice, -w / 2, -height, w, height)
  else ctx.drawImage(img, f.x, f.y, f.w, f.h, -w / 2, -height, w, height)
  ctx.restore()
  return w
}

export function spriteIcon(canvas: HTMLCanvasElement, name: SpriteName) {
  const ctx = canvas.getContext('2d')
  const f = SPRITE_FRAMES[name]
  if (!ctx || !spritesLoaded()) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const scale = Math.min(canvas.width / f.w, canvas.height / f.h) * 0.92
  const w = f.w * scale
  const h = f.h * scale
  ctx.drawImage(img, f.x, f.y, f.w, f.h, (canvas.width - w) / 2, canvas.height - h - 2, w, h)
}
