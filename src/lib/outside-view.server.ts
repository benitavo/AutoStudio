import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { cameraAxes, FOCAL, type CabinPose, type Size } from './cabin-pose.server'

// The decor behind the glass of a photo of the inside. The model lays the picture of the decor over
// the photo's own frame: what shows through a window is what that picture holds at the same spot.
// Windows sit in the upper part of such a photo, where the decor's picture, taken for a whole car,
// holds its ceiling: the room seemed tipped upwards (Antoine, 2026-12-27). The picture is therefore
// framed again before it is sent, its horizon at the height of the windows. It is only ever
// enlarged and cut, never stretched nor filled in.

/** A dealer's own background: a photo of a room held about level. */
export const OWN_HORIZON = 0.45

/** Where the outside is seen in the photo, 0 to 1 from the top: the usual height of the openings,
 *  the larger ones counting more, and the bottom of the lowest one. */
export interface OutsideBand { top: number; bottom: number; lowest: number }
/** Part of the photo, 0 to 1 from the left and the top. */
export interface Opening { left: number; top: number; right: number; bottom: number }

/** When the photo's reading did not say. */
const USUAL_BAND: OutsideBand = { top: 0.08, bottom: 0.38, lowest: 1 }

/** The band, from the boxes read on the photo ([top, left, bottom, right], thousandths of its sides),
 *  or undefined when none makes sense. Boxes and not two heights: asked for the heights, the reading
 *  of an open boot took in its whole opening and the ceiling came back (2026-12-27). */
export function bandFromBoxes(boxes: unknown): OutsideBand | undefined {
  if (!Array.isArray(boxes)) return undefined
  let area = 0, top = 0, bottom = 0, lowest = 0
  for (const box of boxes) {
    if (!Array.isArray(box) || box.length !== 4 || !box.every(v => typeof v === 'number' && v >= 0 && v <= 1000)) continue
    const [y0, x0, y1, x1] = box as number[]
    const size = (y1 - y0) * (x1 - x0)
    // Too thin to tell anything, or the whole cabin taken for an opening.
    if (y1 - y0 < 30 || x1 - x0 < 30 || (y1 - y0 > 600 && x1 - x0 > 600)) continue
    area += size; top += y0 * size; bottom += y1 * size
    lowest = Math.max(lowest, y1)
  }
  return area ? { top: top / area / 1000, bottom: bottom / area / 1000, lowest: lowest / 1000 } : undefined
}

/** The horizon in the photo: a phone in or beside a car is held at the height of its windows, so the
 *  horizon crosses them; just under their middle, to show some floor and little ceiling. */
export function horizonOf(band: OutsideBand = USUAL_BAND): number {
  return Math.min(0.7, Math.max(0.12, band.top + (band.bottom - band.top) * 0.55))
}

/** What to keep of a picture (width x height), and at which size, for a frame of the photo's ratio. */
export function outsideCrop(width: number, height: number, ratio: number, from: number, to: number) {
  // The largest window of that ratio that holds the horizon at `to` without leaving the picture.
  const h = Math.min(height, width / ratio, from * height / to, (1 - from) * height / (1 - to))
  const w = h * ratio
  return {
    left: Math.round((width - w) / 2),
    top: Math.max(0, Math.round(from * height - to * h)),
    width: Math.floor(w),
    height: Math.floor(h),
  }
}

/** A dealer's own background, framed for the photo. */
export async function frameOutside(decor: Buffer, photo: { width: number; height: number }, band: OutsideBand | undefined, horizon = OWN_HORIZON): Promise<Buffer> {
  const upright = await sharp(decor).rotate().toBuffer({ resolveWithObject: true })
  const crop = outsideCrop(upright.info.width, upright.info.height, photo.width / photo.height, horizon, horizonOf(band))
  crop.height = Math.min(crop.height, upright.info.height - crop.top)
  return sharp(upright.data).extract(crop).resize({ width: 1200 }).jpeg({ quality: 90 }).toBuffer()
}

// A decor all round, seen from the driver's cabin of a car parked square in it (decor_views.py,
// --view=cabine): what the photo's own camera would see through the glass is cut from it, at its very
// angle, so that the walls run along and across the car.
/** Degrees above and below the horizon the picture holds, its middle being straight ahead. */
const UP = 45
const DOWN = 60
const CUT_SIDE = 1200

export interface Panorama { data: Buffer; width: number; height: number }
const panoramas = new Map<string, Promise<Panorama>>()

function loadPanorama(slug: string): Promise<Panorama> {
  const cached = panoramas.get(slug)
  if (cached) return cached
  const promise = readFile(path.join(process.cwd(), 'public', 'background', 'angles', slug, 'cabine.jpg'))
    .then(jpeg => sharp(jpeg).removeAlpha().raw().toBuffer({ resolveWithObject: true }))
    .then(({ data, info }) => ({ data, width: info.width, height: info.height }))
  promise.catch(() => panoramas.delete(slug))
  panoramas.set(slug, promise)
  return promise
}

export async function decorFromCabin(slug: string, pose: CabinPose, photo: Size): Promise<Buffer> {
  return cutPanorama(await loadPanorama(slug), pose, photo)
}

/** What a camera at that angle, of the photo's shape, sees of the picture all round. */
export async function cutPanorama(pano: Panorama, pose: CabinPose, photo: Size): Promise<Buffer> {
  const long = Math.max(photo.width, photo.height)
  const width = Math.round(photo.width / long * CUT_SIDE)
  const height = Math.round(photo.height / long * CUT_SIDE)
  const cam = cameraAxes(pose)
  const out = Buffer.alloc(width * height * 3)
  for (let v = 0; v < height; v++) {
    const y = (height / 2 - v - 0.5) / CUT_SIDE / FOCAL
    for (let u = 0; u < width; u++) {
      const x = (u + 0.5 - width / 2) / CUT_SIDE / FOCAL
      const dx = cam.ahead[0] + x * cam.right[0] + y * cam.up[0]
      const dy = cam.ahead[1] + x * cam.right[1] + y * cam.up[1]
      const dz = cam.ahead[2] + x * cam.right[2] + y * cam.up[2]
      const lon = Math.atan2(dx, dy) / (2 * Math.PI) + 0.5
      const lat = Math.atan2(dz, Math.hypot(dx, dy)) * 180 / Math.PI
      const px = lon * pano.width - 0.5
      // Straight up or down, past the picture's edge: its last line, always behind the cabin.
      const py = Math.min(pano.height - 1, Math.max(0, (UP - lat) / (UP + DOWN) * pano.height - 0.5))
      const x0 = Math.floor(px), y0 = Math.floor(py)
      const fx = px - x0, fy = py - y0
      const left = (x0 + pano.width) % pano.width, right = (left + 1) % pano.width
      const top = y0 * pano.width, bottom = Math.min(pano.height - 1, y0 + 1) * pano.width
      for (let c = 0; c < 3; c++) {
        const above = pano.data[(top + left) * 3 + c] * (1 - fx) + pano.data[(top + right) * 3 + c] * fx
        const below = pano.data[(bottom + left) * 3 + c] * (1 - fx) + pano.data[(bottom + right) * 3 + c] * fx
        out[(v * width + u) * 3 + c] = above * (1 - fy) + below * fy
      }
    }
  }
  return sharp(out, { raw: { width, height, channels: 3 } }).jpeg({ quality: 90 }).toBuffer()
}
