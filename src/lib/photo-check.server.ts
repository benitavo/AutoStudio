import sharp from 'sharp'
import { generateJson } from './gemini'
import { bandFromBoxes, type OutsideBand } from './outside-view.server'
import { outsideFromReading, viewFromReading } from './car-view'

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
// It is set aside like a photo without a car, free, and the dealer keeps it as it is, unless he asks
// for the decor behind the glass (2026-12-27) and the photo does show some of the outside. A cockpit
// shot through its open door, white sill in the frame, was read as an outside view and got the car's
// render: the question now says what fills the picture.

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    vehicle_present: { type: 'BOOLEAN' },
    is_photograph: { type: 'BOOLEAN' },
    near_end_side: { type: 'STRING', enum: ['left', 'right', 'none'] },
    visible_end: { type: 'STRING', enum: ['front', 'back', 'none'] },
    front_side: { type: 'STRING', enum: ['left', 'right', 'none'] },
    side_on: { type: 'BOOLEAN' },
    inside_view: { type: 'BOOLEAN' },
    outside_visible: { type: 'BOOLEAN' },
    inside_facing: { type: 'STRING', enum: ['front', 'front_left', 'front_right', 'rear', 'side', 'none'] },
    openings: { type: 'ARRAY', items: { type: 'OBJECT', properties: { box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } } } } },
  },
  required: ['vehicle_present', 'is_photograph'],
}

const PROMPT = `You check a picture uploaded to a tool that replaces the background behind a vehicle.
Answer in JSON:
- vehicle_present: true if at least one road vehicle (car, SUV, van, pickup, truck, motorcycle)
  is clearly visible as a main subject, even partly or only its inside (seats, dashboard,
  boot); false only if there is clearly none.
- is_photograph: true for a real photograph, false for a drawing, a document or a screenshot of text.
- near_end_side: the main vehicle is usually seen in three-quarter view: one of its ends (its
  front or its back) is nearer the camera and looks bigger than the other. On which side of the
  picture is that nearer end: "left" or "right"? "none" when the vehicle is seen straight from the
  front, the back or the side (no end clearly nearer), or when there is no vehicle.
- visible_end: which end of the main vehicle can be seen: "front" (headlights, grille, bonnet) or
  "back" (tail lights, boot lid). "none" when only its side is seen, or when there is no vehicle.
- front_side: towards which side of the picture does the vehicle's front point: "left" or "right"?
  "none" when it points straight at the camera or straight away from it, or when there is no vehicle.
- side_on: true when the vehicle is photographed from its side, in profile: both wheels of that side
  look round and about the same size, the doors face the camera, and neither the grille nor the boot
  lid shows its face, even if a headlight or a tail light can be seen at an end. False in
  three-quarter view, where the wheels of the far end look narrower or smaller.
- inside_view: true if the inside of a vehicle (seats, dashboard, steering wheel, boot space) fills
  most of the picture. It is still true when the photographer stands outside and shoots through an
  open door or an open boot, with the door frame, the sill, a pillar or some of the body around the
  cabin. False only when the vehicle is seen as a whole from outside, or its outside body fills most
  of the picture.
- outside_visible: only when inside_view is true: true if some of the surroundings of the vehicle can
  be seen, through a window, the windscreen, an open door or an open boot; false if there is none.
- inside_facing: only when inside_view is true: which way the camera looks: "front" towards the
  windscreen or the front of the vehicle (an open boot seen from behind too), "front_right" ahead and
  clearly across towards the vehicle's own right side (its left-hand seat is the nearer one),
  "front_left" ahead and clearly across towards its own left side, "rear" towards the rear
  window, "side" across the vehicle from one of its doors; "none" otherwise. For "side", front_side
  still says towards which side of the picture the front of the vehicle is.
- openings: only when outside_visible is true: every area of the picture where the surroundings of
  the vehicle are really seen (windscreen, each window, the gap of an open door), at most 6, each as
  box_2d [ymin, xmin, ymax, xmax] normalized to 0-1000. Tight boxes around what is seen outside:
  not the seats, the dashboard, the door panels or the floor of an open boot.`

/** Downscaled before sending: the question needs no detail, and a smaller image answers faster. */
const CHECK_SIDE = 768
const CHECK_TIMEOUT_MS = 8_000

export type PhotoCheck =
  /** `inside`: a photo of the inside whose outside is to be replaced; `view` is then the decor's. */
  | { ok: true; checked: boolean; view: string | null; inside?: true; band?: OutsideBand }
  | { ok: false; reason: 'no_vehicle' | 'interior'; message: string }

export const NO_VEHICLE_MESSAGE =
  "Aucun véhicule n'a été reconnu sur cette photo : aucun crédit n'a été consommé. Importez une photo où la voiture est bien visible."

export const INTERIOR_MESSAGE =
  "Photo d'intérieur : il n'y a pas de fond à remplacer, elle est gardée telle quelle et aucun crédit n'a été consommé."

export const NO_OUTSIDE_MESSAGE =
  "Photo d'intérieur : on n'y voit pas l'extérieur, elle est gardée telle quelle et aucun crédit n'a été consommé."

export interface InsideOptions {
  /** The dealer wants the decor behind the glass of his photos of the inside. */
  decorInside?: boolean
  /** The decor's view for a photo of the guided shoot, known to be of the inside. */
  outside?: string
}

/** Whether the photo may be rendered. `checked: false` = the reading did not answer (allowed). */
export async function checkVehiclePhoto(apiKey: string, base64: string, { decorInside = false, outside }: InsideOptions = {}): Promise<PhotoCheck> {
  const unread: PhotoCheck = outside ? { ok: true, checked: false, view: outside, inside: true } : { ok: true, checked: false, view: null }
  let small: Buffer
  try {
    small = await sharp(Buffer.from(base64, 'base64'))
      .rotate()
      .resize({ width: CHECK_SIDE, height: CHECK_SIDE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer()
  } catch {
    return unread // HEIC on a sharp build without it: not readable here
  }

  const answer = await generateJson(
    apiKey,
    [{ text: PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: small.toString('base64') } }],
    SCHEMA,
    { timeoutMs: CHECK_TIMEOUT_MS },
  ) as { vehicle_present?: unknown; is_photograph?: unknown; side_on?: unknown; near_end_side?: unknown; visible_end?: unknown; front_side?: unknown; inside_view?: unknown; outside_visible?: unknown; inside_facing?: unknown; openings?: unknown } | null

  if (!answer || typeof answer.vehicle_present !== 'boolean') return unread
  // A seat or an empty boot from the guided shoot may not read as a vehicle: its step says what it is.
  if (answer.vehicle_present === false && !outside) return { ok: false, reason: 'no_vehicle', message: NO_VEHICLE_MESSAGE }
  if (outside || answer.inside_view === true) {
    if (!decorInside) return { ok: false, reason: 'interior', message: INTERIOR_MESSAGE }
    if (answer.outside_visible === false) return { ok: false, reason: 'interior', message: NO_OUTSIDE_MESSAGE }
    const band = bandFromBoxes(Array.isArray(answer.openings) ? answer.openings.map(o => (o as { box_2d?: unknown } | null)?.box_2d) : undefined)
    return { ok: true, checked: true, ...(band ? { band } : {}), inside: true, view: outside ?? outsideFromReading({ insideFacing: answer.inside_facing, frontSide: answer.front_side }) }
  }
  return { ok: true, checked: true, view: viewFromReading({ nearEndSide: answer.near_end_side, visibleEnd: answer.visible_end, frontSide: answer.front_side, sideOn: answer.side_on }) }
}
