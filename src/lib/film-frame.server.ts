import sharp from 'sharp'
import type { Box, VideoFormat } from './presentation-video/plan'

// A photo of a car is wide; a Reel is tall. Rendered in the photo's own frame, the car left almost
// half of a vertical film to a plain colour (Ben, 31/12/2026: « pas de partie inactive »). So a photo
// made for a film is first laid on a canvas of the film's shape, and the model draws the place up to
// every edge (carPrompts.ts, CANVAS). The canvas is a flat grey: a blurred copy was taken for a real
// backdrop and kept.

/** How large the car stands in the film's frame at most, and how high its middle is. */
export const FILM_CAR: Record<VideoFormat, { width: number; height: number; y: number }> = {
  vertical: { width: 0.88, height: 0.34, y: 0.42 },
  square: { width: 0.86, height: 0.54, y: 0.43 },
  landscape: { width: 0.64, height: 0.56, y: 0.43 },
}
export const FILM_RATIO = { vertical: '9:16', square: '1:1', landscape: '16:9' } as const
const SHAPE: Record<VideoFormat, number> = { vertical: 9 / 16, square: 1, landscape: 16 / 9 }
const LONG_SIDE = 1920
const GREY = { r: 128, g: 128, b: 128 }

export interface CanvasPlan { width: number; height: number; left: number; top: number }

/** The canvas, in the photo's pixels: `left` and `top` are its corner in the photo. Pure. */
export function planCanvas(photo: { width: number; height: number }, box: Box | null, format: VideoFormat): CanvasPlan {
  const b = box ?? { x0: 0.06, y0: 0.28, x1: 0.94, y1: 0.82 }
  const car = FILM_CAR[format]
  const width = Math.max(((b.x1 - b.x0) * photo.width) / car.width, (((b.y1 - b.y0) * photo.height) / car.height) * SHAPE[format])
  const height = width / SHAPE[format]
  return { width, height, left: ((b.x0 + b.x1) / 2) * photo.width - width / 2, top: ((b.y0 + b.y1) / 2) * photo.height - car.y * height }
}

export interface FilmFrame {
  image: Buffer
  width: number
  height: number
  /** Where the photo lies on the canvas, in pixels. */
  photo: { left: number; top: number; width: number; height: number }
  /** The car's place on the canvas, when it was read on the photo. */
  car: Box | null
}

export async function toFilmFrame(file: Buffer, box: Box | null, format: VideoFormat): Promise<FilmFrame> {
  const { data, info } = await sharp(file).rotate().removeAlpha().toBuffer({ resolveWithObject: true })
  const plan = planCanvas(info, box, format)
  const [x0, y0] = [Math.max(0, Math.round(plan.left)), Math.max(0, Math.round(plan.top))]
  const [x1, y1] = [Math.min(info.width, Math.round(plan.left + plan.width)), Math.min(info.height, Math.round(plan.top + plan.height))]
  const scale = LONG_SIDE / Math.max(plan.width, plan.height)
  const [width, height] = [Math.round(plan.width * scale), Math.round(plan.height * scale)]
  const [left, top] = [Math.max(0, Math.round((x0 - plan.left) * scale)), Math.max(0, Math.round((y0 - plan.top) * scale))]
  const photo = { left, top, width: Math.min(width - left, Math.max(1, Math.round((x1 - x0) * scale))), height: Math.min(height - top, Math.max(1, Math.round((y1 - y0) * scale))) }
  const piece = await sharp(data).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).resize(photo.width, photo.height, { fit: 'fill' }).toBuffer()
  const image = await sharp({ create: { width, height, channels: 3, background: GREY } }).composite([{ input: piece, left, top }]).jpeg({ quality: 92 }).toBuffer()
  const on = (x: number, y: number) => [Math.min(1, Math.max(0, (x * info.width - plan.left) / plan.width)), Math.min(1, Math.max(0, (y * info.height - plan.top) / plan.height))]
  const car = box ? (([a, b], [c, d]) => ({ x0: a, y0: b, x1: c, y1: d }))(on(box.x0, box.y0), on(box.x1, box.y1)) : null
  return { image, width, height, photo, car }
}

/** Mean difference beyond which the model moved the photo: laying it back would show its edges twice. */
const MOVED = 22

/**
 * The dealer's photo laid back over the same photo made larger by the model: the car and all around
 * it are his own pixels, only what is past the edges was drawn. The two melt over a narrow strip.
 */
export async function keepPhoto(drawn: Buffer, canvas: FilmFrame): Promise<{ image: Buffer; kept: boolean }> {
  const { width, height, photo } = canvas
  const under = await sharp(drawn).resize(width, height, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const over = await sharp(canvas.image).removeAlpha().raw().toBuffer()
  const [right, bottom] = [photo.left + photo.width, photo.top + photo.height]
  // The strip along the photo's edges: how far apart the two are there, and by how much in each colour.
  const strip = Math.round(Math.min(photo.width, photo.height) * 0.06)
  const gap = [0, 0, 0]
  let apart = 0
  let n = 0
  const inset = (x: number, y: number) => Math.min(photo.left ? x - photo.left : Infinity, right < width ? right - 1 - x : Infinity, photo.top ? y - photo.top : Infinity, bottom < height ? bottom - 1 - y : Infinity)
  for (let y = photo.top; y < bottom; y += 2) for (let x = photo.left; x < right; x += 2) {
    if (inset(x, y) > strip) continue
    const i = (y * width + x) * 3
    for (let c = 0; c < 3; c++) { const d = over[i + c] - under[i + c]; gap[c] += d; apart += Math.abs(d) / 3 }
    n++
  }
  if (n && apart / n > MOVED) return { image: drawn, kept: false }
  const shift = gap.map(g => (n ? g / n : 0))
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3
    const inside = x >= photo.left && x < right && y >= photo.top && y < bottom
    const weight = inside ? Math.min(1, inset(x, y) / strip) : 0
    for (let c = 0; c < 3; c++) under[i + c] = Math.min(255, Math.max(0, Math.round(over[i + c] * weight + (under[i + c] + shift[c]) * (1 - weight))))
  }
  return { image: await sharp(under, { raw: { width, height, channels: 3 } }).jpeg({ quality: 94 }).toBuffer(), kept: true }
}
