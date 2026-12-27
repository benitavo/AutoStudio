import sharp from 'sharp'

// The decor behind the glass of a photo of the inside. The model lays the picture of the decor over
// the photo's own frame: what shows through a window is what that picture holds at the same spot.
// Windows sit in the upper part of such a photo, where the decor's picture, taken for a whole car,
// holds its ceiling: the room seemed tipped upwards (Antoine, 2026-12-27). The picture is therefore
// framed again before it is sent, its horizon at the height of the windows. It is only ever
// enlarged and cut, never stretched nor filled in.

/** Where the horizon is in the pictures of the decors, from the top: the camera of decor_views.py is
 *  1.30 m high and looks slightly down (EYE, AIM, DIST, LENS). */
export const DECOR_HORIZON = 0.404
/** A dealer's own background: a photo of a room held about level. */
export const OWN_HORIZON = 0.45

/** Where the outside is seen in the photo, 0 to 1 from the top: the usual height of the openings,
 *  the larger ones counting more, and the bottom of the lowest one. */
export interface OutsideBand { top: number; bottom: number; lowest: number }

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

export async function frameOutside(decor: Buffer, photo: { width: number; height: number }, band: OutsideBand | undefined, horizon: number): Promise<Buffer> {
  const upright = await sharp(decor).rotate().toBuffer({ resolveWithObject: true })
  const crop = outsideCrop(upright.info.width, upright.info.height, photo.width / photo.height, horizon, horizonOf(band))
  crop.height = Math.min(crop.height, upright.info.height - crop.top)
  return sharp(upright.data).extract(crop).resize({ width: 1200 }).jpeg({ quality: 90 }).toBuffer()
}
