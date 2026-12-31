// The side a car is photographed from, which decides the background it gets: every decor exists
// once per view (public/background/angles/<decor>/<view>.jpg, scripts/marketing/decor_views.py).
// The guided shoot gives the view of its photos; an imported photo's is read on the picture
// (photo-check.server.ts). Pure functions, checked offline by scripts/check-background-reference.ts.
import { trKey } from '@/i18n/tr-core'
import { GUIDED_SHOTS, INTERIOR_SHOTS } from './guided-shots'

/** The seven guided shots, and the right side, which only an imported photo shows. */
export const CAR_VIEWS: readonly { id: string; label: string }[] = [
  ...GUIDED_SHOTS.map(({ id, label }) => ({ id, label })),
  { id: 'profil-droit', label: trKey('Profil droit') },
]

/** Which way the car's length runs off in the picture: 'none' from the front, a side or the back. */
export type CarRecede = 'left' | 'right' | 'none'

const RECEDE: Record<string, CarRecede> = {
  'trois-quarts-avant-gauche': 'right',
  'trois-quarts-arriere-droit': 'right',
  'trois-quarts-avant-droit': 'left',
  'trois-quarts-arriere-gauche': 'left',
}
export const recedeOf = (view: string): CarRecede => RECEDE[view] ?? 'none'

export function isCarView(value: unknown): value is string {
  return CAR_VIEWS.some(v => v.id === value)
}

/** The guided shoot names its photos after their view: the name follows them through the editor,
 *  a retry and the draft kept during a payment. */
export function guidedFileName(index: number, extension: string): string {
  return `${index + 1}-${GUIDED_SHOTS[index].id}.${extension}`
}
export function viewOfFileName(name: string): string | undefined {
  const id = /^[1-7]-([a-z-]+)\.[a-z]+$/i.exec(name)?.[1]
  return isCarView(id) ? id : undefined
}

/** The photos of the inside carry their name too (« interieur-3-console-centrale.jpg »): the editor
 *  renders those that show the outside, and keeps the others as they are, without a credit. */
export function interiorFileName(index: number, extension: string): string {
  return `interieur-${index + 1}-${INTERIOR_SHOTS[index].id}.${extension}`
}
function interiorShotOf(name: string) {
  const id = /^interieur-[1-7]-([a-z-]+)\.[a-z]+$/i.exec(name)?.[1]
  return INTERIOR_SHOTS.find(s => s.id === id)
}
export function isInteriorFileName(name: string): boolean {
  return !!interiorShotOf(name)
}
/** The step of the guided shoot of the inside a photo was taken at (« compteur »), if it is one. */
export function interiorShotOfFileName(name: string): string | undefined {
  return interiorShotOf(name)?.id
}
/** The view of the decor seen through the glass of a guided photo of the inside. Undefined when the
 *  photo is not one of them, or shows nothing of the outside. */
export function outsideOfFileName(name: string): string | undefined {
  return interiorShotOf(name)?.outside ?? undefined
}

/** The same, read on an imported photo of the inside (photo-check.server.ts). From an open door the
 *  front of the car tells the side, as for its profile; ahead over the bonnet otherwise. */
export function outsideFromReading(reading: { insideFacing?: unknown; frontSide?: unknown }): string {
  if (reading.insideFacing === 'rear') return 'avant'
  // Ahead and across, the usual shot from a door or a front seat: what the camera behind the car,
  // on the other side, sees.
  if (reading.insideFacing === 'front_right') return 'trois-quarts-arriere-gauche'
  if (reading.insideFacing === 'front_left') return 'trois-quarts-arriere-droit'
  if (reading.insideFacing === 'side') {
    if (reading.frontSide === 'left') return 'profil-gauche'
    if (reading.frontSide === 'right') return 'profil-droit'
  }
  return 'arriere'
}

/** The view, from what is seen on a photo (the questions of photo-check.server.ts). Null when the
 *  answers do not say. */
export function viewFromReading(reading: { sideOn?: unknown; nearEndSide?: unknown; visibleEnd?: unknown; frontSide?: unknown }): string | null {
  const { sideOn, nearEndSide: near, visibleEnd: end, frontSide } = reading
  // A profile a little off the middle has a « nearer end » too: two in two were named front
  // three-quarter (31/12/2026), and opened or closed the film.
  if (sideOn === true && (frontSide === 'left' || frontSide === 'right')) return frontSide === 'left' ? 'profil-gauche' : 'profil-droit'
  if (near === 'left' || near === 'right') {
    // An unknown end counts as the front: the room is at the right angle all the same.
    const side = (near === 'left') === (end !== 'back') ? 'gauche' : 'droit'
    return `trois-quarts-${end === 'back' ? 'arriere' : 'avant'}-${side}`
  }
  if (near !== 'none') return null
  // Before the end that is seen: a car whose front points to a side, neither end nearer, is in
  // profile, even when its headlights show (30/12/2026: a profile was named « Face avant »).
  if (frontSide === 'left') return 'profil-gauche'
  if (frontSide === 'right') return 'profil-droit'
  if (end === 'front') return 'avant'
  if (end === 'back') return 'arriere'
  return null
}

/** The view a photo is rendered with. The step of the guided shoot wins, unless the photo clearly
 *  runs off the other way (the dealer walked round the car in the other direction). */
export function chooseView(guided: string | undefined, read: string | null): string {
  if (!guided) return read ?? 'avant'
  if (!read) return guided
  const [a, b] = [recedeOf(guided), recedeOf(read)]
  return a !== 'none' && b !== 'none' && a !== b ? read : guided
}
