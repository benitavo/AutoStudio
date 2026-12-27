import sharp from 'sharp'
import { GeminiBlockedError, generateJson, swapOutside } from './gemini'

// A photo of the inside whose outside becomes the decor (carPrompts.ts, buildInteriorDecorPrompt).
// Nothing puts the photographed cabin back over the render, as the GPU service does for a car: of
// the first five real renders (2026-12-27), one had the showroom drawn across the dashboard and one
// was framed again from further back, roof and mirror made up. Every such render is therefore
// compared with its photo; a changed cabin is drawn once more, then given up and refunded.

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
screens, vents, seats, doors, pillars, roof lining, carpets, boot.
Answer in JSON:
- place_on_cabin: true if any part of the new surroundings (wall, panel, window frame, ceiling, floor)
  is drawn over or blended into a part of the vehicle in IMAGE 2, such as the dashboard, a door or a
  seat; false if they only appear outside.
- cabin_changed: true if a part or an object of the cabin was added, removed, moved, reshaped,
  cleaned or repaired, or a text or figure was altered. Differences of sharpness, compression, slight
  brightness or reflections in glass and mirrors do not count.
- what: the changed zone, in a few words; empty if none.${characteristics?.trim() ? `
The dealer also asked for this, which does not count as a change: "${characteristics.trim()}"` : ''}`
}

const CHECK_SIDE = 1024
const CHECK_TIMEOUT_MS = 15_000

/** Why the render cannot be delivered, or null. An unanswered reading lets the render through. */
export async function cabinProblem(apiKey: string, photo: Buffer, render: Buffer, characteristics?: string): Promise<string | null> {
  try {
    const score = await framingScore(photo, render)
    if (score < SAME_FRAMING) return `framing (${score.toFixed(2)})`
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

/** `swapOutside`, delivered only with the photographed cabin. */
export async function swapOutsideChecked(...args: Parameters<typeof swapOutside>): Promise<Awaited<ReturnType<typeof swapOutside>>> {
  const [apiKey, cabin, background, characteristics, opts = {}, room] = args
  const photo = Buffer.from(cabin.data, 'base64')
  const end = Date.now() + (opts.timeoutMs ?? 200_000)
  for (let attempt = 1; ; attempt++) {
    const render = await swapOutside(apiKey, cabin, background, characteristics, { ...opts, timeoutMs: end - Date.now() }, room)
    const problem = await cabinProblem(apiKey, photo, Buffer.from(render.base64, 'base64'), characteristics)
    if (!problem) return render
    console.warn(`[cabin-check] try ${attempt}: ${problem}`)
    if (attempt === 2 || end - Date.now() < SECOND_TRY_MS) throw new GeminiBlockedError(CABIN_CHANGED, CABIN_CHANGED_MESSAGE)
  }
}
