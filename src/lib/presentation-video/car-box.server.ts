import sharp from 'sharp'
import { generateJson } from '@/lib/gemini'
import type { Box } from './plan'

// Where the car is in a render, read by the light text model, so that the camera of the presentation
// video never cuts it (plan.ts, cameraMove). A fraction of a cent a picture; without an answer the
// camera barely moves, which cannot cut the car either.

const SCHEMA = {
  type: 'OBJECT',
  properties: { found: { type: 'BOOLEAN' }, box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } } },
  required: ['found', 'box_2d'],
}

const PROMPT = `Find the car this photo shows, the one in the middle of the picture. Answer in JSON:
- found: false if no car is clearly visible.
- box_2d: the box around the whole car as [ymin, xmin, ymax, xmax], from 0 to 1000 of the picture's height and width. The box holds the whole body, the wheels, the mirrors and any open door, but not the car's shadow nor its reflection in the floor.`

/** A box from the model's answer, or null when it is not one. Exported for the offline check. */
export function readBox(answer: unknown): Box | null {
  const { found, box_2d: raw } = (answer ?? {}) as { found?: unknown; box_2d?: unknown }
  if (found === false || !Array.isArray(raw) || raw.length !== 4 || !raw.every(v => typeof v === 'number' && Number.isFinite(v))) return null
  const [y0, x0, y1, x1] = (raw as number[]).map(v => Math.min(1000, Math.max(0, v)) / 1000)
  // A box too small to be the car of the picture, or turned inside out, is not trusted.
  if (x1 - x0 < 0.15 || y1 - y0 < 0.1) return null
  // A little room for a mirror or a wheel the box shaved.
  const pad = 0.01
  return { x0: Math.max(0, x0 - pad), y0: Math.max(0, y0 - pad), x1: Math.min(1, x1 + pad), y1: Math.min(1, y1 + pad) }
}

export async function readCarBox(apiKey: string, image: Buffer): Promise<Box | null> {
  if (!apiKey) return null
  try {
    // The box is read on a small copy: enough for a car that fills most of the picture.
    const small = await sharp(image).rotate().resize(768, 768, { fit: 'inside' }).jpeg({ quality: 82 }).toBuffer()
    const answer = await generateJson(apiKey, [{ inline_data: { mime_type: 'image/jpeg', data: small.toString('base64') } }, { text: PROMPT }], SCHEMA, { timeoutMs: 20_000 })
    return readBox(answer)
  } catch {
    return null
  }
}
