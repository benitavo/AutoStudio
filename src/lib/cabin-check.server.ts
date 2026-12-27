import sharp from 'sharp'
import { GeminiBlockedError, generateJson, swapOutside } from './gemini'

// A photo of the inside whose outside becomes the decor (carPrompts.ts, buildInteriorDecorPrompt).
// Nothing puts the photographed cabin back over the render, as the GPU service does for a car: of
// the first five real renders (2026-12-27), one had the showroom drawn across the dashboard and one
// was framed again from further back, roof and mirror made up. Every such render is therefore
// compared with its photo (its framing, what changed under the windows, then a reading by the text
// model, which alone let a door panel turned see-through go by); a changed cabin is drawn once more, then given up and refunded.

/** Compared at this size, whatever the two sizes: a cabin moved by a few pixels of a photo still
 *  matches, one framed again does not. */
const W = 240
const H = 160
const SHIFT = 4
/** The lower part of the photo is cabin or boot in every view; the outside is above it. */
const TOP = 64
/** The four renders with the photo's own framing scored 0.83 to 0.89, the reframed one 0.63. */
const SAME_FRAMING = 0.72

async function edges(image: Buffer): Promise<Float64Array> {
  // .rotate(): a phone's photo may carry its orientation apart, the render never does.
  const grey = await sharp(image).rotate().resize(W, H, { fit: 'fill' }).greyscale().raw().toBuffer()
  const out = new Float64Array(W * H)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      out[i] = Math.min(60, Math.hypot(grey[i + 1] - grey[i - 1], grey[i + W] - grey[i - W]))
    }
  }
  return out
}

/** How well the edges of the cabin fall in the same place, 1 for the same picture. */
export async function framingScore(photo: Buffer, render: Buffer): Promise<number> {
  const [a, b] = await Promise.all([edges(photo), edges(render)])
  let best = -1
  for (let dy = -SHIFT; dy <= SHIFT; dy++) {
    for (let dx = -SHIFT; dx <= SHIFT; dx++) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
      for (let y = TOP; y < H - SHIFT - 1; y++) {
        for (let x = SHIFT + 1; x < W - SHIFT - 1; x++) {
          const p = a[y * W + x]
          const q = b[(y + dy) * W + x + dx]
          n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q
        }
      }
      const spread = Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n))
      if (spread > 0) best = Math.max(best, (sab - sa * sb / n) / spread)
    }
  }
  return best
}

const COLS = 48
const ROWS = 32
/** Mean difference of a block, on 255, past the overall change of tone. */
const CHANGED = 40
/** Blocks changed under the windows, of 1536: 31 and 47 on the two spoilt renders of 2026-12-27 (a
 *  dashboard, a door panel), 6 at most on the six good ones. */
const MAX_CHANGED = 15

async function blocks(image: Buffer): Promise<Buffer> {
  return sharp(image).rotate().toColourspace('srgb').removeAlpha().resize(COLS, ROWS, { fit: 'fill' }).raw().toBuffer()
}

/** How many blocks of the cabin changed below `lowest`, the bottom of the lowest opening (0 to 1). */
export async function changedBelow(photo: Buffer, render: Buffer, lowest: number): Promise<number> {
  const [a, b] = await Promise.all([blocks(photo), blocks(render)])
  const tone = [0, 1, 2].map(c => {
    const deltas: number[] = []
    for (let i = c; i < a.length; i += 3) deltas.push(b[i] - a[i])
    return deltas.sort((x, y) => x - y)[deltas.length >> 1]
  })
  const flags = new Set<number>()
  // One row of margin: a window's edge falls anywhere in its block.
  for (let y = Math.ceil(lowest * ROWS) + 1; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const i = (y * COLS + x) * 3
      if ((Math.abs(b[i] - a[i] - tone[0]) + Math.abs(b[i + 1] - a[i + 1] - tone[1]) + Math.abs(b[i + 2] - a[i + 2] - tone[2])) / 3 > CHANGED) flags.add(y * COLS + x)
    }
  }
  // Only whole patches count: a picture off by a few pixels changes lines of single blocks along
  // every edge, a surface drawn over changes at once.
  const patches = new Set<number>()
  for (const i of flags) {
    if (i % COLS === COLS - 1) continue
    const square = [i, i + 1, i + COLS, i + COLS + 1]
    if (square.every(k => flags.has(k))) square.forEach(k => patches.add(k))
  }
  return patches.size
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    place_on_cabin: { type: 'BOOLEAN' },
    cabin_changed: { type: 'BOOLEAN' },
    what: { type: 'STRING' },
  },
  required: ['place_on_cabin', 'cabin_changed'],
}

function checkPrompt(characteristics?: string) {
  return `IMAGE 1 is a photo of the inside of a vehicle for sale. IMAGE 2 is the same photo after an edit that was
only allowed to replace what is seen OUTSIDE the vehicle, through its glass, an open door or an open
boot. Compare the vehicle itself in the two images, zone by zone: dashboard, steering wheel, dials,
screens, vents, seats, door panels and armrests, pillars, roof lining, carpets, boot.
Answer in JSON:
- place_on_cabin: true if any part of the new surroundings (wall, panel, window frame, ceiling, floor)
  is drawn over, blended into or seen through a solid part of the vehicle in IMAGE 2, such as the
  dashboard, a door panel or a seat; false if they only appear outside.
- cabin_changed: true if a part or an object of the cabin was added, removed, moved, reshaped,
  cleaned or repaired, or a text or figure was altered. Differences of sharpness, compression, slight
  brightness or reflections in glass and mirrors do not count.
- what: the changed zone, in a few words; empty if none.${characteristics?.trim() ? `
The dealer also asked for this, which does not count as a change: "${characteristics.trim()}"` : ''}`
}

const CHECK_SIDE = 1024
const CHECK_TIMEOUT_MS = 15_000

/** Why the render cannot be delivered, or null. An unanswered reading lets the render through. */
export async function cabinProblem(apiKey: string, photo: Buffer, render: Buffer, characteristics?: string, lowest?: number): Promise<string | null> {
  try {
    const score = await framingScore(photo, render)
    if (score < SAME_FRAMING) return `framing (${score.toFixed(2)})`
    const changed = lowest === undefined ? 0 : await changedBelow(photo, render, lowest)
    // A change of the cabin the dealer asked for is not told apart from the model's own.
    if (changed > MAX_CHANGED && !characteristics?.trim()) return `under the windows (${changed} blocks)`
    const [before, after] = await Promise.all([photo, render].map(async image =>
      (await sharp(image).rotate().resize({ width: CHECK_SIDE, height: CHECK_SIDE, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer()).toString('base64')))
    const answer = await generateJson(apiKey, [
      { text: checkPrompt(characteristics) },
      { inline_data: { mime_type: 'image/jpeg', data: before } },
      { inline_data: { mime_type: 'image/jpeg', data: after } },
    ], SCHEMA, { timeoutMs: CHECK_TIMEOUT_MS }) as { place_on_cabin?: unknown; cabin_changed?: unknown; what?: unknown } | null
    if (answer?.place_on_cabin === true || answer?.cabin_changed === true) {
      return `${answer.place_on_cabin === true ? 'place on cabin' : 'cabin changed'}: ${String(answer.what ?? '').slice(0, 200)}`
    }
    return null
  } catch (err) {
    console.warn('[cabin-check] not compared:', err instanceof Error ? err.message : err)
    return null
  }
}

export const CABIN_CHANGED = 'CABIN_CHANGED'
export const CABIN_CHANGED_MESSAGE =
  "L'IA a modifié l'habitacle sur cette photo : le rendu a été écarté et votre crédit restitué. Réessayez, ou gardez la photo telle quelle."

/** Not started with less than this left: an image takes 12 to 30 s, rarely more. */
const SECOND_TRY_MS = 60_000

/** `swapOutside`, delivered only with the photographed cabin. `lowest`: the bottom of the lowest opening
 *  of the photo, when it was read. */
export async function swapOutsideChecked(lowest: number | undefined, ...args: Parameters<typeof swapOutside>): Promise<Awaited<ReturnType<typeof swapOutside>>> {
  const [apiKey, cabin, background, characteristics, opts = {}, room, sign] = args
  const photo = Buffer.from(cabin.data, 'base64')
  const end = Date.now() + (opts.timeoutMs ?? 200_000)
  for (let attempt = 1; ; attempt++) {
    const render = await swapOutside(apiKey, cabin, background, characteristics, { ...opts, timeoutMs: end - Date.now() }, room, sign)
    const problem = await cabinProblem(apiKey, photo, Buffer.from(render.base64, 'base64'), characteristics, lowest)
    if (!problem) return render
    console.warn(`[cabin-check] try ${attempt}: ${problem}`)
    if (attempt === 2 || end - Date.now() < SECOND_TRY_MS) throw new GeminiBlockedError(CABIN_CHANGED, CABIN_CHANGED_MESSAGE)
  }
}
