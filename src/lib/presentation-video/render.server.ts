import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import * as opentype from 'opentype.js'
import sharp, { type OverlayOptions } from 'sharp'
import { buildTimeline, cameraMove, type CameraStyle, DISSOLVE, FPS, LAYOUTS, VIDEO_FORMATS, type Box, type CameraPlan, type Layout, type Timeline, type VideoFormat, type Window } from './plan'
import type { VideoView } from './scenario'
import type { Voice } from './voice.server'

// Draws the presentation video (plan.ts says what goes in it, and when) with ffmpeg, on our own
// server: a camera moving slowly over each picture of the car, the sentence said over it written
// beside it. No video model is asked for the movement: it would have to invent the car between two
// photos, and the car must stay the one photographed.
//
// The pictures are shown whole in their 4:3 frame on a plain ink ground, which carries the text:
// nothing is cut off the car, nothing is drawn over it, and nothing is made up around it.
//
// ffmpeg comes from npm (@ffmpeg-installer, 4.1): its checksum is in package-lock.json, and
// nothing is downloaded from elsewhere during the build. It predates `xfade`, hence the
// dissolves made of an alpha fade and an overlay.

export interface VideoPicture {
  image: Buffer
  scene: Pick<VideoView, 'move' | 'front' | 'kind'>
  /** Where the car is, for an outside picture (car-box.server.ts); null when unknown. */
  box: Box | null
}

/** The dealer's logo and name, shown on the end card. */
export interface Brand { logo: Buffer | null; name: string }

export interface VideoRequest {
  pictures: VideoPicture[]
  /** Each picture's sentences, in the order of the pictures: empty for a picture shown without a word. */
  lines: string[][]
  format: VideoFormat
  /** « Peugeot 308 · 2022 », above the sentences. */
  title?: string
  /** Words of the make and model, never coloured as figures (« 308 »). */
  names?: string[]
  /** Our own piece (scripts/marketing/video_music.py). Otherwise the video has no music. */
  music?: boolean
  /** The sentences read aloud, in one recording (voice.server.ts). */
  voice?: Voice
  /** Without it, no end card. */
  brand?: Brand | null
  /** How much the camera moves (plan.ts, CAMERA_STYLES); the product's own, `calme`, by default. */
  camera?: CameraStyle
}

export const MUSIC = path.join(process.cwd(), 'src', 'lib', 'presentation-video', 'musique.m4a')
/** Seconds the music takes to fade out at the end. */
export const MUSIC_FADE = 2.5
/** The music's level while the voice speaks. Measured on the ten-picture QC video (100 ms windows
 *  where the voice is heard): the voice is 15 dB above the music in the middle of them; at 0.4 it
 *  was only 11 dB, and its quieter syllables came close to the music. */
export const MUSIC_UNDER = 0.25
/** Text comes and goes in this time. */
const TEXT_FADE = 0.2

export const INK = '#15171A'
export const CREAM = '#F2EFE6'
export const SAND = '#EBCB94'

const even = (v: number) => Math.ceil(v / 2) * 2
const n = (v: number) => v.toFixed(4)

// ── Pictures ────────────────────────────────────────────────────────────────

interface Photo { image: Buffer; width: number; height: number }

interface PreparedShot {
  png: Buffer
  width: number
  height: number
  /** The camera's rectangle in the PNG's pixels, at both ends of the shot. */
  from: Window
  to: Window
}

/**
 * The part of a picture a shot moves over, at the size it is shown: full resolution at the closest
 * point of the move. Where the camera sees past the picture (a picture shown whole), the ground goes on.
 */
export async function prepareShot(photo: Photo, band: { width: number; height: number }, plan: CameraPlan): Promise<PreparedShot> {
  const { from, to } = plan
  const scale = band.width / (Math.min(from.width, to.width) * photo.width)
  const width = Math.round(photo.width * scale)
  const height = Math.round(photo.height * scale)
  const px = (w: Window): Window => ({ x: w.x * width, y: w.y * height, width: w.width * width, height: w.height * height })
  const [a, b] = [px(from), px(to)]

  const left = Math.floor(Math.min(a.x, b.x))
  const top = Math.floor(Math.min(a.y, b.y))
  // At least the band itself: ffmpeg's `perspective` gives back a picture of the size it is given.
  const areaWidth = even(Math.max(band.width, Math.ceil(Math.max(a.x + a.width, b.x + b.width)) - left))
  const areaHeight = even(Math.max(band.height, Math.ceil(Math.max(a.y + a.height, b.y + b.height)) - top))
  const pad = {
    left: Math.max(0, -left),
    top: Math.max(0, -top),
    right: Math.max(0, left + areaWidth - width),
    bottom: Math.max(0, top + areaHeight - height),
  }
  let picture = await sharp(photo.image).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer()
  if (pad.left || pad.top || pad.right || pad.bottom) {
    picture = await sharp(picture).extend({ ...pad, background: INK }).png({ compressionLevel: 1 }).toBuffer()
  }
  const png = await sharp(picture).extract({ left: left + pad.left, top: top + pad.top, width: areaWidth, height: areaHeight }).png({ compressionLevel: 1 }).toBuffer()
  const shifted = (w: Window): Window => ({ ...w, x: w.x - left, y: w.y - top })
  return { png, width: areaWidth, height: areaHeight, from: shifted(a), to: shifted(b) }
}

/**
 * The camera's move as expressions of the frame number, for the four corners of the picture. It
 * starts and stops gently: the share of the way done follows half a cosine (plan.ts, ease).
 */
export function corners({ from, to, width, height }: PreparedShot, band: { width: number; height: number }, frames: number): string {
  const done = `(1-cos(PI*min(on/${Math.max(1, frames - 1)},1)))/2`
  const move = (a: number, b: number) => (Math.abs(b - a) < 1e-4 ? n(a) : `${n(a)}+${n(b - a)}*${done}`)
  // `perspective` maps the four corners of the whole picture. The camera's rectangle has to land on
  // its top left part, the size of the band, which is then cropped.
  const w = [from.width * width / band.width, to.width * width / band.width] as const
  const h = [from.height * height / band.height, to.height * height / band.height] as const
  const left = move(from.x, to.x)
  const right = move(from.x + w[0], to.x + w[1])
  const top = move(from.y, to.y)
  const bottom = move(from.y + h[0], to.y + h[1])
  return `x0='${left}':y0='${top}':x1='${right}':y1='${top}':x2='${left}':y2='${bottom}':x3='${right}':y3='${bottom}'`
}

/**
 * The same move for a picture much larger than the frame: `perspective` works out every pixel it is
 * given, seen or not, and a picture run along took most of the film's time. The part in view is cut
 * out first, at whole pixels (even ones, for the colours), and the move done within it is less than two.
 */
export function cameraFilter(shot: PreparedShot, band: { width: number; height: number }, frames: number): string {
  const view = {
    width: Math.min(shot.width, even(Math.max(band.width, Math.max(shot.from.width, shot.to.width) + 4))),
    height: Math.min(shot.height, even(Math.max(band.height, Math.max(shot.from.height, shot.to.height) + 4))),
  }
  const finish = `crop=${band.width}:${band.height}:0:0`
  if (view.width > shot.width * 0.92 && view.height > shot.height * 0.92) return `perspective=${corners(shot, band, frames)}:interpolation=linear:sense=source:eval=frame,${finish}`
  // `crop` counts its frames from 0, `perspective` from 1.
  const done = (frame: string) => `(1-cos(PI*min(${frame}/${Math.max(1, frames - 1)},1)))/2`
  const move = (a: number, b: number, frame: string) => `(${n(a)}+${n(b - a)}*${done(frame)})`
  const cut = (a: number, b: number, room: number, frame: string) => `min(${room},2*floor(max(0,${move(a, b, frame)})/2))`
  const [roomX, roomY] = [Math.floor((shot.width - view.width) / 2) * 2, Math.floor((shot.height - view.height) / 2) * 2]
  const left = `${move(shot.from.x, shot.to.x, 'on')}-${cut(shot.from.x, shot.to.x, roomX, 'on')}`
  const top = `${move(shot.from.y, shot.to.y, 'on')}-${cut(shot.from.y, shot.to.y, roomY, 'on')}`
  const width = move((shot.from.width * view.width) / band.width, (shot.to.width * view.width) / band.width, 'on')
  const height = move((shot.from.height * view.height) / band.height, (shot.to.height * view.height) / band.height, 'on')
  return `crop=${view.width}:${view.height}:x='${cut(shot.from.x, shot.to.x, roomX, '(n+1)')}':y='${cut(shot.from.y, shot.to.y, roomY, '(n+1)')}',`
    + `perspective=x0='${left}':y0='${top}':x1='${left}+${width}':y1='${top}':x2='${left}':y2='${top}+${height}':x3='${left}+${width}':y3='${top}+${height}':interpolation=linear:sense=source:eval=frame,${finish}`
}

// ── Text ────────────────────────────────────────────────────────────────────

// Drawn as outlines from the site's own title face (Archivo condensed, src/lib/fonts.ts, here as a
// static TTF): a server function has no system fonts, and a missing one shows as empty boxes.
let font: Promise<opentype.Font> | null = null
export function loadFont(): Promise<opentype.Font> {
  font ??= readFile(path.join(process.cwd(), 'src', 'lib', 'presentation-video', 'archivo-75-bold.ttf'))
    .then(file => opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer))
  font.catch(() => { font = null })
  return font
}

/** Characters the face does not draw (emojis, other alphabets) are left out, not shown as boxes. */
export function drawable(face: opentype.Font, text: string): string {
  return [...text.normalize('NFC').replace(/[\u00a0\u202f]/g, ' ')].filter(c => c === ' ' || face.charToGlyphIndex(c) > 0).join('').replace(/ +/g, ' ').trim()
}

/** A word, or a word and what may not be parted from it; each piece in its colour. */
interface Piece { text: string; figure: boolean; space: boolean }
type Run = Piece[]

/** Units said after a figure, in the six languages: kept on its line, in its colour. */
const UNITS = new Set([
  'ch', 'cv', 'chevaux', 'litre', 'litres', 'kilomètre', 'kilomètres', 'km', 'kilowatt', 'kilowatts', 'kw', 'kwh', 'newton-mètres', 'mètres', 'places', 'portes', 'rapports', 'vitesses', 'pouces', 'secondes',
  'horsepower', 'hp', 'bhp', 'liters', 'kilometres', 'kilometers', 'miles', 'mile', 'seats', 'doors', 'speeds', 'inches', 'seconds', 'newton-metres', 'newton-meters',
  'caballos', 'litros', 'kilómetros', 'plazas', 'puertas', 'velocidades', 'pulgadas', 'segundos', 'newton-metro', 'newton-metros',
  'cavalos', 'quilómetros', 'lugares', 'portas', 'mudanças', 'polegadas',
  'cavalli', 'litri', 'chilometri', 'posti', 'porte', 'marce', 'pollici', 'secondi', 'newton-metri',
])

/**
 * The words of a sentence, as they may be broken over two lines: a punctuation mark stays with the
 * word before it (never at the start of a line), « 42 000 » stays whole, and so does a figure with
 * its unit. Figures are marked to be drawn in the accent colour, except those of the car's name.
 */
export function runsOf(text: string, names: ReadonlySet<string> = new Set()): Run[] {
  const runs: Run[] = []
  let opening = ''
  for (const word of text.split(' ').filter(Boolean)) {
    const last = runs[runs.length - 1]
    const tail = last?.[last.length - 1]
    const bare = word.replace(/[^\p{L}\p{N}-]/gu, '').toLowerCase()
    if (!/[\p{L}\p{N}]/u.test(word)) {
      // An opening quote or bracket goes with the next word, anything else with the word before.
      if (/^[«“‘(¿¡]+$/u.test(word) || !last) opening += `${word}${/^[«]$/.test(word) ? ' ' : ''}`
      else last.push({ text: word, figure: false, space: true })
      continue
    }
    if (tail?.figure && /^\d{3}(?:[.,]\d+)?[^\p{L}\p{N}]*$/u.test(word) && /^\d{1,3}(?: \d{3})*$/.test(tail.text)) {
      tail.text += ` ${word}`
    } else if (tail?.figure && /\d/.test(tail.text) && UNITS.has(bare)) {
      last.push({ text: word, figure: true, space: true })
    } else {
      const figure = /\d/.test(word) && !names.has(bare)
      runs.push([{ text: `${opening}${word}`, figure, space: false }])
    }
    opening = ''
  }
  return runs
}

interface Measure { run: (run: Run) => number; space: number }

export function measurer(face: opentype.Font, size: number): Measure {
  const space = face.getAdvanceWidth(' ', size)
  return { space, run: run => run.reduce((sum, p) => sum + (p.space ? space : 0) + face.getAdvanceWidth(p.text, size), 0) }
}

export const lineWidth = (line: Run[], m: Measure) => line.reduce((sum, run, i) => sum + (i ? m.space : 0) + m.run(run), 0)

/** One line, or two of balanced length: null when the sentence needs more at this size. */
export function wrapRuns(runs: Run[], m: Measure, max: number): Run[][] | null {
  if (lineWidth(runs, m) <= max) return [runs]
  let best: Run[][] | null = null
  let longest = Infinity
  for (let k = 1; k < runs.length; k++) {
    const [a, b] = [runs.slice(0, k), runs.slice(k)]
    const [first, second] = [lineWidth(a, m), lineWidth(b, m)]
    const wide = Math.max(first, second)
    // A line that ends on « à », « de » or « the » reads as cut off: it counts as a little longer.
    // One that ends where the voice pauses, on a comma, reads whole: a little shorter, unless it is
    // a stub over a long line (« Volant compact, » over all the rest).
    const last = a[a.length - 1]
    const pause = /[,;:]$/.test(last[last.length - 1].text) && first >= second * 0.6
    const cost = wide + (isClinging(last) ? max * 0.12 : 0) - (pause ? max * 0.2 : 0)
    if (wide <= max && cost < longest) [best, longest] = [[a, b], cost]
  }
  return best
}

/** Short words that lean on the next one, in the six languages. */
const CLINGING = new Set([
  'à', 'a', 'au', 'aux', 'de', 'du', 'des', 'd', 'l', 'la', 'le', 'les', 'un', 'une', 'en', 'et', 'sa', 'son', 'ses', 'sur', 'par', 'pour',
  'the', 'an', 'of', 'to', 'in', 'on', 'and', 'its', 'for', 'with',
  'el', 'los', 'las', 'al', 'del', 'y', 'con', 'por', 'su', 'sus',
  'o', 'os', 'as', 'da', 'do', 'das', 'dos', 'no', 'na', 'e', 'com', 'um', 'uma',
  'il', 'lo', 'gli', 'di', 'dal', 'nel', 'della', 'con', 'per', 'ed',
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einer', 'und', 'mit', 'von', 'vom', 'zu', 'zum', 'zur', 'im', 'am', 'für', 'auf', 'aus', 'bei', 'sein', 'seine',
])
const isClinging = (run: Run | undefined) => !!run && run.length === 1 && !run[0].figure && CLINGING.has(run[0].text.toLowerCase().replace(/[’']$/, ''))

interface Drawn { png: Buffer; width: number; height: number }

/** The sentences' size: the layout's own, or smaller so that every sentence holds on two lines. */
function sentenceSize(face: opentype.Font, sentences: readonly Run[][], layout: Layout): number {
  for (let size = layout.size; size > layout.size * 0.62; size -= 2) {
    const m = measurer(face, size)
    if (sentences.every(runs => wrapRuns(runs, m, layout.text.width))) return size
  }
  return Math.round(layout.size * 0.62)
}

/** A sentence in the text zone: cream, its figures in sand, hanging from the top of the zone. */
async function drawSentence(face: opentype.Font, runs: Run[], layout: Layout, size: number): Promise<Drawn | null> {
  const m = measurer(face, size)
  const lines = wrapRuns(runs, m, layout.text.width) ?? [runs]
  if (!lines[0]?.length) return null
  const width = even(layout.text.width)
  const height = even(layout.text.height)
  const leading = Math.round(size * 1.1)
  const cream: string[] = []
  const sand: string[] = []
  lines.forEach((line, i) => {
    let x = layout.align === 'centre' ? (width - lineWidth(line, m)) / 2 : 0
    const baseline = Math.round(size * 0.82) + i * leading
    line.forEach((run, j) => {
      if (j) x += m.space
      for (const piece of run) {
        if (piece.space) x += m.space
        ;(piece.figure ? sand : cream).push(face.getPath(piece.text, x, baseline, size).toPathData(2))
        x += face.getAdvanceWidth(piece.text, size)
      }
    })
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${cream.join('')}" fill="${CREAM}"/><path d="${sand.join('')}" fill="${SAND}"/></svg>`
  return { png: await sharp(Buffer.from(svg)).png().toBuffer(), width, height }
}

/** Capitals spaced out, in sand: the car's name above the sentences, or the dealer's on the card. */
export function spacedPath(face: opentype.Font, text: string, size: number, x: number, baseline: number): { d: string; width: number } {
  const tracking = size * 0.08
  let at = x
  const d: string[] = []
  for (const char of text) {
    d.push(face.getPath(char, at, baseline, size).toPathData(2))
    at += face.getAdvanceWidth(char, size) + tracking
  }
  return { d: d.join(''), width: Math.max(0, at - x - tracking) }
}

async function drawTitle(face: opentype.Font, title: string, layout: Layout, locale: string | undefined): Promise<Drawn | null> {
  const text = drawable(face, title).toLocaleUpperCase(locale)
  if (!text) return null
  const size = layout.titleSize
  const width = even(layout.text.width)
  const height = even(size * 1.3)
  const measured = spacedPath(face, text, size, 0, 0).width
  const scale = Math.min(1, width / measured)
  const x = layout.align === 'centre' ? (width - measured * scale) / 2 : 0
  const { d } = spacedPath(face, text, size * scale, x, Math.round(size * 0.95))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${d}" fill="${SAND}"/></svg>`
  return { png: await sharp(Buffer.from(svg)).png().toBuffer(), width, height }
}

/**
 * The dealer's logo ready to be laid on ink, or null when it cannot be read. A dark logo on a
 * transparent ground would vanish on ink: it is laid on a cream plate.
 */
export async function drawLogo(file: Buffer, box: { width: number; height: number }): Promise<{ png: Buffer; width: number; height: number } | null> {
  try {
    // A logo saved with wide margins came out tiny in a white square: its even margins are cut.
    file = await sharp(await sharp(file).rotate().png().toBuffer()).trim({ threshold: 12 }).toBuffer().catch(() => file)
    const own = await sharp(file).rotate().metadata()
    const turned = (own.orientation ?? 1) >= 5
    const [ownWidth, ownHeight] = turned ? [own.height ?? 0, own.width ?? 0] : [own.width ?? 0, own.height ?? 0]
    // Twice its own size at most: a small logo enlarged further turns soft.
    const fit = Math.min(box.width / ownWidth, box.height / ownHeight, 2)
    const fitted = await sharp(file).rotate().resize(Math.max(1, Math.round(ownWidth * fit)), Math.max(1, Math.round(ownHeight * fit)), { fit: 'fill' }).ensureAlpha().png().toBuffer({ resolveWithObject: true })
    const { data: pixels, info } = await sharp(fitted.data).resize(48, 48, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    let [light, weight, clear] = [0, 0, 0]
    for (let i = 0; i < info.width * info.height; i++) {
      const [r, g, b, a] = [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3] / 255]
      light += a * (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      weight += a
      if (a < 0.5) clear++
    }
    const transparent = clear > info.width * info.height * 0.05
    const dark = weight > 0 && light / weight < 0.45
    // A badge full of its own colour (a round logo) stands by itself; only thin dark marks need a ground.
    const full = clear < info.width * info.height * 0.4
    if (transparent && dark && !full) {
      const padding = Math.round(Math.min(fitted.info.width, fitted.info.height) * 0.1 + 10)
      const plate = { width: fitted.info.width + 2 * padding, height: fitted.info.height + 2 * padding }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${plate.width}" height="${plate.height}"><rect width="${plate.width}" height="${plate.height}" rx="14" fill="${CREAM}"/></svg>`
      return { png: await sharp(Buffer.from(svg)).composite([{ input: fitted.data, left: padding, top: padding }]).png().toBuffer(), ...plate }
    } else if (!transparent) {
      // An opaque logo keeps its own ground, its corners softened.
      const { width, height } = fitted.info
      const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="14" fill="#fff"/></svg>`
      return { png: await sharp(fitted.data).composite([{ input: Buffer.from(mask), blend: 'dest-in' }]).png().toBuffer(), width, height }
    } else {
      return { png: fitted.data, width: fitted.info.width, height: fitted.info.height }
    }
  } catch {
    return null
  }
}

/**
 * The end card: the dealer's logo and name on the ink ground.
 */
async function drawCard(face: opentype.Font, brand: Brand, frame: { width: number; height: number }, format: VideoFormat): Promise<Buffer> {
  const layers: OverlayOptions[] = []
  const centreY = format === 'vertical' ? 840 : frame.height / 2
  const name = drawable(face, brand.name).toLocaleUpperCase()
  let logoHeight = 0
  const logo = brand.logo && await drawLogo(brand.logo, format === 'landscape' ? { width: 520, height: 300 } : { width: Math.round(frame.width * 0.5), height: 300 })
  if (logo) logoHeight = logo.height
  const nameSize = logo ? (format === 'landscape' ? 40 : 44) : (format === 'landscape' ? 64 : 72)
  const gap = logo && name ? Math.round(nameSize * 1.4) : 0
  const total = logoHeight + gap + (name ? nameSize : 0)
  let y = Math.round(centreY - total / 2)
  if (logo) {
    layers.push({ input: logo.png, left: Math.round((frame.width - logo.width) / 2), top: y })
    y += logoHeight + gap
  }
  if (name) {
    const measured = spacedPath(face, name, nameSize, 0, 0).width
    const scale = Math.min(1, (frame.width * 0.84) / measured)
    const { d } = spacedPath(face, name, nameSize * scale, (frame.width - measured * scale) / 2, Math.round(y + nameSize * 0.82))
    layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}"><path d="${d}" fill="${CREAM}"/></svg>`), left: 0, top: 0 })
  }
  return sharp({ create: { width: frame.width, height: frame.height, channels: 3, background: INK } }).composite(layers).png().toBuffer()
}

// ── Sound ───────────────────────────────────────────────────────────────────

// ffmpeg counts the cores of the machine, not the share the function is given: left to itself it
// starts far more threads than can run, each with its own frames in memory.
const THREADS = '2'

export function runFfmpeg(args: string[], signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg.path, ['-hide_banner', '-loglevel', 'error', '-y', '-filter_threads', THREADS, '-filter_complex_threads', THREADS, ...args.slice(0, -1), '-threads', THREADS, ...args.slice(-1)], { signal, stdio: ['ignore', 'ignore', 'pipe'] })
    let errors = ''
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-2000) })
    child.on('error', reject)
    child.on('close', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}: ${errors.trim()}`))))
  })
}

/**
 * The voice laid on the video's own time: each picture's sentences start just after its cut. The
 * pieces are cut in the pauses of the recording, and softened over a few milliseconds at both ends.
 */
export async function voiceTrack(voice: Voice, timeline: Timeline, dir: string, signal?: AbortSignal): Promise<string> {
  let samples = voice.samples
  if (timeline.tempo > 1.001) {
    // Faster without a higher pitch.
    const [raw, faster] = [path.join(dir, 'voice-in.raw'), path.join(dir, 'voice-tempo.raw')]
    await writeFile(raw, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength))
    await runFfmpeg(['-f', 's16le', '-ar', String(voice.rate), '-ac', '1', '-i', raw, '-af', `atempo=${n(timeline.tempo)}`, '-f', 's16le', '-ar', String(voice.rate), '-ac', '1', faster], signal)
    const file = await readFile(faster)
    samples = new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength - (file.byteLength % 2)))
  }
  const rate = voice.rate
  const track = new Int16Array(Math.ceil(timeline.seconds * rate))
  const soft = Math.round(0.012 * rate)
  for (const piece of timeline.voice) {
    const [from, to, at] = [Math.round(piece.from * rate), Math.min(samples.length, Math.round(piece.to * rate)), Math.round(piece.at * rate)]
    for (let i = from; i < to && at + i - from < track.length; i++) {
      const gain = Math.min(1, (i - from) / soft, (to - 1 - i) / soft)
      track[at + i - from] = Math.round(samples[i] * gain)
    }
  }
  const file = path.join(dir, 'voice.raw')
  await writeFile(file, Buffer.from(track.buffer, track.byteOffset, track.byteLength))
  return file
}

// ── The film ────────────────────────────────────────────────────────────────

export interface RenderedVideo { video: Buffer; poster: Buffer; width: number; height: number; timeline: Timeline }

export async function renderPresentationVideo(request: VideoRequest, signal?: AbortSignal, locale?: string): Promise<RenderedVideo> {
  const frame = VIDEO_FORMATS[request.format]
  const layout = LAYOUTS[request.format]
  const band = layout.band
  const lines = request.lines.map(line => line.map(s => s.trim()).filter(Boolean))
  if (lines.length !== request.pictures.length) throw new Error('presentation video: one line per picture')
  const timeline = buildTimeline(lines, { spoken: request.voice, card: !!request.brand })

  // Upright, in sRGB, and no larger than any shot needs.
  const photos = await Promise.all(request.pictures.map(async picture => {
    const { data, info } = await sharp(picture.image).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb').removeAlpha().png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true })
    return { image: data, width: info.width, height: info.height }
  }))

  const dir = await mkdtemp(path.join(tmpdir(), 'presentation-'))
  try {
    const inputs: string[] = []
    const filters: string[] = []
    const addInput = async (png: Buffer) => {
      const file = path.join(dir, `${inputs.length}.png`)
      await writeFile(file, png)
      return inputs.push(file) - 1
    }
    /** A still shown from `start` to `end`, coming and going in `fade` seconds (0: as it is). */
    const still = (input: number, start: number, end: number, fadeIn: number, fadeOut: number, label: string) => {
      const frames = Math.max(2, Math.round((end - start) * FPS))
      const seconds = frames / FPS
      filters.push([
        `[${input}:v]format=rgba,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p`,
        `loop=loop=${frames - 1}:size=1:start=0`,
        `setpts=N/${FPS}/TB`,
        ...(fadeIn ? [`fade=t=in:st=0:d=${n(fadeIn)}:alpha=1`] : []),
        ...(fadeOut ? [`fade=t=out:st=${n(seconds - fadeOut)}:d=${n(fadeOut)}:alpha=1`] : []),
        `setpts=PTS+${n(start)}/TB`,
      ].join(',') + `[${label}]`)
    }
    let film = 'ground'
    const lay = (label: string, x: number, y: number) => {
      filters.push(`[${film}][${label}]overlay=x=${x}:y=${y}:eof_action=pass[${label}on]`)
      film = `${label}on`
    }

    // The plain ground, as long as the video: `overlay` ends with its first input.
    filters.push(`color=c=0x${INK.slice(1)}:s=${frame.width}x${frame.height}:r=${FPS}:d=${n(timeline.seconds)},format=rgb24,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[ground]`)

    // One picture at a time: they are large and the server has one processor.
    const lastShot = timeline.shots.length - 1
    for (const [i, shot] of timeline.shots.entries()) {
      // A dissolve straddles each cut: the shot is on screen half of it before and after.
      const start = i === 0 ? 0 : shot.start - DISSOLVE / 2
      const end = i < lastShot || timeline.card !== null ? shot.end + DISSOLVE / 2 : timeline.seconds
      const frames = Math.max(2, Math.round((end - start) * FPS))
      const picture = request.pictures[shot.photo]
      const plan = cameraMove(photos[shot.photo], band, picture.scene, picture.box, frames / FPS, request.camera)
      const prepared = await prepareShot(photos[shot.photo], band, plan)
      signal?.throwIfAborted()
      const input = await addInput(prepared.png)
      filters.push([
        `[${input}:v]format=rgb24,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`,
        `loop=loop=${frames - 1}:size=1:start=0`,
        `setpts=N/${FPS}/TB`,
        `perspective=${corners(prepared, band, frames)}:interpolation=cubic:sense=source:eval=frame`,
        `crop=${band.width}:${band.height}:0:0`,
        ...(i > 0 ? ['format=yuva420p', `fade=t=in:st=0:d=${DISSOLVE}:alpha=1`] : []),
        `setpts=PTS+${n(start)}/TB`,
      ].join(',') + `[shot${i}]`)
      lay(`shot${i}`, band.x, band.y)
    }

    const face = await loadFont()
    const textEnd = timeline.card ?? timeline.seconds
    if (request.title) {
      const title = await drawTitle(face, request.title, layout, locale)
      if (title) {
        still(await addInput(title.png), 0, textEnd, 0, TEXT_FADE, 'title')
        lay('title', layout.text.x, layout.text.y - Math.round(layout.titleSize * 1.65))
      }
    }
    if (timeline.screens.length) {
      const names = new Set((request.names ?? []).flatMap(name => name.toLowerCase().split(/\s+/)).map(w => w.replace(/[^\p{L}\p{N}-]/gu, '')).filter(Boolean))
      const runs = timeline.screens.map(screen => runsOf(drawable(face, screen.text), names))
      const size = sentenceSize(face, runs, layout)
      for (const [i, screen] of timeline.screens.entries()) {
        const drawn = await drawSentence(face, runs[i], layout, size)
        if (!drawn) continue
        still(await addInput(drawn.png), screen.start, screen.end, screen.start > 0 ? TEXT_FADE : 0, TEXT_FADE, `text${i}`)
        lay(`text${i}`, layout.text.x, layout.text.y)
      }
    }
    if (timeline.card !== null && request.brand) {
      const card = await drawCard(face, request.brand, frame, request.format)
      still(await addInput(card), timeline.card - DISSOLVE / 2, timeline.seconds, DISSOLVE, 0, 'card')
      lay('card', 0, 0)
    } else {
      // Without a card, the last picture goes down to the ground.
      filters.push(`[${film}]fade=t=out:st=${n(timeline.seconds - 0.5)}:d=0.5:c=0x${INK.slice(1)}[ending]`)
      film = 'ending'
    }

    const output = path.join(dir, 'video.mp4')
    const poster = path.join(dir, 'poster.png')
    const sounds: string[] = []
    const soundInputs: string[] = []
    const soundIndex = () => inputs.length + sounds.length
    const { voice } = request
    if (request.music) {
      // Steps back while the voice speaks, and comes back after it.
      const spoken = timeline.voice.length ? [timeline.voice[0].at, timeline.voice[timeline.voice.length - 1].at + timeline.voice[timeline.voice.length - 1].to - timeline.voice[timeline.voice.length - 1].from] : null
      const under = voice && spoken
        ? `,volume=eval=frame:volume='1-${n(1 - MUSIC_UNDER)}*min(clip((t-${n(spoken[0] - 0.5)})/0.4,0,1),clip((${n(spoken[1] + 0.9)}-t)/0.7,0,1))'`
        : ''
      filters.push(`[${soundIndex()}:a]atrim=0:${n(timeline.seconds)}${under},afade=t=in:d=0.02,afade=t=out:st=${n(Math.max(0, timeline.seconds - MUSIC_FADE))}:d=${MUSIC_FADE}[music]`)
      soundInputs.push('-i', MUSIC)
      sounds.push('[music]')
    }
    if (voice && timeline.voice.length) {
      const file = await voiceTrack(voice, timeline, dir, signal)
      filters.push(`[${soundIndex()}:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${n(timeline.seconds)}[voice]`)
      soundInputs.push('-f', 's16le', '-ar', String(voice.rate), '-ac', '1', '-i', file)
      sounds.push('[voice]')
    }
    // `amix` halves what it adds up.
    if (sounds.length === 2) filters.push(`${sounds.join('')}amix=inputs=2:duration=first,volume=2,alimiter=limit=0.9:level=disabled[sound]`)
    const sound = sounds.length === 2 ? '[sound]' : sounds[0]
    await runFfmpeg([
      ...inputs.flatMap(file => ['-framerate', String(FPS), '-i', file]),
      ...soundInputs,
      '-filter_complex', filters.join(';'),
      '-map', `[${film}]`, ...(sound ? ['-map', sound, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000'] : []), '-t', n(timeline.seconds), '-r', String(FPS),
      // The camera moves on every frame, which costs the encoder detail. Measured on the ten-picture
      // video against each photo framed alike: crf 19 kept 79 to 87 % of the fine detail, crf 16 keeps
      // 82 to 89 % at the same speed (the move itself keeps 90 to 94 %); a slower preset gains a little
      // more for two and a half times the time, which the server does not have.
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart', output,
    ], signal)
    await runFfmpeg(['-ss', '1', '-i', output, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', poster], signal)
    return { video: await readFile(output), poster: await sharp(poster).jpeg({ quality: 86 }).toBuffer(), ...frame, timeline }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
