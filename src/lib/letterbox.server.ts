import sharp from 'sharp'

// Dealers send phone screenshots of an ad (2026-12-17 batch: a 3008 and a Mégane): the photo sits
// between two black bands with the viewer's « 1 sur 6 », and the render kept that tall frame with a
// small car in it. The bands are cut off before anything else, so the render takes the photo's
// own frame. Only near-pure black counts as a band (a real dark ceiling is never this uniform), and
// nothing is cut unless the bands are a real part of the picture.

/** Darkest grey still counted as band black (0-255), and the share of a line that must be that dark. */
const BAND_LEVEL = 10
const BAND_SHARE = 0.98
/** Bands are cut only if they take at least this share of the side, and the photo kept at least this. */
const MIN_CUT = 0.12
const MIN_KEPT = 0.3
/** Lines are read on a small copy: enough to find bands, quick on any photo. */
const PROBE = 256

/**
 * The longest run of lines that are not band, as [start, end) — or null when there is nothing
 * worth cutting. `band[i]` says whether line i is (near-)pure black.
 */
export function keptSpan(band: boolean[]): [number, number] | null {
  let best: [number, number] = [0, 0]
  let start = -1
  for (let i = 0; i <= band.length; i++) {
    const content = i < band.length && !band[i]
    if (content && start < 0) start = i
    if (!content && start >= 0) {
      if (i - start > best[1] - best[0]) best = [start, i]
      start = -1
    }
  }
  const kept = best[1] - best[0]
  if (kept < band.length * MIN_KEPT || band.length - kept < band.length * MIN_CUT) return null
  return best
}

/** The photo without its black bands, or null when it has none (sent as it is). */
export async function cropLetterbox(base64: string): Promise<{ base64: string; mimeType: 'image/jpeg' } | null> {
  try {
    const upright = await sharp(Buffer.from(base64, 'base64')).rotate().toBuffer({ resolveWithObject: true })
    const { width, height } = upright.info
    const { data, info } = await sharp(upright.data)
      .greyscale()
      .resize({ width: PROBE, height: PROBE, fit: 'inside' })
      .raw()
      .toBuffer({ resolveWithObject: true })
    const w = info.width, h = info.height
    const dark = (v: number) => v <= BAND_LEVEL
    const rows = Array.from({ length: h }, (_, y) => {
      let n = 0
      for (let x = 0; x < w; x++) if (dark(data[y * w + x])) n++
      return n >= w * BAND_SHARE
    })
    const cols = Array.from({ length: w }, (_, x) => {
      let n = 0
      for (let y = 0; y < h; y++) if (dark(data[y * w + x])) n++
      return n >= h * BAND_SHARE
    })
    const r = keptSpan(rows)
    const c = keptSpan(cols)
    if (!r && !c) return null
    const [top, bottom] = r ?? [0, h]
    const [left, right] = c ?? [0, w]
    const sy = height / h, sx = width / w
    const region = {
      left: Math.floor(left * sx),
      top: Math.floor(top * sy),
      width: Math.min(width, Math.ceil(right * sx)) - Math.floor(left * sx),
      height: Math.min(height, Math.ceil(bottom * sy)) - Math.floor(top * sy),
    }
    const out = await sharp(upright.data).extract(region).jpeg({ quality: 92 }).toBuffer()
    return { base64: out.toString('base64'), mimeType: 'image/jpeg' }
  } catch {
    return null // unreadable here (HEIC on a sharp build without it): sent as it is
  }
}
