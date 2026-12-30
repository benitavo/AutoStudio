// The « signature » film: the car fills the screen in its decor, carried on above and below the
// picture; a note may point at one detail, which the camera then goes to see; the film ends on the
// car's sheet, with its price. What is said and when stays the report's own (plan.ts,
// buildTimeline). Pure functions, shared by the form and the server, checked offline by
// scripts/check-signature-video.ts. The drawing is in signature.server.ts.
import { trKey } from '@/i18n/tr-core'
import { DEFAULT_LIMITS, VIDEO_FORMATS, type Box, type Limits, type Rect, type VideoFormat, type Window } from './plan'

export const VIDEO_TEMPLATES = ['reportage', 'signature'] as const
export type VideoTemplate = typeof VIDEO_TEMPLATES[number]
/** Asked when none is: every video made before the choice existed. */
export const DEFAULT_TEMPLATE: VideoTemplate = 'reportage'
export const isVideoTemplate = (v: unknown): v is VideoTemplate => typeof v === 'string' && (VIDEO_TEMPLATES as readonly string[]).includes(v)

/** The camera over one picture, chosen by the dealer. `auto` lets the order of the pictures decide. */
export const SHOT_MOVES = ['auto', 'fixe', 'travelling', 'avant', 'arriere', 'detail'] as const
export type ShotMove = typeof SHOT_MOVES[number]
export const isShotMove = (v: unknown): v is ShotMove => typeof v === 'string' && (SHOT_MOVES as readonly string[]).includes(v)

/** Where a video goes: what it decides for the dealer. */
export const DESTINATIONS = [
  { id: 'reel', label: 'Instagram Reel', format: 'vertical' },
  { id: 'tiktok', label: 'TikTok', format: 'vertical' },
  { id: 'short', label: 'YouTube Short', format: 'vertical' },
  { id: 'facebook', label: 'Facebook', format: 'square' },
  { id: 'annonce', label: trKey('Annonce en ligne'), format: 'landscape' },
  { id: 'page', label: trKey('Page du véhicule'), format: 'landscape' },
] as const satisfies readonly { id: string; label: string; format: VideoFormat }[]
export type Destination = typeof DESTINATIONS[number]['id']

/** How long the film lasts. `auto`: as the pictures and the text ask, 20 to 35 seconds. */
export const LENGTHS = ['auto', '15', '30', '45', '60'] as const
export type FilmLength = typeof LENGTHS[number]
export const isFilmLength = (v: unknown): v is FilmLength => typeof v === 'string' && (LENGTHS as readonly string[]).includes(v)
/** A length asked for is the most the film lasts, and it comes close to it. */
export const limitsOf = (length: FilmLength): Limits => (length === 'auto' ? DEFAULT_LIMITS : { min: Number(length) - (length === '15' ? 1 : 3), max: Number(length) })

/** The music beside the voice, in parts of its usual level. */
export const MUSIC_LEVELS = { douce: 0.6, normale: 1, forte: 1.4 } as const
export type MusicLevel = keyof typeof MUSIC_LEVELS
export const isMusicLevel = (v: unknown): v is MusicLevel => typeof v === 'string' && Object.hasOwn(MUSIC_LEVELS, v)

/** The film's cover: one of its pictures, a few words. */
export const MAX_COVER_CHARS = 48
export type Cover = { photoId: string; title: string }
export function readCover(raw: unknown): Cover | null {
  const { photoId, title } = (raw ?? {}) as Record<string, unknown>
  if (typeof photoId !== 'string') return null
  return { photoId, title: typeof title === 'string' ? title.replace(/[\u0000-\u001f\u007f<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_COVER_CHARS) : '' }
}

/** A note on a picture: a few words, tied to the detail they speak of. */
export const MAX_NOTE_CHARS = 28
// Types, not interfaces: they are kept as JSON with the video (generationInput).
export type Point = { x: number; y: number }
export type ShotSettings = {
  move: ShotMove
  /** The detail, in fractions of the picture: the note points at it, a close-up goes to it. */
  point: Point | null
  note: string
  /** The least time on screen, in seconds; null: as long as its sentence. */
  hold: number | null
}
export const NO_SETTINGS: ShotSettings = { move: 'auto', point: null, note: '', hold: null }
export const HOLDS = [2, 3, 4, 5, 6] as const

/** The settings of one picture as a request sends them; anything unknown is left out. */
export function readSettings(raw: unknown): ShotSettings {
  const { move, point, note, hold } = (raw ?? {}) as Record<string, unknown>
  const { x, y } = (point ?? {}) as Record<string, unknown>
  const inside = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1
  return {
    move: isShotMove(move) ? move : 'auto',
    point: inside(x) && inside(y) ? { x, y } : null,
    note: typeof note === 'string' ? note.replace(/[\u0000-\u001f\u007f<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_CHARS) : '',
    hold: (HOLDS as readonly unknown[]).includes(hold) ? hold as number : null,
  }
}

/** The car's sheet closing the film. Only what the dealer gave: a missing line is not drawn. */
export interface Sheet { title: string; rows: { label: string; value: string }[]; price: string | null; contact: string | null }
export const MAX_ROWS = 5
export const SHEET_SECONDS = 4

/** The sheet of a car. `null` when there is nothing to show beyond its name. */
export function sheetOf(
  car: { make: string; model: string; year: number; engine?: string; mileage?: string; highlights?: string; fuel?: string; gearbox?: string },
  labels: { year: string; mileage: string; engine: string; more: string; gearbox?: string },
  extra: { price?: string | null; contact?: string | null; showMileage?: boolean },
): Sheet {
  const rows = [
    { label: labels.year, value: String(car.year) },
    { label: labels.mileage, value: extra.showMileage === false ? '' : car.mileage ?? '' },
    // « 1.5 dCi 115 · Diesel »: the fuel is left out when the engine already says it.
    { label: labels.engine, value: [car.engine, car.fuel && !car.engine?.toLowerCase().includes(car.fuel.toLowerCase()) && car.fuel].filter(Boolean).join(' · ') },
    { label: labels.gearbox ?? '', value: car.gearbox ?? '' },
    { label: labels.more, value: car.highlights ?? '' },
  ].filter(r => r.value.trim())
  return { title: `${car.make} ${car.model}`, rows: rows.slice(0, MAX_ROWS), price: extra.price || null, contact: extra.contact || null }
}

// ── The frame ───────────────────────────────────────────────────────────────

export interface SignatureLayout {
  /** Where the middle of the car sits, and the most room it takes, in fractions of the frame. */
  car: { x: number; y: number; width: number; height: number }
  /** The words: the car's name or a figure, then the sentence. */
  text: Rect
  size: number
  headline: number
  kicker: number
}

/** The words are never over the car, nor, on a vertical film, under the apps' buttons (SOCIAL_SAFE). */
export const SIGNATURE_LAYOUTS: Record<VideoFormat, SignatureLayout> = {
  vertical: { car: { x: 0.5, y: 0.375, width: 0.86, height: 0.35 }, text: { x: 64, y: 1130, width: 850, height: 310 }, size: 58, headline: 150, kicker: 32 },
  square: { car: { x: 0.5, y: 0.37, width: 0.84, height: 0.52 }, text: { x: 56, y: 772, width: 968, height: 260 }, size: 50, headline: 104, kicker: 26 },
  landscape: { car: { x: 0.68, y: 0.5, width: 0.54, height: 0.7 }, text: { x: 96, y: 400, width: 530, height: 420 }, size: 54, headline: 120, kicker: 28 },
}

/** The picture laid in the frame, in the frame's pixels: larger than it, or smaller and carried on. */
export function placePicture(photo: { width: number; height: number }, box: Box | null, format: VideoFormat): Rect {
  const frame = VIDEO_FORMATS[format]
  const { car } = SIGNATURE_LAYOUTS[format]
  // Without the car's place, the whole picture stands for it.
  const b = box ?? { x0: 0.04, y0: 0.12, x1: 0.96, y1: 0.9 }
  const scale = Math.min((car.width * frame.width) / ((b.x1 - b.x0) * photo.width), (car.height * frame.height) / ((b.y1 - b.y0) * photo.height))
  const [width, height] = [photo.width * scale, photo.height * scale]
  let x = car.x * frame.width - ((b.x0 + b.x1) / 2) * width
  // Never a bare side when the picture can cover the frame; on a landscape film the words' side may
  // be bare (it is carried on), the car must not slide under them.
  if (width >= frame.width) x = Math.max(frame.width - width, format === 'landscape' ? x : Math.min(0, x))
  return { x, y: car.y * frame.height - ((b.y0 + b.y1) / 2) * height, width, height }
}

/** A point of the picture, in fractions of the frame. */
export function pointInFrame(p: Point, place: Rect, format: VideoFormat): Point {
  const frame = VIDEO_FORMATS[format]
  return { x: (place.x + p.x * place.width) / frame.width, y: (place.y + p.y * place.height) / frame.height }
}

// ── The camera ──────────────────────────────────────────────────────────────

export interface Take { start: number; end: number; from: Window; to: Window; close: boolean }

/** How close the camera gets to a detail: closer, a 1200 px render turns soft. */
const CLOSE_FROM = 1.55
const CLOSE_TO = 1.75
/** A picture cut in two, wide then close, needs this long. */
const TWO_TAKES = 3.6
const LONG_TAKE = 7
/** What `auto` does, picture after picture: never twice the same in a row. */
const TURN: readonly Exclude<ShotMove, 'auto' | 'detail'>[] = ['avant', 'travelling', 'arriere']

/** A window of the frame at `zoom`, its middle as close to (cx, cy) as the frame allows. */
export function windowAt(zoom: number, cx: number, cy: number): Window {
  const size = 1 / zoom
  const place = (c: number) => Math.min(1 - size, Math.max(0, c - size / 2))
  return { x: place(cx), y: place(cy), width: size, height: size }
}

/**
 * What the camera does over one picture, from `start` to `end`: one take, or the whole car then its
 * detail. The car stays whole except in a close-up. `at` is the detail in the frame, `car` its middle.
 */
export function takesOf(settings: Pick<ShotSettings, 'move'>, index: number, at: Point | null, car: Point, start: number, end: number): Take[] {
  const move = settings.move === 'auto' ? TURN[index % TURN.length] : settings.move
  const around = (zoom: number, dx = 0) => windowAt(zoom, car.x + dx, car.y)
  const close = (s: number, e: number): Take => {
    const p = at ?? car
    // The detail comes where the car was: clear of the words.
    const on = (zoom: number) => windowAt(zoom, p.x + (0.5 - car.x) / zoom, p.y + (0.5 - car.y) / zoom)
    return { start: s, end: e, from: on(CLOSE_FROM), to: on(CLOSE_TO), close: true }
  }
  if (move === 'detail') return [close(start, end)]
  const wide = (s: number, e: number): Take => {
    const side = index % 2 ? 1 : -1
    switch (move) {
      case 'fixe': return { start: s, end: e, from: around(1), to: around(1), close: false }
      case 'travelling': return { start: s, end: e, from: around(1.08, -0.035 * side), to: around(1.08, 0.035 * side), close: false }
      case 'arriere': return { start: s, end: e, from: around(1.1), to: around(1), close: false }
      default: return { start: s, end: e, from: around(1), to: around(1.1), close: false }
    }
  }
  if (settings.move === 'auto' && at && end - start >= TWO_TAKES) {
    const cut = start + (end - start) * 0.58
    return [wide(start, cut), close(cut, end)]
  }
  // Long on one picture (the last one, where the voice says goodbye): the camera comes closer once.
  if (settings.move === 'auto' && end - start >= LONG_TAKE) {
    const cut = start + (end - start) / 2
    return [wide(start, cut), { start: cut, end, from: around(1.24), to: around(1.32), close: true }]
  }
  return [wide(start, end)]
}
