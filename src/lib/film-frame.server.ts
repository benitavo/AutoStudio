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

type Spot = CanvasPlan

/**
 * Where the model put the photo in its answer. It is asked to leave it where it lies, and one time
 * in two draws it a little smaller or lower (31/12/2026): the same picture is looked for around that
 * place, on small grey copies, first by large steps, then by fine ones.
 */
async function findPhoto(drawn: Buffer, canvas: FilmFrame): Promise<Spot> {
  const { width, height, photo } = canvas
  let best = { scale: 1, x: photo.left, y: photo.top }
  const levels = [{ to: 90, scales: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1], span: 0.2 }, { to: 270, scales: [-0.03, -0.02, -0.01, 0, 0.01, 0.02, 0.03], span: 0.02 }, { to: 800, scales: [-0.006, -0.003, 0, 0.003, 0.006], span: 0.005 }]
  for (const [level, { to, scales, span }] of levels.entries()) {
    const k = to / Math.max(width, height)
    const [w, h] = [Math.round(width * k), Math.round(height * k)]
    const page = await sharp(drawn).resize(w, h, { fit: 'fill' }).greyscale().raw().toBuffer()
    const from = best
    let least = Infinity
    for (const step of scales) {
      const scale = level ? from.scale + step : step
      const [pw, ph] = [Math.round(photo.width * scale * k), Math.round(photo.height * scale * k)]
      if (pw < 8 || ph < 8) continue
      const piece = await sharp(canvas.image).extract(photo).resize(pw, ph, { fit: 'fill' }).greyscale().raw().toBuffer()
      // The middle of the photo stays under what is looked for: a smaller copy is not a moved one.
      const [cx, cy] = level ? [from.x + (from.scale - scale) * photo.width / 2, from.y + (from.scale - scale) * photo.height / 2] : [photo.left + (1 - scale) * photo.width / 2, photo.top + (1 - scale) * photo.height / 2]
      const reach = Math.max(1, Math.round(span * Math.max(w, h)))
      const every = Math.max(1, Math.round(pw / 60))
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        const [x0, y0] = [Math.round(cx * k) + dx, Math.round(cy * k) + dy]
        let sum = 0
        let n = 0
        for (let y = 0; y < ph; y += every) for (let x = 0; x < pw; x += every) {
          const [X, Y] = [x0 + x, y0 + y]
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue
          sum += Math.abs(page[Y * w + X] - piece[y * pw + x]); n++
        }
        // Slid out of the page, a photo has less to be compared with: that is no match.
        if (n < (pw / every) * (ph / every) * 0.8) continue
        if (sum / n < least) { least = sum / n; best = { scale, x: x0 / k, y: y0 / k } }
      }
    }
  }
  const { scale, x, y } = best
  return { left: Math.round(x), top: Math.round(y), width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) }
}

/** Mean difference beyond which the model moved the photo: laying it back would show its edges twice. */
const MOVED = 22

/**
 * The dealer's photo laid back over the same photo made larger by the model: the car and all around
 * it are his own pixels, only what is past the edges was drawn. The two melt over a narrow strip.
 */
export async function keepPhoto(drawn: Buffer, canvas: FilmFrame): Promise<{ image: Buffer; kept: boolean }> {
  const { width, height } = canvas
  const spot = await findPhoto(drawn, canvas)
  // What of it is on the page.
  const photo = { left: Math.max(0, spot.left), top: Math.max(0, spot.top), width: 0, height: 0 }
  photo.width = Math.min(width, spot.left + spot.width) - photo.left
  photo.height = Math.min(height, spot.top + spot.height) - photo.top
  const under = await sharp(drawn).resize(width, height, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const piece = await sharp(await sharp(canvas.image).extract(canvas.photo).resize(spot.width, spot.height, { fit: 'fill' }).toBuffer())
    .extract({ left: photo.left - spot.left, top: photo.top - spot.top, width: photo.width, height: photo.height }).png().toBuffer()
  const over = await sharp({ create: { width, height, channels: 3, background: GREY } }).composite([{ input: piece, left: photo.left, top: photo.top }]).removeAlpha().raw().toBuffer()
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
  // Drawn smaller, the car is brought back to its size in the film: the page is cut around it.
  const scale = Math.min(1, spot.width / canvas.photo.width)
  const [cutWidth, cutHeight] = [Math.round(width * scale), Math.round(height * scale)]
  const cut = {
    left: Math.min(width - cutWidth, Math.max(0, Math.round(spot.left - canvas.photo.left * scale))),
    top: Math.min(height - cutHeight, Math.max(0, Math.round(spot.top - canvas.photo.top * scale))),
    width: cutWidth, height: cutHeight,
  }
  return { image: await sharp(under, { raw: { width, height, channels: 3 } }).extract(cut).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).jpeg({ quality: 94 }).toBuffer(), kept: true }
}
