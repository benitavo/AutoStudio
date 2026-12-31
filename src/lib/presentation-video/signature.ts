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

/** How long the film lasts. `auto`: as the pictures and the text ask, 20 to 40 seconds. */
export const LENGTHS = ['auto', '15', '30', '45', '60'] as const
export type FilmLength = typeof LENGTHS[number]
export const isFilmLength = (v: unknown): v is FilmLength => typeof v === 'string' && (LENGTHS as readonly string[]).includes(v)
/** Five seconds more than the first report's 35: with seven pictures its sentences were cut to the bone (31/12/2026). */
export const AUTO_LIMITS: Limits = { min: DEFAULT_LIMITS.min, max: 40 }
/** A length asked for is the most the film lasts, and it comes close to it. */
export const limitsOf = (length: FilmLength): Limits => (length === 'auto' ? AUTO_LIMITS : { min: Number(length) - (length === '15' ? 1 : 3), max: Number(length) })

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

/**
 * The words go at the bottom, over the decor's own floor, and on a vertical film never under the
 * apps' buttons (SOCIAL_SAFE). Nothing of the frame is a plain ground: the picture fills it all.
 */
export const SIGNATURE_LAYOUTS: Record<VideoFormat, SignatureLayout> = {
  vertical: { car: { x: 0.5, y: 0.42, width: 0.9, height: 0.36 }, text: { x: 64, y: 1180, width: 850, height: 260 }, size: 60, headline: 130, kicker: 34 },
  square: { car: { x: 0.5, y: 0.43, width: 0.88, height: 0.56 }, text: { x: 56, y: 800, width: 968, height: 236 }, size: 50, headline: 92, kicker: 28 },
  landscape: { car: { x: 0.5, y: 0.43, width: 0.66, height: 0.58 }, text: { x: 96, y: 800, width: 1300, height: 230 }, size: 56, headline: 96, kicker: 30 },
}
/** Beyond the size that just covers the frame, a picture is enlarged this much at most. */
const MAX_ENLARGED = 1.2

/**
 * The picture laid in the frame, in the frame's pixels. It always covers it: a photo made for the film
 * (film-frame.server.ts) has its shape; any other is cut by the frame, and the camera runs along it
 * (sweepOf).
 */
export function placePicture(photo: { width: number; height: number }, box: Box | null, format: VideoFormat): Rect {
  const frame = VIDEO_FORMATS[format]
  const { car } = SIGNATURE_LAYOUTS[format]
  // Without the car's place, the whole picture stands for it.
  const b = box ?? { x0: 0.04, y0: 0.12, x1: 0.96, y1: 0.9 }
  const covers = Math.max(frame.width / photo.width, frame.height / photo.height)
  const wanted = Math.min((car.width * frame.width) / ((b.x1 - b.x0) * photo.width), (car.height * frame.height) / ((b.y1 - b.y0) * photo.height))
  const scale = Math.max(covers, Math.min(wanted, covers * MAX_ENLARGED))
  const [width, height] = [photo.width * scale, photo.height * scale]
  const within = (at: number, size: number, room: number) => Math.min(0, Math.max(room - size, at))
  return {
    x: within(car.x * frame.width - ((b.x0 + b.x1) / 2) * width, width, frame.width),
    y: within(car.y * frame.height - ((b.y0 + b.y1) / 2) * height, height, frame.height), width, height,
  }
}

/** How fast the camera runs along a car wider than the frame, in frames' widths a second. */
const SWEEP_SPEED = 0.24
/**
 * When the subject is wider than the frame, the two ends of the camera's run along it, as the left
 * edge of the window in fractions of the frame; null when it is seen whole.
 */
export function sweepOf(place: Rect, box: Box | null, format: VideoFormat, seconds: number): { left: number; right: number } | null {
  const frame = VIDEO_FORMATS[format]
  const b = box ?? { x0: 0.08, y0: 0, x1: 0.92, y1: 1 }
  const [a, z] = [(place.x + b.x0 * place.width) / frame.width, (place.x + b.x1 * place.width) / frame.width]
  if (z - a <= 0.99) return null
  const [low, high] = [place.x / frame.width, (place.x + place.width) / frame.width - 1]
  let [left, right] = [Math.max(low, a - 0.04), Math.min(high, z + 0.04 - 1)]
  const most = SWEEP_SPEED * seconds
  if (right - left > most) { const middle = (left + right) / 2; left = middle - most / 2; right = middle + most / 2 }
  return { left, right }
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
/** A picture held this long is shown twice, whole then nearer: one still for 12 s lost the viewer. */
const LONG_TAKE = 5.4
const NEARER = [1.32, 1.42] as const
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
 * detail. The car stays whole except in a close-up, or when it is wider than the frame: the camera
 * then runs along it. `at` is the detail in the frame, `car` its middle.
 */
export function takesOf(settings: Pick<ShotSettings, 'move'>, index: number, at: Point | null, car: Point, start: number, end: number, sweep: { left: number; right: number } | null = null): Take[] {
  const move = settings.move === 'auto' ? TURN[index % TURN.length] : settings.move
  // The car grows where it stands: brought to the middle, it would come down over the words.
  const around = (zoom: number, dx = 0) => windowAt(zoom, car.x + dx + (0.5 - car.x) / zoom, car.y + (0.5 - car.y) / zoom)
  const close = (s: number, e: number): Take => {
    const p = at ?? car
    // Along a picture wider than the frame, the window may leave the middle of it.
    if (sweep && at) {
      const x = (zoom: number) => Math.min(sweep.right + 1 - 1 / zoom, Math.max(sweep.left, at.x - 0.5 / zoom))
      const on = (zoom: number) => ({ ...windowAt(zoom, 0.5, at.y + (0.5 - car.y) / zoom), x: x(zoom) })
      return { start: s, end: e, from: on(1.1), to: on(1.25), close: true }
    }
    // The detail comes where the car was: clear of the words.
    const on = (zoom: number) => windowAt(zoom, p.x + (0.5 - car.x) / zoom, p.y + (0.5 - car.y) / zoom)
    return { start: s, end: e, from: on(CLOSE_FROM), to: on(CLOSE_TO), close: true }
  }
  if (move === 'detail') return [close(start, end)]
  const wide = (s: number, e: number): Take => {
    const side = index % 2 ? 1 : -1
    if (sweep && move !== 'fixe') {
      const ends = [sweep.left, sweep.right].map(x => ({ x, y: 0, width: 1, height: 1 }))
      return { start: s, end: e, from: ends[side < 0 ? 0 : 1], to: ends[side < 0 ? 1 : 0], close: false }
    }
    switch (move) {
      case 'fixe': return { start: s, end: e, from: around(1), to: around(1), close: false }
      case 'travelling': return { start: s, end: e, from: around(1.08, -0.022 * side), to: around(1.08, 0.022 * side), close: false }
      case 'arriere': return { start: s, end: e, from: around(1.1), to: around(1), close: false }
      default: return { start: s, end: e, from: around(1), to: around(1.1), close: false }
    }
  }
  if (settings.move === 'auto' && at && end - start >= TWO_TAKES) {
    const cut = start + (end - start) * 0.58
    return [wide(start, cut), close(cut, end)]
  }
  if (settings.move === 'auto' && end - start >= LONG_TAKE) {
    const cut = start + (end - start) / 2
    const run = sweep ?? { left: 0, right: 0 }
    // Nearer, along the car, the way the first take did not go.
    const near = (zoom: number, share: number) => {
      const size = 1 / zoom
      const x = run.left + share * (run.right + 1 - size - run.left)
      return { ...windowAt(zoom, 0.5, car.y + (0.5 - car.y) / zoom), x }
    }
    // Around the middle: at the ends there is only a seat or a wall.
    const [from, to] = index % 2 ? [0.3, 0.56] : [0.7, 0.44]
    return [wide(start, cut), { start: cut, end, from: near(NEARER[0], from), to: near(NEARER[1], to), close: true }]
  }
  return [wide(start, end)]
}
