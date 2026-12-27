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

/** One photo is a single travelling shot over it. */
export const MIN_PHOTOS = 1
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

/** The video, and the text read over it. */
export const MIN_SECONDS = 15
export const MAX_SECONDS = 25
/** Characters the voice reads per second. Silent, the text stays up as long: subtitles go by a little faster. */
const SPEAKING_SPEED = 16
/** « 2022 » is four characters, and six words once read aloud. */
const DIGIT_WEIGHT = 4
const MIN_SCREEN_SECONDS = 1.2
/** One screen: about two lines on a vertical video. */
const SCREEN_CHARS = 64
/** The video starts and ends on the car alone. */
export const TEXT_LEAD = 0.5
export const TEXT_TAIL = 0.6
/** Bounds what a request can carry; the reading time is the real limit. */
export const MAX_TEXT_CHARS = 600
/** What the dealer may add about the car, in characters. */
export const MAX_DETAILS = { engine: 60, mileage: 20, highlights: 200 } as const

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

/** How long a screen of text takes to read, estimated: the voice itself is only known once spoken. */
export const screenSeconds = (screen: string) =>
  Math.max(MIN_SCREEN_SECONDS, (screen.length + (DIGIT_WEIGHT - 1) * (screen.match(/\d/g)?.length ?? 0)) / SPEAKING_SPEED)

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
/** Each photo melts slowly into the next, both still moving. */
export const DISSOLVE = 1
const SHOT_SECONDS = 3.4

export interface Shot {
  /** Which photo, in the dealer's order. */
  photo: number
  start: number
  /** Includes the dissolve into the next shot. */
  duration: number
}
export interface TextScreen { text: string; start: number; end: number }
export interface Timeline { seconds: number; shots: Shot[]; screens: TextScreen[] }
/** The recorded voice: how long it lasts, and when it is done with each screen of text (voice.server.ts). */
export interface SpokenText { seconds: number; ends: number[] }

/** One shot per photo, all alike: the same camera move over another angle of the car. */
export function buildTimeline(photoCount: number, text = '', spoken?: SpokenText): Timeline {
  const reading = spoken ? TEXT_LEAD + spoken.seconds + TEXT_TAIL : textSeconds(text)
  const seconds = Math.floor(Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, photoCount * SHOT_SECONDS, reading)) * FPS) / FPS
  const each = seconds / photoCount
  const shots = Array.from({ length: photoCount }, (_, i): Shot => (
    { photo: i, start: i * each, duration: each + (i === photoCount - 1 ? 0 : DISSOLVE) }
  ))

  const texts = textScreens(text)
  if (spoken) {
    const screens = texts.map((t, i) => ({
      text: t,
      start: TEXT_LEAD + (i ? spoken.ends[i - 1] : 0),
      // The last one stays up a moment after the voice.
      end: Math.min(seconds, TEXT_LEAD + spoken.ends[i] + (i === texts.length - 1 ? TEXT_TAIL - 0.1 : 0)),
    }))
    return { seconds, shots, screens }
  }
  // Without a voice, a short text is spread over the whole video.
  const total = texts.reduce((sum, s) => sum + screenSeconds(s), 0)
  const stretch = total ? (seconds - TEXT_LEAD - TEXT_TAIL) / total : 1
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
const MIN_VISIBLE = 0.68
/** Travelling speed, in frame widths per second: slow enough to look at the car. */
export const MAX_SPEED = 0.05
/** A single photo is crossed more slowly still, or the car would start and end cut in half. */
const MAX_TRAVEL = 0.42
/** The camera also comes a little closer, by this much a second. */
const APPROACH = 0.008
const MAX_APPROACH = 0.1

/** Pixels of video per pixel of photo, when the photo just fills the frame. */
function baseScale(photo: { width: number; height: number }, frame: { width: number; height: number }): number {
  const cover = Math.max(frame.width / photo.width, frame.height / photo.height)
  const contain = Math.min(frame.width / photo.width, frame.height / photo.height)
  return Math.min(cover, contain / MIN_VISIBLE)
}

/** The same slow move along the car whatever the angle, so that a dissolve changes the angle alone. */
export function cameraMove(
  photo: { width: number; height: number },
  frame: { width: number; height: number },
  shot: Pick<Shot, 'duration'>,
): { from: Window; to: Window } {
  const base = baseScale(photo, frame)
  const window = (zoom: number, cx: number, cy: number): Window => {
    const width = frame.width / (photo.width * base * zoom)
    const height = frame.height / (photo.height * base * zoom)
    // Kept inside the photo where it fits, centred where it does not.
    const place = (centre: number, size: number) => size >= 1 ? 0.5 - size / 2 : Math.min(1 - size, Math.max(0, centre - size / 2))
    return { x: place(cx, width), y: place(cy, height), width, height }
  }
  const zoom = 1.05
  const width = frame.width / (photo.width * base * zoom)
  const reach = Math.min(Math.max(0, 1 - width), Math.min(MAX_TRAVEL, MAX_SPEED * shot.duration) * width) / 2
  return { from: window(zoom, 0.5 - reach, 0.52), to: window(zoom * (1 + Math.min(MAX_APPROACH, APPROACH * shot.duration)), 0.5 + reach, 0.52) }
}
