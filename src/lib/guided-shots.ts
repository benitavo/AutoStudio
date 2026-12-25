// The guided shoot (GuidedShoot.tsx): the seven photos of a car, in the order of a walk around it,
// and what the phone's sensors say about how it is held. Pure functions, checked offline by
// scripts/check-guided-shots.ts.
import { trKey } from '@/i18n/tr-core'

export type ShotView = 'front' | 'front34' | 'side' | 'rear34' | 'rear'

export interface GuidedShot {
  id: string
  label: string
  hint: string
  view: ShotView
  /** The outline is drawn from the car's left side: mirrored for its right side. */
  mirrored: boolean
  /** Where to stand, in degrees from the car's front towards its left side. */
  azimuth: number
}

export const GUIDED_SHOTS: readonly GuidedShot[] = [
  { id: 'avant', view: 'front', mirrored: false, azimuth: 0, label: trKey('Face avant'), hint: trKey('Placez-vous face au capot, bien au centre de la voiture.') },
  { id: 'trois-quarts-avant-gauche', view: 'front34', mirrored: false, azimuth: 42, label: trKey('3/4 avant gauche'), hint: trKey('Avancez vers le côté gauche : l’avant et tout le flanc doivent être visibles.') },
  { id: 'profil-gauche', view: 'side', mirrored: false, azimuth: 90, label: trKey('Profil gauche'), hint: trKey('Placez-vous face aux portières, les deux roues à la même hauteur.') },
  { id: 'trois-quarts-arriere-gauche', view: 'rear34', mirrored: false, azimuth: 138, label: trKey('3/4 arrière gauche'), hint: trKey('Continuez vers l’arrière : le coffre et tout le flanc doivent être visibles.') },
  { id: 'arriere', view: 'rear', mirrored: false, azimuth: 180, label: trKey('Face arrière'), hint: trKey('Placez-vous face au coffre, bien au centre de la voiture.') },
  { id: 'trois-quarts-arriere-droit', view: 'rear34', mirrored: true, azimuth: 222, label: trKey('3/4 arrière droit'), hint: trKey('Passez du côté droit : le coffre et tout le flanc doivent être visibles.') },
  { id: 'trois-quarts-avant-droit', view: 'front34', mirrored: true, azimuth: 318, label: trKey('3/4 avant droit'), hint: trKey('Revenez vers l’avant : l’avant et tout le flanc doivent être visibles.') },
]

// ── How the phone is held ───────────────────────────────────────────────────
// No sensor gives the height of a phone, but its tilt does once the car fills the outline: the
// camera aims at the car's middle (0.75 m up) from about 5.5 m, so it looks down by some 6° from
// chest height (1.30 m), by more than 10° from raised arms (1.75 m and up), and upwards from
// below 0.75 m.
export const TILT_MIN = 0
export const TILT_MAX = 10
const ROLL_MAX = 4

export interface Hold {
  /** Degrees the camera looks down (negative: up). */
  down: number
  /** Degrees off the horizon, whichever way the phone is held. */
  roll: number
  /** The phone itself is on its side, whatever the screen shows. */
  sideways: boolean
}

export type HoldAdvice = 'good' | 'too-high' | 'too-low' | 'crooked' | 'rotation-locked'

/** From a deviceorientation event (beta and gamma, in degrees): which way is up for the phone. */
export function readHold(beta: number, gamma: number): Hold {
  const b = (beta * Math.PI) / 180
  const g = (gamma * Math.PI) / 180
  // The vertical in the phone's own axes (x right, y top, z out of the screen).
  const x = -Math.cos(b) * Math.sin(g)
  const y = Math.sin(b)
  const z = Math.cos(b) * Math.cos(g)
  const deg = 180 / Math.PI
  const turn = Math.atan2(x, y) * deg
  return {
    down: Math.asin(Math.max(-1, Math.min(1, z))) * deg,
    roll: turn - Math.round(turn / 90) * 90,
    sideways: Math.abs(x) > Math.abs(y),
  }
}

export function adviseHold(hold: Hold, screenIsLandscape: boolean): HoldAdvice {
  // The phone is on its side but the page did not turn: the photo would come out lying down.
  if (hold.sideways && !screenIsLandscape && Math.abs(hold.down) < 45) return 'rotation-locked'
  if (hold.down > TILT_MAX) return 'too-high'
  if (hold.down < TILT_MIN) return 'too-low'
  if (Math.abs(hold.roll) > ROLL_MAX) return 'crooked'
  return 'good'
}

// ── The frame ───────────────────────────────────────────────────────────────
export const FRAME_RATIO = 4 / 3

/** The centred 4:3 part of the camera's picture: the one shown, so the photo is what was framed. */
export function frameCrop(width: number, height: number) {
  const w = Math.min(width, Math.round(height * FRAME_RATIO))
  const h = Math.min(height, Math.round(w / FRAME_RATIO))
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h }
}

/** The next photo to take after `index`, going round; null once all seven are there. */
export function nextMissing(taken: readonly boolean[], index: number): number | null {
  for (let step = 1; step <= taken.length; step++) {
    const i = (index + step) % taken.length
    if (!taken[i]) return i
  }
  return null
}
