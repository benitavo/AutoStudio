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

export async function toFilmFrame(file: Buffer, box: Box | null, format: VideoFormat): Promise<Buffer> {
  const { data, info } = await sharp(file).rotate().removeAlpha().toBuffer({ resolveWithObject: true })
  const plan = planCanvas(info, box, format)
  const [x0, y0] = [Math.max(0, Math.round(plan.left)), Math.max(0, Math.round(plan.top))]
  const [x1, y1] = [Math.min(info.width, Math.round(plan.left + plan.width)), Math.min(info.height, Math.round(plan.top + plan.height))]
  const scale = LONG_SIDE / Math.max(plan.width, plan.height)
  const [width, height] = [Math.round(plan.width * scale), Math.round(plan.height * scale)]
  const [left, top] = [Math.max(0, Math.round((x0 - plan.left) * scale)), Math.max(0, Math.round((y0 - plan.top) * scale))]
  const piece = await sharp(data).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    .resize(Math.min(width - left, Math.max(1, Math.round((x1 - x0) * scale))), Math.min(height - top, Math.max(1, Math.round((y1 - y0) * scale))), { fit: 'fill' }).toBuffer()
  return sharp({ create: { width, height, channels: 3, background: GREY } }).composite([{ input: piece, left, top }]).jpeg({ quality: 92 }).toBuffer()
}
