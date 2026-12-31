// The presentation video, told like a car programme's report: one picture of the car after the
// other, a sentence over each, said while that picture is on screen. This file decides what the
// video shows and when: formats and their layout, the time of each shot from the recorded voice,
// the camera's move over each picture. Pure functions, shared by the form and the server, checked
// offline by scripts/check-presentation-video.ts. The drawing itself is in render.server.ts, the
// order and subjects of the pictures in scenario.ts.
import type { VideoView } from './scenario'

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

/**
 * Photo.toolsUsed of a photo of the inside kept as it is, for the video (dials, console): the dealer
 * agreed to keep it in the library, where it is erased after 30 days like a render. No credit.
 */
export const INTERIOR_PHOTO_TOOL = 'interior_photo'
export function isInteriorPhoto(toolsUsed: unknown): boolean {
  return Array.isArray(toolsUsed) && toolsUsed.includes(INTERIOR_PHOTO_TOOL)
}
/** The same for a photo of the outside whose background the dealer keeps, for the full-screen film. */
export const ORIGINAL_PHOTO_TOOL = 'original_photo'
/** A cover scene drawn by the image model (api/retouch, `cover`): never a picture of the film itself. */
export const COVER_TOOL = 'gemini_cover'
export const isCoverPicture = (toolsUsed: unknown) => Array.isArray(toolsUsed) && toolsUsed.includes(COVER_TOOL)
/** A photo kept as it was taken, inside or outside: nothing was rendered. */
export function isKeptPhoto(toolsUsed: unknown): boolean {
  return isInteriorPhoto(toolsUsed) || (Array.isArray(toolsUsed) && toolsUsed.includes(ORIGINAL_PHOTO_TOOL))
}
/** A picture of the inside: rendered with the decor behind its glass, or kept as it is. */
export function isInsidePicture(toolsUsed: unknown): boolean {
  return isInteriorPhoto(toolsUsed) || (Array.isArray(toolsUsed) && toolsUsed.includes('interior'))
}

/** One picture is a single shot over it. */
export const MIN_PHOTOS = 1
/** The outside, the inside and a few more: past ten, a reel no longer holds the attention. */
export const MAX_PHOTOS = 10

export const VIDEO_FORMATS = {
  vertical: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  landscape: { width: 1920, height: 1080 },
} as const
export type VideoFormat = keyof typeof VIDEO_FORMATS
export function isVideoFormat(v: unknown): v is VideoFormat {
  return typeof v === 'string' && Object.hasOwn(VIDEO_FORMATS, v)
}

// ── The layout ──────────────────────────────────────────────────────────────

export interface Rect { x: number; y: number; width: number; height: number }

/**
 * Where things go in each format. The picture always shows the whole car: it keeps its 4:3 frame,
 * and the rest of the video is a plain ink ground that carries the text. The text is never over
 * the car, and on a vertical video never where Instagram and TikTok lay their buttons and caption.
 */
export interface Layout {
  /** Where the picture is shown. */
  band: Rect
  /** Where a sentence goes: two lines at most, hanging from `y`. */
  text: Rect
  align: 'left' | 'centre'
  /** Sentence and title sizes, in pixels. */
  size: number
  titleSize: number
}

export const LAYOUTS: Record<VideoFormat, Layout> = {
  vertical: { band: { x: 0, y: 290, width: 1080, height: 810 }, text: { x: 64, y: 1186, width: 840, height: 176 }, align: 'left', size: 64, titleSize: 34 },
  square: { band: { x: 0, y: 0, width: 1080, height: 810 }, text: { x: 54, y: 884, width: 972, height: 156 }, align: 'left', size: 56, titleSize: 30 },
  // The band is about the renders' own width: wider, the picture would be enlarged and lose its sharpness.
  landscape: { band: { x: 388, y: 26, width: 1144, height: 858 }, text: { x: 160, y: 948, width: 1600, height: 116 }, align: 'centre', size: 52, titleSize: 28 },
}

/**
 * What the apps cover on a vertical video, in its pixels: the top bar, the caption and buttons at
 * the bottom, the column of buttons on the right. Checked against the layout offline.
 */
export const SOCIAL_SAFE = { top: 240, bottom: 1920 - 480, right: 1080 - 150 } as const

// ── The text ────────────────────────────────────────────────────────────────

/** The video, end card included. */
export const MIN_SECONDS = 20
export const MAX_SECONDS = 35
/** How long a film may last, end card included. */
export interface Limits { min: number; max: number }
export const DEFAULT_LIMITS: Limits = { min: MIN_SECONDS, max: MAX_SECONDS }
/** What the writer is asked for at most: two full lines on a phone (60 until 31/12/2026, which said too little). */
export const SENTENCE_CHARS = 76
/** A sentence the dealer types: still two lines, drawn a little smaller. */
export const MAX_SENTENCE_CHARS = 100
/** What the line of one picture may hold: a sentence or two. */
export const MAX_LINE_CHARS = 220
/** What the dealer may add about the car, in characters. */
export const MAX_DETAILS = { engine: 60, mileage: 20, highlights: 200, fuel: 24, gearbox: 24 } as const

/** Characters a voice reads per second, used until the voice itself is known: the reportage voice
 *  (voice.server.ts) read 17 to 20 a second, pauses included, on four scenarios of 1 to 10 pictures. */
const SPEAKING_SPEED = 17
/** « 2022 » is four characters, and six words once read aloud. */
const DIGIT_WEIGHT = 4
const MIN_SENTENCE_SECONDS = 1.1
/** Between two sentences of the same picture, read aloud. */
const PAUSE = 0.35

/** The sentences of a line of text: a decimal point (« 1.5 ») does not end one. */
export function splitSentences(text: string): string[] {
  return text.split(/\n+|(?<=[.!?…])\s+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** How long a sentence takes to say, estimated: the voice is only known once spoken. */
export const sentenceSeconds = (sentence: string) =>
  Math.max(MIN_SENTENCE_SECONDS, (sentence.length + (DIGIT_WEIGHT - 1) * (sentence.match(/\d/g)?.length ?? 0)) / SPEAKING_SPEED)

/** The dealer's own sentence (his car's mileage and strong points) may take this many characters. */
export const DEALER_CHARS = 60

/**
 * The characters a sentence may have so that the whole text fits the video: fewer when there are
 * many pictures. `sentences` is how many will be said, `pictures` how many shots carry them, `long`
 * how many of them may take DEALER_CHARS: they take their room first.
 */
export function sentenceBudget(sentences: number, pictures: number, card: boolean | number, long = 0, max = MAX_SECONDS): number {
  if (sentences === 0) return SENTENCE_CHARS
  const room = max - (typeof card === 'number' ? card : card ? END_CARD_SECONDS : 0) - TAIL - VOICE_LEAD - pictures * (BREATH + CUT_LEAD) - sentences * PAUSE
  const chars = room * SPEAKING_SPEED
  const even = Math.floor(chars / sentences)
  const others = long > 0 && long < sentences && even < DEALER_CHARS ? Math.floor((chars - long * DEALER_CHARS) / (sentences - long)) : even
  return Math.max(28, Math.min(SENTENCE_CHARS, others))
}

// ── The timeline ────────────────────────────────────────────────────────────

export const FPS = 30
/** Short and plain: the picture changes as the voice moves on. */
export const DISSOLVE = 0.4
export const MIN_SHOT_SECONDS = 2
/** The dealer's logo and name, when he has a brand kit. */
export const END_CARD_SECONDS = 2
/** A picture shown without a word: long enough to look at the car. */
const SILENT_SHOT = 3.2
/** The voice starts a moment after the first picture. */
export const VOICE_LEAD = 0.5
/** After a picture's last sentence, before the cut; and after the cut, before the next sentence. */
const BREATH = 0.3
const CUT_LEAD = 0.1
/** The last picture stays a moment after the voice. */
const TAIL = 0.7
/** Beyond this, a voice sped up sounds hurried. */
export const MAX_TEMPO = 1.3
/** A short text: the music opens for up to this much longer before the voice… */
const MAX_EXTRA_LEAD = 1
/** …and the voice breathes for up to this much longer between two sentences of a picture. */
const MAX_GAP = 0.6

/** The recorded voice: how long it lasts, and where each sentence ends in it (voice.server.ts). */
export interface SpokenText { seconds: number; ends: number[] }

/** A picture on screen, from cut to cut: the dissolve into the next one straddles `end`. */
export interface Shot { photo: number; start: number; end: number }
export interface TextScreen { text: string; start: number; end: number; line: number }
/** A piece of the recording, `from` to `to` (in seconds, at the tempo below), said at `at`: one per
 *  picture, or one per sentence when the voice breathes longer between them. */
export interface VoicePiece { from: number; to: number; at: number }
export interface Timeline {
  seconds: number
  shots: Shot[]
  screens: TextScreen[]
  voice: VoicePiece[]
  /** When the end card comes, or null without one. */
  card: number | null
  /** How much faster the voice is played to fit the video (1 = as recorded). */
  tempo: number
}

export class TimelineTooLongError extends Error {
  constructor(readonly seconds: number) { super(`timeline too long: ${seconds.toFixed(1)} s`) }
}

export interface TimelineOptions {
  spoken?: SpokenText
  /** An end card, of END_CARD_SECONDS or of this many seconds. */
  card?: boolean | number
  /** The least time the dealer asked for on each picture, in seconds; null or absent: as needed. */
  holds?: readonly (number | null)[]
  /** 20 to 35 seconds unless the dealer chose another length. */
  limits?: Limits
}

/**
 * The shots, one per picture, in the order of `lines` (each picture's sentences). With a voice, each
 * picture lasts as long as its sentences take to say, and the picture changes in the pause after its
 * last one: the viewer sees what the voice speaks of. Without a voice the reading time decides, and
 * without text the pictures share the time evenly. 20 to 35 seconds in all, 2 at least per picture.
 * Throws TimelineTooLongError when even a faster voice does not fit.
 */
export function buildTimeline(lines: readonly (readonly string[])[], options: TimelineOptions = {}): Timeline {
  const count = lines.length
  const { min, max } = options.limits ?? DEFAULT_LIMITS
  const card = typeof options.card === 'number' ? options.card : options.card ? END_CARD_SECONDS : 0
  const held = (i: number) => options.holds?.[i] ?? 0
  const sentences = lines.flat()
  const silent = sentences.length === 0

  // Each sentence's stretch of the recording: from where the one before ends to its own end, so a
  // stretch holds the pause before its sentence. Without a recording, the reading time stands for it.
  const spans: [number, number][] = []
  if (options.spoken) {
    sentences.forEach((_, k) => spans.push([k ? options.spoken!.ends[k - 1] : 0, options.spoken!.ends[k]]))
  } else {
    let at = 0
    sentences.forEach((s, k) => { const from = at; at += (k ? PAUSE : 0) + sentenceSeconds(s); spans.push([from, at]) })
  }
  const firsts: number[] = []
  let k = 0
  for (const line of lines) { firsts.push(k); k += line.length }
  const speechOf = (i: number, tempo: number) => lines[i].length ? (spans[firsts[i] + lines[i].length - 1][1] - spans[firsts[i]][0]) / tempo : 0
  const leadOf = (i: number) => (i === 0 ? VOICE_LEAD : CUT_LEAD)

  const shotsAt = (tempo: number) => lines.map((line, i) => Math.max(held(i), silent ? SILENT_SHOT
    : line.length ? Math.max(MIN_SHOT_SECONDS, leadOf(i) + speechOf(i, tempo) + BREATH) : MIN_SHOT_SECONDS + 0.5))
  const total = (shots: number[]) => shots.reduce((a, b) => a + b, 0) + (silent ? 0 : TAIL) + card

  let tempo = 1
  let lengths = shotsAt(tempo)
  if (total(lengths) > max && !silent) {
    // The voice a little faster, never more than MAX_TEMPO.
    let [low, high] = [1, MAX_TEMPO]
    if (total(shotsAt(high)) > max) throw new TimelineTooLongError(total(shotsAt(high)))
    for (let step = 0; step < 20; step++) {
      const middle = (low + high) / 2
      if (total(shotsAt(middle)) > max) low = middle
      else high = middle
    }
    tempo = high
    lengths = shotsAt(tempo)
  }
  if (silent) {
    // Without text the pictures share the video evenly, 20 to 35 seconds.
    const each = Math.max(MIN_SHOT_SECONDS, Math.min(max - card, Math.max(min - card, count * SILENT_SHOT)) / count)
    if (lines.every((_, i) => !held(i))) lengths = lines.map(() => each)
    if (total(lengths) > max + 0.001) throw new TimelineTooLongError(total(lengths))
  }
  // A short text: the music opens a moment longer, the voice breathes between the sentences of a
  // picture, and what is still missing leaves each picture on a while after its own sentences.
  let lead = 0
  let gap = 0
  if (!silent && total(lengths) < min) {
    let extra = min - total(lengths)
    lead = Math.min(MAX_EXTRA_LEAD, extra)
    extra -= lead
    const gaps = lines.reduce((sum, line) => sum + Math.max(0, line.length - 1), 0)
    gap = gaps ? Math.min(MAX_GAP, extra / gaps) : 0
    extra -= gap * gaps
    lengths = lengths.map((l, i) => l + (i === 0 ? lead : 0) + gap * Math.max(0, lines[i].length - 1) + extra / count)
  }

  const shots: Shot[] = []
  const screens: TextScreen[] = []
  const voice: VoicePiece[] = []
  let start = 0
  lengths.forEach((length, i) => {
    const end = start + length + (i === count - 1 && !silent ? TAIL : 0)
    shots.push({ photo: i, start, end })
    if (lines[i].length) {
      const first = firsts[i]
      const last = first + lines[i].length - 1
      const from = spans[first][0] / tempo
      const at = start + leadOf(i) + (i === 0 ? lead : 0)
      // Where the stretch of sentence j starts in the video, after the longer breaths before it.
      const startOf = (j: number) => at + spans[first + j][0] / tempo - from + j * gap
      if (gap > 0) lines[i].forEach((_, j) => voice.push({ from: spans[first + j][0] / tempo, to: spans[first + j][1] / tempo, at: startOf(j) }))
      else voice.push({ from, to: spans[last][1] / tempo, at })
      lines[i].forEach((text, j) => screens.push({
        text,
        line: i,
        // The first sentence of a picture comes with it, the last one leaves with it; in between,
        // a sentence gives way to the next in the pause that separates them.
        start: j === 0 ? start : startOf(j),
        end: j === lines[i].length - 1 ? end : startOf(j + 1),
      }))
    }
    start = end
  })
  const seconds = Math.round((start + card) * FPS) / FPS
  return { seconds, shots, screens, voice, card: card ? start : null, tempo }
}

/**
 * How a scenario fits the video before its voice exists, for the form and the server's first check:
 * its length, how much faster the voice would be played, and whether even that is not enough.
 */
export function estimate(lines: readonly (readonly string[])[], card: boolean | number = false, holds?: readonly (number | null)[], limits?: Limits): { seconds: number; tempo: number; tooLong: boolean } {
  try {
    const { seconds, tempo } = buildTimeline(lines, { card, holds, limits })
    return { seconds, tempo, tooLong: false }
  } catch (err) {
    if (err instanceof TimelineTooLongError) return { seconds: err.seconds, tempo: MAX_TEMPO, tooLong: true }
    throw err
  }
}
/**
 * Too long even read a little faster: said to the dealer before anything is paid. The estimate is
 * rough, so the server only refuses clearly too much; the real voice decides afterwards.
 */
export const isTooLong = (lines: readonly (readonly string[])[], card: boolean | number = false, holds?: readonly (number | null)[], limits: Limits = DEFAULT_LIMITS) => {
  const fit = estimate(lines, card, holds, limits)
  return fit.tooLong && fit.seconds > limits.max * (lines.some(l => l.length) ? 1.08 : 1)
}

// ── The camera ──────────────────────────────────────────────────────────────

/** What the camera frames: a rectangle in the picture's own fractions. */
export interface Window { x: number; y: number; width: number; height: number }
/** Where the car is in a picture, in its fractions (car-box.server.ts). */
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Room kept around the car, as a part of what is framed. */
const CAR_MARGIN = 0.035
/** How close the camera comes, at most: closer, the picture would lose its sharpness. */
const MAX_ZOOM = 1.12
/** Without knowing where the car is, the camera barely moves: it must not cut it. */
const BLIND_ZOOM = 1.03
/** Travelling speed, in frame widths per second: slow enough to look at the car. */
export const MAX_SPEED = 0.05

/**
 * How much the camera moves, chosen by the dealer (29/12/2026: the barely moving camera made the
 * video feel like a slideshow). `calme`, the first one: barely, the car whole from start to end.
 * `travelling`: closer and faster, the car still whole, so a car that fills its picture (a profile)
 * hardly moves. `serre`: from the whole car to one of its details, as car adverts do; the car is cut
 * at the end of the shot (on a profile, all along: the camera travels close along its side) and the
 * picture a little softer (1.35 × a 1200 px render stays sharp).
 */
export const CAMERA_STYLE_IDS = ['calme', 'travelling', 'serre'] as const
export type CameraStyle = typeof CAMERA_STYLE_IDS[number]
export const isCameraStyle = (v: unknown): v is CameraStyle => typeof v === 'string' && (CAMERA_STYLE_IDS as readonly string[]).includes(v)
/** Asked when none is: a page opened before the choice existed keeps the first camera. */
export const DEFAULT_CAMERA: CameraStyle = 'calme'
interface StyleSettings { maxZoom: number; approach: number; glide: number; cabin: number; pullback: number; speed: number; keepWhole: boolean }
export const CAMERA_STYLES: Record<CameraStyle, StyleSettings> = {
  calme: { maxZoom: MAX_ZOOM, approach: 1.07, glide: 1.06, cabin: 1.08, pullback: 1.08, speed: MAX_SPEED, keepWhole: true },
  travelling: { maxZoom: 1.25, approach: 1.22, glide: 1.12, cabin: 1.18, pullback: 1.15, speed: 0.1, keepWhole: true },
  serre: { maxZoom: 1.4, approach: 1.35, glide: 1.25, cabin: 1.25, pullback: 1.2, speed: 0.12, keepWhole: false },
}

export interface CameraPlan {
  from: Window
  to: Window
  /** False when the picture cannot fill the band without cutting the car: it is shown whole, inside. */
  fills: boolean
}

/**
 * The camera's move over one picture, eased at both ends by the renderer. Moves follow the view: the
 * camera comes slowly towards the front, glides along a profile, moves into the cabin, steps back
 * from the boot. On the outside the car stays whole in the frame from the first to the last image
 * (`box`); without a box the camera barely moves.
 */
export function cameraMove(
  photo: { width: number; height: number },
  band: { width: number; height: number },
  scene: Pick<VideoView, 'move' | 'front' | 'kind'>,
  box: Box | null,
  seconds: number,
  style: CameraStyle = 'calme',
): CameraPlan {
  const set = CAMERA_STYLES[style]
  const aspect = (band.width / band.height) / (photo.width / photo.height)
  // The picture's share framed at zoom 1, when it just covers the band.
  const [coverW, coverH] = aspect >= 1 ? [1, 1 / aspect] : [aspect, 1]
  const margin = (w: number, h: number) => ({ x: CAR_MARGIN * w, y: CAR_MARGIN * h })
  const fitsAt = (zoom: number) => {
    if (!box) return true
    const [w, h] = [coverW / zoom, coverH / zoom]
    const m = margin(w, h)
    return box.x1 - box.x0 + 2 * m.x <= w + 1e-9 && box.y1 - box.y0 + 2 * m.y <= h + 1e-9
  }

  const exterior = scene.kind === 'exterior'
  // A car that the cover would cut (a wide photo in a 4:3 band): the picture is shown whole instead,
  // on the ink ground, and the camera comes only as close as keeps the car whole with its margin.
  if (exterior && !fitsAt(1)) {
    const whole = aspect >= 1 ? { x: 0.5 - aspect / 2, y: 0, width: aspect, height: 1 } : { x: 0, y: 0.5 - 1 / aspect / 2, width: 1, height: 1 / aspect }
    const closer = (zoom: number): Window => {
      const [width, height] = [whole.width / zoom, whole.height / zoom]
      return { x: whole.x + (whole.width - width) / 2, y: whole.y + (whole.height - height) / 2, width, height }
    }
    const holds = (w: Window) => !box || (box.x0 >= w.x + CAR_MARGIN * w.width && box.x1 <= w.x + w.width * (1 - CAR_MARGIN)
      && box.y0 >= w.y + CAR_MARGIN * w.height && box.y1 <= w.y + w.height * (1 - CAR_MARGIN))
    const to = [1.03, 1.02, 1.01].map(closer).find(holds)
    return { from: whole, to: to ?? whole, fills: false }
  }

  let zoomLimit = exterior ? (box ? (set.keepWhole ? 1 : set.maxZoom) : BLIND_ZOOM) : set.maxZoom
  if (exterior && box && set.keepWhole) {
    let [low, high] = [1, set.maxZoom]
    if (fitsAt(high)) low = high
    else for (let step = 0; step < 24; step++) { const mid = (low + high) / 2; if (fitsAt(mid)) low = mid; else high = mid }
    zoomLimit = low
  }

  const window = (zoom: number, cx: number, cy: number): Window => {
    const [width, height] = [coverW / zoom, coverH / zoom]
    // Around the car with its margin when there is one, then inside the picture, which comes first:
    // a car close to an edge keeps less room on that side rather than the frame leaving the picture.
    const place = (centre: number, size: number, low: number, high: number, m: number) => {
      let c = centre
      if (box && set.keepWhole) {
        const [from, to] = [high + m - size / 2, low - m + size / 2]
        c = from <= to ? Math.min(to, Math.max(from, c)) : (low + high) / 2
      }
      return Math.min(1 - size / 2, Math.max(size / 2, c)) - size / 2
    }
    const m = margin(width, height)
    return {
      x: place(cx, width, box?.x0 ?? 0, box?.x1 ?? 1, m.x),
      y: place(cy, height, box?.y0 ?? 0, box?.y1 ?? 1, m.y),
      width,
      height,
    }
  }

  const centre = box ? { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 } : { x: 0.5, y: 0.5 }
  // The end of the car the camera turns to.
  const towards = scene.front === 'left' ? (box?.x0 ?? 0.3) : scene.front === 'right' ? (box?.x1 ?? 0.7) : centre.x
  const reach = (zoom: number) => Math.min(set.speed * seconds * (coverW / zoom), 0.5)

  switch (scene.move) {
    case 'glide': {
      // Along the car towards its front, at an even height, as close as the car allows.
      const zoom = Math.min(set.glide, zoomLimit)
      const width = coverW / zoom
      const span = reach(zoom)
      const sign = scene.front === 'left' ? -1 : 1
      const from = window(zoom, 0.5 - (sign * span) / 2, centre.y)
      const to = window(zoom, 0.5 + (sign * span) / 2, centre.y)
      // A car that fills the picture leaves no room to glide: the camera comes a little closer instead.
      if (Math.abs(to.x - from.x) < 0.01 * width) return { from: window(1, centre.x, centre.y), to: window(zoom, towards, centre.y), fills: true }
      return { from, to, fills: true }
    }
    case 'cabin':
      // Into the cabin: closer, without turning.
      return { from: window(1, 0.5, 0.5), to: window(Math.min(set.cabin, zoomLimit), 0.5, 0.48), fills: true }
    case 'pullback':
      // From the boot's floor back to the whole opening.
      return { from: window(Math.min(set.pullback, zoomLimit), 0.5, 0.55), to: window(1, 0.5, 0.5), fills: true }
    case 'approach':
    default: {
      const zoom = Math.min(set.approach, zoomLimit)
      // Close in, the camera ends on the front end of the car rather than drifting towards it.
      const drift = set.keepWhole ? Math.min(reach(zoom), Math.abs(towards - centre.x) * 0.5) : Math.abs(towards - centre.x) * 0.6
      const target = centre.x + Math.sign(towards - centre.x) * drift
      return { from: window(1, centre.x, centre.y), to: window(zoom, target, centre.y), fills: true }
    }
  }
}

/** Every camera move starts and stops gently: the share of the way done at `t` (0 to 1) of the shot. */
export const ease = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2
