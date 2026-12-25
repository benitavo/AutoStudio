import sharp from 'sharp'
import { generateJson } from './gemini'
import { viewFromReading } from './car-view'

// A photo with no vehicle in it (a document, a screenshot, a picture of the showroom only) used to
// be charged a credit, then rendered into nonsense. A small, cheap reading by the text model
// (well under a thousandth of a euro, a couple of seconds) now refuses it before any credit is
// taken. It only ever refuses on a clear "no vehicle": a failed, slow or unsure reading lets the
// render go ahead as before — this check must never stand between a dealer and a real car photo.
//
// The same reading says which side of the car is photographed, so that the decor is sent as seen
// from there (car-view.ts, background-reference.server.ts) and the car ends up square to its walls:
// on which side of the picture its nearer end is (2026-12-14), which end that is, and for a side
// view where its front points (2026-12-25). Asked as the direction the car runs off, a sedan facing
// right was read the wrong way; what is seen is read reliably. An odd or missing answer keeps the
// head-on room.
//
// An interior shot (seats, dashboard: 2026-12-17, a Kangoo's open side door in a dealer's batch)
// came back unchanged and still cost a credit: there is no background behind a car to replace.
// It is now set aside like a photo without a car, free; the dealer keeps it as it is.

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    vehicle_present: { type: 'BOOLEAN' },
    is_photograph: { type: 'BOOLEAN' },
    near_end_side: { type: 'STRING', enum: ['left', 'right', 'none'] },
    visible_end: { type: 'STRING', enum: ['front', 'back', 'none'] },
    front_side: { type: 'STRING', enum: ['left', 'right', 'none'] },
    inside_view: { type: 'BOOLEAN' },
  },
  required: ['vehicle_present', 'is_photograph'],
}

const PROMPT = `You check a picture uploaded to a tool that replaces the background behind a vehicle.
Answer in JSON:
- vehicle_present: true if at least one road vehicle (car, SUV, van, pickup, truck, motorcycle)
  is clearly visible as a main subject, even partly; false only if there is clearly none.
- is_photograph: true for a real photograph, false for a drawing, a document or a screenshot of text.
- near_end_side: the main vehicle is usually seen in three-quarter view: one of its ends (its
  front or its back) is nearer the camera and looks bigger than the other. On which side of the
  picture is that nearer end: "left" or "right"? "none" when the vehicle is seen straight from the
  front, the back or the side (no end clearly nearer), or when there is no vehicle.
- visible_end: which end of the main vehicle can be seen: "front" (headlights, grille, bonnet) or
  "back" (tail lights, boot lid). "none" when only its side is seen, or when there is no vehicle.
- front_side: towards which side of the picture does the vehicle's front point: "left" or "right"?
  "none" when it points straight at the camera or straight away from it, or when there is no vehicle.
- inside_view: true if the picture mainly shows the inside of a vehicle (seats, dashboard, steering
  wheel, boot space), even photographed through an open door; false when the vehicle's outside
  body is the main subject.`

/** Downscaled before sending: the question needs no detail, and a smaller image answers faster. */
const CHECK_SIDE = 768
const CHECK_TIMEOUT_MS = 8_000

export type PhotoCheck =
  | { ok: true; checked: boolean; view: string | null }
  | { ok: false; reason: 'no_vehicle' | 'interior'; message: string }

export const NO_VEHICLE_MESSAGE =
  "Aucun véhicule n'a été reconnu sur cette photo : aucun crédit n'a été consommé. Importez une photo où la voiture est bien visible."

export const INTERIOR_MESSAGE =
  "Photo d'intérieur : il n'y a pas de fond à remplacer, elle est gardée telle quelle et aucun crédit n'a été consommé."

/** Whether the photo may be rendered. `checked: false` = the reading did not answer (allowed). */
export async function checkVehiclePhoto(apiKey: string, base64: string): Promise<PhotoCheck> {
  let small: Buffer
  try {
    small = await sharp(Buffer.from(base64, 'base64'))
      .rotate()
      .resize({ width: CHECK_SIDE, height: CHECK_SIDE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer()
  } catch {
    return { ok: true, checked: false, view: null } // HEIC on a sharp build without it: not readable here
  }

  const answer = await generateJson(
    apiKey,
    [{ text: PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: small.toString('base64') } }],
    SCHEMA,
    { timeoutMs: CHECK_TIMEOUT_MS },
  ) as { vehicle_present?: unknown; is_photograph?: unknown; near_end_side?: unknown; visible_end?: unknown; front_side?: unknown; inside_view?: unknown } | null

  if (!answer || typeof answer.vehicle_present !== 'boolean') return { ok: true, checked: false, view: null }
  if (answer.vehicle_present === false) return { ok: false, reason: 'no_vehicle', message: NO_VEHICLE_MESSAGE }
  if (answer.inside_view === true) return { ok: false, reason: 'interior', message: INTERIOR_MESSAGE }
  return { ok: true, checked: true, view: viewFromReading({ nearEndSide: answer.near_end_side, visibleEnd: answer.visible_end, frontSide: answer.front_side }) }
}
