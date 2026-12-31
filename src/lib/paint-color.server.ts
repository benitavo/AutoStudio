import sharp from 'sharp'
import type { Box } from './presentation-video/plan'

// The car's colour, held to its photo's. The image model lights the car as its room does, and in
// front of a wooden wall a grey car came back brown (31/12/2026): a dealer cannot sell it with that.
// The hue of the bodywork is measured on the photo and on the render; when the render has drifted,
// it is brought back, on the pixels of the paint alone. Lab, so that light and shade do not move.

/** Beyond this distance in hue (a, b) the paint reads as another colour. */
const DRIFT = 5
/** What is left of the room's own tint: a car with none of it looks pasted. */
const AMBIENT = 2.5

const linear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
const gamma = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
const inverse = (t: number) => (t > 0.206893 ? t ** 3 : (t - 16 / 116) / 7.787)

function toLab(r: number, g: number, b: number): [number, number, number] {
  const [R, G, B] = [linear[r], linear[g], linear[b]]
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505)
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B)
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
function toRgb(L: number, a: number, b: number): [number, number, number] {
  const y = (L + 16) / 116
  const [X, Y, Z] = [0.9505 * inverse(y + a / 500), inverse(y), 1.089 * inverse(y - b / 200)]
  return [gamma(3.2406 * X - 1.5372 * Y - 0.4986 * Z), gamma(-0.9689 * X + 1.8758 * Y + 0.0415 * Z), gamma(0.0557 * X - 0.204 * Y + 1.057 * Z)].map(v => Math.min(255, Math.max(0, Math.round(v)))) as [number, number, number]
}

const median = (values: number[]) => values.sort((p, q) => p - q)[values.length >> 1]

/** The usual hue of the car: the middle one of the heart of its box, neither lamps nor deep black. */
function hueOf(pixels: Buffer, width: number, height: number, box: Box): { a: number; b: number } | null {
  const at = (from: number, to: number, share: number) => from + (to - from) * share
  const [x0, x1] = [Math.round(at(box.x0, box.x1, 0.15) * width), Math.round(at(box.x0, box.x1, 0.85) * width)]
  const [y0, y1] = [Math.round(at(box.y0, box.y1, 0.3) * height), Math.round(at(box.y0, box.y1, 0.8) * height)]
  const as: number[] = []
  const bs: number[] = []
  const step = Math.max(1, Math.round((x1 - x0) / 160))
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
    const i = (y * width + x) * 3
    const [L, a, b] = toLab(pixels[i], pixels[i + 1], pixels[i + 2])
    if (L > 12 && L < 92) { as.push(a); bs.push(b) }
  }
  return as.length < 200 ? null : { a: median(as), b: median(bs) }
}

export interface PaintResult { image: Buffer; mimeType: string; /** How far the hue had drifted; null when it could not be measured. */ drift: number | null; corrected: boolean }

/** The render with the paint of the photo. `photoBox` and `box` are the car's place in each. */
export async function keepPaint(photo: Buffer, photoBox: Box | null, render: { data: Buffer; mimeType: string }, box: Box | null): Promise<PaintResult> {
  const as = { image: render.data, mimeType: render.mimeType }
  if (!photoBox || !box) return { ...as, drift: null, corrected: false }
  try {
    const small = await sharp(photo).rotate().resize(900, 900, { fit: 'inside' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
    const { data, info } = await sharp(render.data).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
    const { width: w, height: h } = info
    const [was, is] = [hueOf(small.data, small.info.width, small.info.height, photoBox), hueOf(data, w, h, box)]
    if (!was || !is) return { ...as, drift: null, corrected: false }
    const [da, db] = [is.a - was.a, is.b - was.b]
    const drift = Math.hypot(da, db)
    if (drift <= DRIFT) return { ...as, drift, corrected: false }
    const back = 1 - AMBIENT / drift
    const [x0, x1, y0, y1] = [Math.floor(box.x0 * w), Math.min(w, Math.ceil(box.x1 * w)), Math.floor(box.y0 * h), Math.min(h, Math.ceil(box.y1 * h))]
    const soft = (x1 - x0) * 0.03
    // The wall behind and the lamps are of another hue than the paint: they stay. Between the two
    // the change fades, so no edge shows.
    const reach = Math.max(9, drift)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 3
      const [L, a, b] = toLab(data[i], data[i + 1], data[i + 2])
      const away = Math.hypot(a - is.a, b - is.b) / reach
      if (away > 2) continue
      const edge = Math.min(1, Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y) / soft)
      const weight = Math.exp(-away * away) * edge * back
      const rgb = toRgb(L, a - da * weight, b - db * weight)
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]
    }
    return { image: await sharp(data, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer(), mimeType: 'image/png', drift, corrected: true }
  } catch {
    return { ...as, drift: null, corrected: false }
  }
}
