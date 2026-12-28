// The scenario of a presentation video: which pictures of the car, in which order, and what the
// sentence said over each one speaks of. One picture, one sentence, said while that picture is on
// screen: the viewer always sees what the voice talks about. Pure functions, shared by the form and
// the server, checked offline by scripts/check-presentation-video.ts.
import { trKey } from '@/i18n/tr-core'

export type ViewKind = 'exterior' | 'interior'

/** How the camera moves over a picture (plan.ts, cameraMove). */
export type CameraMove = 'approach' | 'glide' | 'cabin' | 'pullback'

/**
 * What a sentence speaks of. Each picture has its own (its view's `topic`); the first picture always
 * opens, the last one always closes with the dealer's strong points and the invitation.
 */
export type Topic =
  | 'intro' | 'front' | 'engine' | 'gearbox' | 'rear' | 'look'
  | 'equipment' | 'mileage' | 'cluster' | 'screen' | 'dashboard' | 'passenger' | 'seats' | 'boot' | 'cabin'
  | 'dealer' | 'invite'

export interface VideoView {
  /** The guided shoot's names (guided-shots.ts, car-view.ts). */
  id: string
  label: string
  kind: ViewKind
  /** Place in the proposed order. */
  rank: number
  move: CameraMove
  /** The end of the car the camera turns to, where the picture shows it: the near end of a
   *  three-quarter (its rear, seen from behind), the front of a profile, which it glides towards. */
  front: 'left' | 'right' | 'centre'
  topic: Topic
  /** What the picture shows, in English, for the writer (vehicle-text.server.ts). */
  shows: string
}

/** In the order proposed to the dealer: the walk of a car programme, outside then inside. */
export const VIDEO_VIEWS: readonly VideoView[] = [
  { id: 'trois-quarts-avant-gauche', label: trKey('3/4 avant gauche'), kind: 'exterior', rank: 1, move: 'approach', front: 'left', topic: 'look', shows: 'the car from its front left three-quarter' },
  { id: 'trois-quarts-avant-droit', label: trKey('3/4 avant droit'), kind: 'exterior', rank: 1.1, move: 'approach', front: 'right', topic: 'look', shows: 'the car from its front right three-quarter' },
  { id: 'avant', label: trKey('Face avant'), kind: 'exterior', rank: 2, move: 'approach', front: 'centre', topic: 'front', shows: 'the front of the car, face on' },
  { id: 'profil-gauche', label: trKey('Profil gauche'), kind: 'exterior', rank: 3, move: 'glide', front: 'left', topic: 'engine', shows: 'the left side of the car, in profile' },
  { id: 'profil-droit', label: trKey('Profil droit'), kind: 'exterior', rank: 3.1, move: 'glide', front: 'right', topic: 'engine', shows: 'the right side of the car, in profile' },
  { id: 'trois-quarts-arriere-gauche', label: trKey('3/4 arrière gauche'), kind: 'exterior', rank: 4, move: 'approach', front: 'right', topic: 'gearbox', shows: 'the car from its rear left three-quarter' },
  { id: 'trois-quarts-arriere-droit', label: trKey('3/4 arrière droit'), kind: 'exterior', rank: 4.1, move: 'approach', front: 'left', topic: 'gearbox', shows: 'the car from its rear right three-quarter' },
  { id: 'arriere', label: trKey('Face arrière'), kind: 'exterior', rank: 4.5, move: 'approach', front: 'centre', topic: 'rear', shows: 'the rear of the car, face on' },
  { id: 'cockpit-conducteur', label: trKey('Cockpit, côté conducteur'), kind: 'interior', rank: 5, move: 'cabin', front: 'centre', topic: 'equipment', shows: "the driver's seat, steering wheel and instruments, through the open door" },
  { id: 'compteur', label: trKey('Compteur'), kind: 'interior', rank: 6, move: 'cabin', front: 'centre', topic: 'mileage', shows: 'the instrument cluster behind the steering wheel' },
  { id: 'console-centrale', label: trKey('Écran et console centrale'), kind: 'interior', rank: 7, move: 'cabin', front: 'centre', topic: 'screen', shows: 'the central screen and the console' },
  { id: 'planche-de-bord', label: trKey('Planche de bord'), kind: 'interior', rank: 7.3, move: 'cabin', front: 'centre', topic: 'dashboard', shows: 'the dashboard, seen from the rear seats' },
  { id: 'cockpit-passager', label: trKey('Cockpit, côté passager'), kind: 'interior', rank: 7.6, move: 'cabin', front: 'centre', topic: 'passenger', shows: "the passenger's seat and the dashboard, through the open door" },
  { id: 'places-arriere', label: trKey('Places arrière'), kind: 'interior', rank: 8, move: 'cabin', front: 'centre', topic: 'seats', shows: 'the rear seats, through the open rear door' },
  { id: 'coffre', label: trKey('Coffre ouvert'), kind: 'interior', rank: 9, move: 'pullback', front: 'centre', topic: 'boot', shows: 'the open, empty boot' },
]

/** A picture whose view is not known (an imported photo the dealer has not named): where it goes. */
const UNKNOWN: Record<ViewKind, Pick<VideoView, 'rank' | 'move' | 'front' | 'topic' | 'shows'>> = {
  exterior: { rank: 4.8, move: 'approach', front: 'centre', topic: 'look', shows: 'the outside of the car' },
  interior: { rank: 8.5, move: 'cabin', front: 'centre', topic: 'cabin', shows: 'the inside of the car' },
}
/** The second front three-quarter, taken from the other side: the closing picture. */
const CLOSING_RANK = 10

export const viewOf = (id: string | null | undefined): VideoView | undefined => VIDEO_VIEWS.find(v => v.id === id)
export function isVideoView(value: unknown, kind?: ViewKind): value is string {
  const view = viewOf(typeof value === 'string' ? value : null)
  return !!view && (!kind || view.kind === kind)
}

/** What the scenario needs of a picture. */
export interface ScenePicture { view: string | null; kind: ViewKind }

/** The view's settings, or those of an unknown picture of its kind. */
export function sceneOf(picture: ScenePicture): Pick<VideoView, 'rank' | 'move' | 'front' | 'topic' | 'shows'> {
  const view = viewOf(picture.view)
  return view && view.kind === picture.kind ? view : UNKNOWN[picture.kind]
}

const isFrontThreeQuarter = (p: ScenePicture) => p.view === 'trois-quarts-avant-gauche' || p.view === 'trois-quarts-avant-droit'

/**
 * The proposed order of the pictures: the outside, walked round from the front, then the inside, and
 * the front from the other side to close. Sorted on a copy, the dealer's own order otherwise kept.
 */
export function proposeOrder<T extends ScenePicture>(pictures: readonly T[]): T[] {
  const firstFront = pictures.filter(isFrontThreeQuarter).sort((a, b) => sceneOf(a).rank - sceneOf(b).rank)[0]
  const rank = (p: T) => (isFrontThreeQuarter(p) && p !== firstFront ? CLOSING_RANK : sceneOf(p).rank)
  return pictures.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(x => x.p)
}

/** Where a picture added to the scenario goes: before the first one that comes after it. */
export function insertAt<T extends ScenePicture>(lines: readonly T[], picture: T): number {
  const ordered = proposeOrder([...lines, picture])
  const after = ordered.slice(ordered.indexOf(picture) + 1)
  const next = lines.findIndex(l => after.includes(l))
  return next < 0 ? lines.length : next
}

/** What the dealer told us of this very car: it decides two of the subjects. */
export interface DealerFacts { mileage: boolean; highlights: boolean }

/**
 * The subjects of each picture's sentences, in order. Usually one per picture; the first picture
 * opens (make, model, year), the last one closes (the dealer's strong points, then the invitation),
 * and with a single picture everything is said over it.
 */
export function assignTopics(pictures: readonly ScenePicture[], dealer: DealerFacts): Topic[][] {
  const count = pictures.length
  if (count === 0) return []
  // Alone, the picture carries a whole commentary: the 20 seconds are not left silent.
  if (count === 1) return [['intro', 'engine', 'gearbox', ...(dealer.highlights || dealer.mileage ? ['dealer' as const] : []), 'invite']]

  const used = new Set<Topic>()
  const topics = pictures.map((p): Topic[] => {
    let topic = sceneOf(p).topic
    // Without a figure to read, the dials are described as they look.
    if (topic === 'mileage' && !dealer.mileage) topic = 'cluster'
    // A second picture of the same kind says something else that is seen on it.
    if (used.has(topic)) topic = p.kind === 'interior' ? 'cabin' : 'look'
    used.add(topic)
    return [topic]
  })
  // The front three-quarter has no subject of its own: it opens or it closes.
  topics[0] = ['intro']
  const last = topics[count - 1][0]
  const kept: Topic[] = last === 'look' || last === 'intro' ? [] : [last]
  // The mileage is said over the dials when they are shown, otherwise with the dealer's strong points.
  const mileageSaid = topics.slice(1, -1).some(t => t.includes('mileage')) || kept.includes('mileage')
  topics[count - 1] = [...kept, ...(dealer.highlights || (dealer.mileage && !mileageSaid) ? ['dealer' as const] : []), 'invite']
  // The engine is said once in any case: over the profile, otherwise just after the opening line.
  if (!topics.some(t => t.includes('engine'))) topics[0].push('engine')
  // Without a rear three-quarter, the gearbox and the consumption go to the rear face if there is one.
  if (!topics.some(t => t.includes('gearbox'))) {
    const rear = topics.findIndex(t => t.length === 1 && t[0] === 'rear')
    if (rear >= 0) topics[rear] = ['gearbox']
  }
  return topics
}
