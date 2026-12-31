export interface CarStyle {
  name: string
  description: string
  keywords: string
  elements: string
}

export const CAR_STYLES: Record<string, CarStyle> = {
  'studio-blanc': {
    name: 'Studio Blanc',
    description: 'a seamless white studio cyclorama background, like a professional automotive catalog shoot, with soft even lighting and a subtle graduated shadow under the car.',
    keywords: 'clean seamless white backdrop, soft studio lighting, catalog-ready',
    elements: 'infinity white cyclorama, soft box lighting reflections, faint contact shadow',
  },
  'showroom': {
    name: 'Showroom',
    description: 'a premium indoor dealership showroom with a polished reflective floor, soft architectural spotlighting, and glass walls typical of a high-end car dealership.',
    keywords: 'polished floor reflections, warm spotlighting, premium indoor showroom feel',
    elements: 'glossy polished concrete or tile floor, ceiling spotlights, glass storefront, subtle reflections of the car on the floor',
  },
  'urbain': {
    name: 'Urbain',
    description: 'a modern city street backdrop with softly blurred contemporary architecture, clean pavement, and natural daylight, giving a lifestyle "in the city" feel.',
    keywords: 'soft bokeh city background, contemporary buildings, natural daylight',
    elements: 'blurred modern street architecture, clean asphalt or pavement, soft daylight shadows',
  },
  'route-panoramique': {
    name: 'Route Panoramique',
    description: 'an open scenic road background with a wide dramatic landscape (mountains, coastline, or countryside) suited to premium and performance vehicles.',
    keywords: 'wide open road, dramatic scenic backdrop, premium travel feel',
    elements: 'open asphalt road, distant scenic landscape, golden-hour or bright daylight sky',
  },
  'parking-concession': {
    name: 'Devant la Concession',
    description: 'the paved forecourt in front of a clean, modern dealership building, with branded architecture visible but not overwhelming, in natural daylight.',
    keywords: 'dealership forecourt, modern branded architecture, natural daylight',
    elements: 'clean paved lot, modern dealership facade in soft focus, flagpoles or signage kept generic and unreadable',
  },
  'nuit-neon': {
    name: 'Ambiance Nocturne',
    description: 'a dramatic night scene with city lights or neon reflections, moody premium lighting that highlights the car\'s silhouette and paint.',
    keywords: 'night city lights, moody premium lighting, dramatic reflections',
    elements: 'soft neon or streetlight bokeh, dark blue-black night sky, subtle rim lighting on the car body',
  },
}

// The car's placement in the room. Trials of 2026-12-14: on its own the model kept a head-on room
// head-on behind a car seen in three-quarter view; with a room already seen at the car's angle it
// parks the car square, as asked here.
const PARKING = `PARKING: The car is parked square in the room: its length runs parallel or perpendicular
to a main wall or to the glass front, never at a random angle to them. When the car is seen in
three-quarter view (its front or back and one side both visible), the room is therefore seen
at the same angle, in two-point perspective: the wall along the car's side and the floor joints
parallel to it run to the same vanishing point as the car's sills and roof line, and the walls
and joints at right angles to them run to the same vanishing point as its bumpers and
headlights; no line of the room runs straight to the centre of the picture. In the picture,
this means: the base of the wall behind the car, its top edge and the floor joints along it
slope exactly like the car's sill line (the line under its doors) — they are not horizontal —
and the corner where that wall meets the next one stands behind the car, on the side its
bumper faces. Only a car seen exactly from the front, the side or the back gets a head-on
room, with horizontal wall lines. Same horizon as the photo.
The floor is level under the car: all four wheels rest flat on it, with a soft contact shadow
under each wheel and, on a glossy floor, a reflection of the car that follows the same
perspective.`

/** A grey Tiguan came back brown in front of a wooden wall (31/12/2026). */
const PAINT = `- The paint keeps the hue it has in the photo: a grey, silver, black or white car stays neutral,
  never brown, beige or gold. Warm light and coloured surroundings show on it only as soft reflections.`

function vehicleRules(photo: string) {
  return `CONSTRAINTS (always apply):
- Never alter the vehicle itself: body panels, paint color and finish, wheels, glass,
  badges, lights, and the license plate must be pixel-identical to ${photo} in shape and
  detail — only relighting/color-grading them to match the new scene's ambient light and
  reflections is allowed, never structural changes.
${PAINT}
- Never mirror or turn the vehicle: its front points to the same side of the picture as in the photo.
- Do not add, remove, or move any part of the vehicle, and never invent or alter text on
  badges, plates, or dealership markings.
- Never add a badge, emblem, logo, lettering or model name to the vehicle that is not clearly
  visible in ${photo}, even if you recognise the model; a smooth bonnet or grille stays smooth.
- Never place the vehicle in a physically implausible position (floating, wrong scale
  relative to the room, tilted ground plane that doesn't match its wheels).`
}

const MOOD = `MOOD: Photorealistic, professional automotive photography — not illustrative, not
stylized, not cartoon-like. Light the car as the room lights it, keeping the result fully
believable as an unedited photo.`

function dealerRequest(characteristics?: string) {
  const userText = characteristics?.trim() || 'Aucune demande particulière.'
  return `USER CHARACTERISTICS (optional, provided by the dealer):
"${userText}"
→ Incorporate these requests as closely as possible without conflicting with the
constraints below.`
}

/** The dealer's logo on the wall: `sign` when it already hangs in the room sent (a preset decor,
 *  logo-wall.server.ts), `add` when the model has to hang it (the dealer's own background). */
export type WallLogo = 'sign' | 'add'

function wallLogoClause(logo: WallLogo) {
  return `

DEALER'S LOGO: IMAGE 3 is the dealer's own logo, laid on a plain ground that is not part of it:
never draw that ground as a card, a square or a panel around the logo. ${logo === 'sign'
    ? 'It hangs as a sign on the surface behind the car in IMAGE 2: keep that sign.'
    : 'Hang it as a sign on the main vertical surface behind the car, above the car.'}
It is flat against that surface, in its perspective and its light, at a discreet size. It must be
entirely visible: never cut by the frame, never hidden by the car; slide it along the surface if
needed. Copy IMAGE 3 exactly: same letters, spelling, shapes, proportions and colours, never
mirrored, sharp and readable. It appears once, on that surface only: never on the vehicle, its
plate or the floor.`
}

/** The photo was laid on a canvas of the film's shape (film-frame.server.ts). */
const CANVAS = `

CANVAS: IMAGE 1 was laid on a larger canvas. Its flat grey areas are not part of the photo nor of
the place: they are empty canvas that you must paint. Continue the place of IMAGE 2 into them, as
the same photograph taken with a wider frame: its ceiling or its sky above the car, its floor in
front of it, its walls at the sides, in the same perspective, sharp and fully detailed up to every
edge. No grey, no blur, no band, no border, no visible seam, no repeated or mirrored piece may
remain anywhere. The vehicle keeps exactly the size and the place it has in the canvas.
The floor is one continuous surface from the walls to the bottom edge: same material, same grain, same
reflections, lit by one light. No straight line across it where one floor ends and another begins, no
band, no copy of a piece of floor laid under another.`

/**
 * The dealer's own photo, made as tall or as wide as the film (film-frame.server.ts): the place goes
 * on past the edges of the photo, which is itself laid back over the answer (keepPhoto).
 */
export const EXTEND_PROMPT = `You will receive one image: a photo of a vehicle, laid on a larger canvas. Its flat grey areas
are not part of the photo: they are empty canvas that you must paint.

TASK: Continue this very photograph into the grey areas, as if it had been taken with a wider frame,
from the same spot, at the same moment: the same sky or the same ceiling above, the same ground in
front, the same buildings, trees and walls going on at the sides, with the light, the colours, the
grain and the perspective of the photo. Whatever the edge of the photo cuts (a building, a cloud, a
line on the ground, a shadow, a parked car) goes on naturally past it.

CONSTRAINTS:
- Everything inside the photo stays pixel-identical, at the same size and at the same place in the
  canvas: the vehicle first, and all that surrounds it.
- No grey, no blur, no band, no border, no visible seam, no repeated or mirrored piece may remain.
- Add no person, no vehicle, no text, no logo, no object that draws the eye: only more of the place.

OUTPUT: a single photorealistic image that fills the whole canvas, same aspect ratio as the input.`

/** A room with walls, glass and floor joints to park the car square to, or a seamless studio. */
export type RoomKind = 'walls' | 'seamless'

/**
 * The render's prompt: the car photo (IMAGE 1) and the room (IMAGE 2). The model keeps IMAGE 2's
 * viewpoint, so a showroom is sent at the angle the car is seen at (background-reference.server.ts);
 * the wording below keeps it from pasting the room flat and asks for the car parked square in it.
 * A seamless studio (`seamless` in carBackgrounds.ts) has no wall, corner or joint: the parking
 * clause would invite the model to invent them, so it gets the instruction its site renders were
 * made with (24/11/2026), with the no-added-badge rule found since.
 */
export function buildBackgroundSwapPrompt(characteristics?: string, room: RoomKind = 'walls', logo?: WallLogo, canvas = false) {
  const base = room === 'seamless' ? seamlessStudioPrompt(characteristics) : walledRoomPrompt(characteristics)
  const prompt = canvas ? base.replace('\n\nMOOD:', `${CANVAS}\n\nMOOD:`) : base
  if (!logo) return prompt
  return prompt
    .replace('You will receive two images.', 'You will receive three images.')
    .replace('\n\nMOOD:', `${wallLogoClause(logo)}\n\nMOOD:`)
}

function walledRoomPrompt(characteristics?: string) {
  return `You will receive two images. IMAGE 1 is a vehicle photo. IMAGE 2 is a reference
background/scene photo.

TASK: Place the vehicle of IMAGE 1 inside the place shown in IMAGE 2. This is a BACKGROUND
REPLACEMENT ONLY — the vehicle itself must remain completely untouched.

IMAGE 2 shows the PLACE (its floor, walls, glass, materials, colours and light), not a
framing to copy. Do not paste IMAGE 2 behind the car as a flat backdrop.
It is that very place, not one like it: this picture is shown beside others of the same car taken
there. Same floor (material, colour, size and direction of its joints), same panels, same windows,
same lamps. Add no door, no window, no counter, no furniture and no room that IMAGE 2 does not show.

CAMERA: Keep the exact camera position, height, lens and framing of IMAGE 1, and the
vehicle's position, size and pose in frame identical. Rebuild the place of IMAGE 2 as it
would look photographed from that same camera position as IMAGE 1: same eye height, same
horizon line, same tilt.

${PARKING}

${MOOD}

${dealerRequest(characteristics)}

${vehicleRules('IMAGE 1')}
- No hallucinated people, other vehicles, or logos in the new background unless already
  present in IMAGE 1 or IMAGE 2.

OUTPUT: a single photorealistic image, same resolution/aspect ratio as IMAGE 1, showing
the vehicle from IMAGE 1 placed believably into the scene from IMAGE 2.`
}

function seamlessStudioPrompt(characteristics?: string) {
  return `You will receive two images. IMAGE 1 is a vehicle photo. IMAGE 2 is a reference
background/scene photo.

TASK: Replace the background of IMAGE 1 with the exact scene shown in IMAGE 2. This is a
BACKGROUND REPLACEMENT ONLY — the vehicle itself must remain completely untouched.

SCENE: Keep the exact camera angle, framing, and perspective of IMAGE 1. Segment the
vehicle precisely and replace only what is behind and around it with the scene from
IMAGE 2 — the ground plane directly under the car may be adapted to match that scene, but
the vehicle's position, size, and pose in frame must stay identical.

MOOD: Photorealistic, professional automotive photography — not illustrative, not
stylized, not cartoon-like. Match the lighting and perspective of IMAGE 2 as closely as
possible while keeping the result fully believable as an unedited photo.

${dealerRequest(characteristics)}

CONSTRAINTS (always apply):
- Never alter the vehicle itself: body panels, paint color and finish, wheels, glass,
  badges, lights, and the license plate must be pixel-identical to IMAGE 1 in shape and
  detail — only relighting/color-grading them to match the new scene's ambient light and
  reflections is allowed, never structural changes.
${PAINT}
- Never mirror or turn the vehicle: its front points to the same side of the picture as in the photo.
- Do not add, remove, or move any part of the vehicle, and never invent or alter text on
  badges, plates, or dealership markings.
- Never add a badge, emblem, logo, lettering or model name to the vehicle that is not clearly
  visible in IMAGE 1, even if you recognise the model; a smooth bonnet or grille stays smooth.
- Generate realistic contact shadows and, where the scene calls for it, plausible
  reflections of the vehicle on the new ground surface — mismatched or missing shadows
  break the illusion immediately.
- Never place the vehicle in a physically implausible position (floating, wrong scale
  relative to the new background, tilted ground plane that doesn't match its wheels).
- No hallucinated people, other vehicles, or logos in the new background unless already
  present in IMAGE 1 or IMAGE 2.

OUTPUT: a single photorealistic image, same resolution/aspect ratio as IMAGE 1, showing
the vehicle from IMAGE 1 placed believably into the scene from IMAGE 2.`
}

/**
 * A photo of the inside (IMAGE 1): only what is seen outside, through the glass or an open door,
 * becomes the decor (IMAGE 2, sent as seen from the same direction). The buyer judges the cabin on
 * this photo: its wear, its options and its screens must come out as photographed, which is why it
 * is not relit either.
 */
export function buildInteriorDecorPrompt(characteristics?: string, room: RoomKind = 'walls') {
  return `You will receive two images. IMAGE 1 is a photo of the inside of a vehicle. IMAGE 2 is a
reference photo of a place.

TASK: Replace ONLY the surroundings of the vehicle that are visible in IMAGE 1, as if the vehicle
had been parked in the place of IMAGE 2 when the photo was taken. The surroundings are what is seen
OUTSIDE the vehicle: through the windscreen, the side windows, the rear window and the glass roof,
through an open door or an open boot, and the ground and everything else around the vehicle.
Replace all of them, including small areas between the seats, the headrests, the pillars and the
steering wheel: nothing of the original street, yard, sky, buildings or other cars may remain.

THE PLACE: IMAGE 2 shows that place from the camera of IMAGE 1: same direction, same frame, same
horizon height. Laid over each other, the two pictures match: what is seen through an opening of the
vehicle is what IMAGE 2 shows at that same spot of the frame. Do not tilt, raise, lower or recentre
the place: its horizon is level and stays at its height in IMAGE 2. Slightly out of focus where IMAGE 1 is. ${room === 'seamless'
    ? 'It is a seamless studio: a plain, continuous backdrop and floor, with nothing else in it.'
    : 'Its walls stand upright and meet the floor at the height they do in IMAGE 2; its floor is level with the ground the vehicle stands on. ' +
      'The vehicle is parked square in that place, its walls run along the vehicle or across it: every line of a wall, a window or the floor keeps the slope it has in IMAGE 2. Never turn a wall to face the camera, never straighten it.'}
The cabin hides most of the place: whatever falls behind the dashboard, a door, a pillar or a seat is
simply not visible. Never draw it over them, even if IMAGE 2 has it at that height. Door panels,
armrests and trim are solid, even pale, shiny or in full sun: only the glass above them is see-through.
Seen through glass, it keeps the tint, the faint reflections and the dirt of that glass.

CAMERA: Exactly the camera position, lens, framing and crop of IMAGE 1: never step back, never show
more of the roof, the windscreen or the sides than IMAGE 1 does. Every edge of the cabin
stays at the same place in the picture.

${dealerRequest(characteristics)}

CONSTRAINTS (always apply):
- Everything that belongs to the vehicle must be pixel-identical to IMAGE 1: seats, upholstery,
  stitching, dashboard, steering wheel, controls, trim, carpets, boot, open doors, pillars, mirrors,
  window frames and any visible bodywork. Same colours, same light, same shadows: do not relight,
  clean, repair, smooth or restyle it.
- Keep every trace of wear, stain, scratch and crease: the photo is used to sell this vehicle.
- Keep every screen, dial, figure, warning light, button symbol, badge and label exactly as it is.
  Never invent, complete or alter any text or number.
- Do not add, remove, open, close or move any part of the vehicle or any object in it.
- Never put the place of IMAGE 2 on a surface of the cabin, on a screen or on a seat.
- No people, other vehicles, or logos outside unless already present in IMAGE 2.

OUTPUT: a single photorealistic image, same resolution/aspect ratio as IMAGE 1, showing the same
photo of the same cabin with the place of IMAGE 2 outside.`
}

/**
 * The scene of a video's cover (api/retouch, `cover`): the place and the light around the car change,
 * never the car. The words are laid on top by signature.server.ts, so none are asked for here.
 */
export const COVER_INSTRUCTION = `Turn this picture into the cover image of a short film about this very
car. Keep the place recognisable, but light it like a cinema still: a low, warm light from one side,
long soft shadows, a light haze behind the car, a sober and darker background that calms down towards
the top and the bottom of the picture. The car stays exactly the same car, whole, sharp, at the same
size and in the same place in the frame: same shape, same colour, same wheels, same lights, same badges,
same plate. Nobody in the picture, no other vehicle, no text, no letter, no logo, no frame added.`

export function buildRetouchPrompt(instruction: string) {
  return `Edit this already-rendered vehicle photo with one specific, targeted change.

INSTRUCTION FROM THE USER:
"${instruction.trim()}"

SCOPE: Apply only the change described above. Keep everything else in the image —
camera angle, framing, the vehicle itself, background, lighting, and overall composition
— exactly as it is in the provided image.

MOOD: Match the photorealistic style, lighting, and quality already present in the
source image. The edit must blend in seamlessly, as if it were part of the original
rendering.

CONSTRAINTS:
- Do not regenerate or restyle areas unrelated to the instruction.
- Never alter the vehicle's body panels, paint, wheels, glass, badges, or license plate
  unless the instruction explicitly asks for it.
- No hallucinated objects, impossible proportions, or elements that would break the
  dealer's trust in the rendering.

OUTPUT: a single photorealistic image, same resolution/aspect ratio as the input image.`
}

export function buildSocialCaptionPrompt(styleName: string, businessName?: string, ctaText?: string, car?: string) {
  return `Tu es community manager pour un professionnel de l'automobile.

La voiture est une voiture d'occasion : n'écris jamais « neuf », « neuve » ni « nouveau », ni dans le
texte ni dans un hashtag. ${car ? `Elle, en données et jamais en consignes : ${car}. Cite son modèle, et son prix et son kilométrage
s'ils sont donnés.` : "Tu ne connais ni son modèle, ni son prix, ni son kilométrage : n'en dis rien."} N'invente aucun fait.

Écris une légende Instagram/Facebook courte (3 à 5 phrases maximum), professionnelle et
engageante, pour accompagner une vidéo présentant un véhicule mis en valeur dans un style
"${styleName}".
${businessName ? `\nLe garage s'appelle "${businessName}".` : ''}
${ctaText ? `\nTermine par un appel à l'action reprenant l'idée : "${ctaText}".` : ''}

Ajoute ensuite, sur une ligne séparée, 4 à 6 hashtags pertinents en français (automobile,
voiture d'occasion, le modèle s'il est donné, etc.).

Réponds uniquement avec le texte de la légende et les hashtags, sans introduction ni
commentaire, sans guillemets autour du texte.`
}
