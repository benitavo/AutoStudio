// The presentation video: travelling shots over the renders of one car, with an optional text
// about the vehicle. This file decides what the video shows and when — formats, shots, camera
// moves, how the text is cut into screens and how long it takes to read. Pure functions, shared by
// the form and the server, checked offline by scripts/check-presentation-video.ts. The drawing
// itself is in render.server.ts.

export const PRESENTATION_FEATURE = 'presentationVideo'
export const PRESENTATION_TEXT_FEATURE = 'presentationVideoText'
/** Photo.toolsUsed of a presentation video: a video in the library, never a source photo. */
export const PRESENTATION_TOOL = 'presentation_video'

export function isPresentationVideo(toolsUsed: unknown): boolean {
  return Array.isArray(toolsUsed) && toolsUsed.includes(PRESENTATION_TOOL)
}
/** Any video of the library, the Veo ones of the first months included. */
export function isVideoRender(toolsUsed: unknown): boolean {
  return isPresentationVideo(toolsUsed) || (Array.isArray(toolsUsed) && toolsUsed.includes('veo_video_generation'))
}

export const MIN_PHOTOS = 2
/** The seven angles of the guided shoot. */
export const MAX_PHOTOS = 7

export const VIDEO_FORMATS = {
  vertical: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  landscape: { width: 1920, height: 1080 },
} as const
export type VideoFormat = keyof typeof VIDEO_FORMATS
export function isVideoFormat(v: unknown): v is VideoFormat {
  return typeof v === 'string' && Object.hasOwn(VIDEO_FORMATS, v)
}

// ── The text ────────────────────────────────────────────────────────────────

/** The text, and the video with it, never last longer. */
export const MAX_SECONDS = 15
/** Characters a viewer reads per second, as for subtitles. */
const READING_SPEED = 17
const MIN_SCREEN_SECONDS = 1.5
/** One screen: about two lines on a vertical video. */
const SCREEN_CHARS = 64
/** The video starts and ends on the car alone. */
const TEXT_LEAD = 0.4
const TEXT_TAIL = 0.3
/** Bounds what a request can carry; the reading time is the real limit. */
export const MAX_TEXT_CHARS = 400

/** The text cut into what is shown at once: a line or a sentence, or part of a long one. */
export function textScreens(text: string): string[] {
  const sentences = text.split(/\n+|(?<=[.!?…])\s+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return sentences.flatMap(sentence => {
    const parts = Math.ceil(sentence.length / SCREEN_CHARS)
    if (parts === 1) return [sentence]
    // Even parts rather than a full screen followed by one lonely word.
    const target = sentence.length / parts
    const screens = ['']
    for (const word of sentence.split(' ')) {
      const current = screens[screens.length - 1]
      const joined = current ? `${current} ${word}` : word
      if (current && (joined.length > SCREEN_CHARS || (current.length >= target && screens.length < parts))) screens.push(word)
      else screens[screens.length - 1] = joined
    }
    return screens
  })
}

const screenSeconds = (screen: string) => Math.max(MIN_SCREEN_SECONDS, screen.length / READING_SPEED)

/** How long the text takes on the video, its lead-in and tail included. */
export function textSeconds(text: string): number {
  const screens = textScreens(text)
  return screens.length ? TEXT_LEAD + TEXT_TAIL + screens.reduce((sum, s) => sum + screenSeconds(s), 0) : 0
}

/** The sentences of a text as long as they fit in the time allowed. */
export function fitText(sentences: readonly string[]): string {
  let text = ''
  for (const sentence of sentences.map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    const longer = text ? `${text}\n${sentence}` : sentence
    if (longer.length > MAX_TEXT_CHARS || textSeconds(longer) > MAX_SECONDS) break
    text = longer
  }
  return text
}

// ── The timeline ────────────────────────────────────────────────────────────

export const FPS = 30
/** Each shot dissolves into the next. */
export const DISSOLVE = 0.4
const MIN_SECONDS = 8
const SHOT_SECONDS = 2.4

export interface Shot {
  /** Which photo, in the dealer's order. */
  photo: number
  /** The whole car, or a closer pass along it. */
  kind: 'wide' | 'close'
  start: number
  /** Includes the dissolve into the next shot. */
  duration: number
}
export interface TextScreen { text: string; start: number; end: number }
export interface Timeline { seconds: number; shots: Shot[]; screens: TextScreen[] }

export function buildTimeline(photoCount: number, text = ''): Timeline {
  const seconds = Math.ceil(Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, photoCount * SHOT_SECONDS, textSeconds(text))) * FPS) / FPS
  const count = Math.max(photoCount, Math.round(seconds / SHOT_SECONDS))
  const each = seconds / count
  const shots = Array.from({ length: count }, (_, i): Shot => {
    // Few photos: each one is seen whole, then closer.
    const photo = Math.floor((i * photoCount) / count)
    const repeated = i > 0 && Math.floor(((i - 1) * photoCount) / count) === photo
    const last = i === count - 1
    return { photo, kind: repeated ? 'close' : 'wide', start: i * each, duration: each + (last ? 0 : DISSOLVE) }
  })

  const texts = textScreens(text)
  const reading = texts.reduce((sum, s) => sum + screenSeconds(s), 0)
  // A short text is spread over the whole video.
  const stretch = reading ? (seconds - TEXT_LEAD - TEXT_TAIL) / reading : 1
  let at = TEXT_LEAD
  const screens = texts.map(t => {
    const start = at
    at += screenSeconds(t) * stretch
    return { text: t, start, end: at }
  })
  return { seconds, shots, screens }
}

// ── The camera ──────────────────────────────────────────────────────────────

/** What the camera frames: a rectangle in the photo's own fractions. It may run past the photo's
 *  edges, where the decor is carried on (render.server.ts). */
export interface Window { x: number; y: number; width: number; height: number }

/** At least this part of the photo's cropped side stays in frame: a 4:3 photo is never blown up to
 *  fill a vertical video, which would show a quarter of the car. */
const MIN_VISIBLE = 0.6
/** Travelling speed: frame widths per second. */
const MAX_SPEED = 0.26

/** Pixels of video per pixel of photo, when the photo just fills the frame. */
function baseScale(photo: { width: number; height: number }, frame: { width: number; height: number }): number {
  const cover = Math.max(frame.width / photo.width, frame.height / photo.height)
  const contain = Math.min(frame.width / photo.width, frame.height / photo.height)
  return Math.min(cover, contain / MIN_VISIBLE)
}

/** A front or rear view is approached; any other is followed along the car's side. */
const isEndView = (view?: string | null) => view === 'avant' || view === 'arriere'

export function cameraMove(
  photo: { width: number; height: number; view?: string | null },
  frame: { width: number; height: number },
  shot: Pick<Shot, 'kind' | 'duration'>,
): { from: Window; to: Window } {
  const base = baseScale(photo, frame)
  const window = (zoom: number, cx: number, cy: number): Window => {
    const width = frame.width / (photo.width * base * zoom)
    const height = frame.height / (photo.height * base * zoom)
    // Kept inside the photo where it fits, centred where it does not.
    const place = (centre: number, size: number) => size >= 1 ? 0.5 - size / 2 : Math.min(1 - size, Math.max(0, centre - size / 2))
    return { x: place(cx, width), y: place(cy, height), width, height }
  }
  const travel = (zoom: number, zoomEnd: number, cy: number, direction: 1 | -1) => {
    const width = frame.width / (photo.width * base * zoom)
    const reach = Math.min(Math.max(0, 1 - width), MAX_SPEED * width * shot.duration) / 2
    return { from: window(zoom, 0.5 - direction * reach, cy), to: window(zoomEnd, 0.5 + direction * reach, cy) }
  }

  if (shot.kind === 'close') return travel(1.36, 1.42, 0.58, -1)
  if (isEndView(photo.view)) {
    // Pulled back when the frame is much narrower than the photo, to hold the whole front.
    const narrow = frame.width / (photo.width * base) < 0.75
    return narrow ? { from: window(0.72, 0.5, 0.54), to: window(0.84, 0.5, 0.54) } : { from: window(1, 0.5, 0.54), to: window(1.12, 0.5, 0.56) }
  }
  return travel(1.06, 1.1, 0.52, 1)
}
