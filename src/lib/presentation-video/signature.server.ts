import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism, freemem, tmpdir } from 'node:os'
import path from 'node:path'
import type * as opentype from 'opentype.js'
import sharp from 'sharp'
import { buildTimeline, DISSOLVE, FPS, VIDEO_FORMATS, type Limits, type Rect, type Window } from './plan'
import {
  cameraFilter, CREAM, drawable, drawLogo, INK, lineWidth, loadFont, measurer, MUSIC, MUSIC_FADE, MUSIC_UNDER, prepareShot, runFfmpeg, runsOf, SAND, spacedPath, voiceTrack, wrapRuns,
  type Brand, type RenderedVideo, type VideoRequest,
} from './render.server'
import { NO_SETTINGS, placePicture, pointInFrame, SHEET_SECONDS, SIGNATURE_LAYOUTS, sweepOf, takesOf, windowAt, type Point, type Sheet, type ShotSettings, type SignatureLayout } from './signature'

// Draws the « signature » film (signature.ts says what the camera does). Like the report
// (render.server.ts), it is ffmpeg over the dealer's own pictures: no video model, so the car is the
// one photographed on every image. The picture fills the whole frame, whatever its shape.

export interface SignatureRequest extends Omit<VideoRequest, 'camera'> {
  /** One per picture. */
  settings?: readonly ShotSettings[]
  sheet?: Sheet | null
  /** The car, for the opening: « Nissan », « X-Trail », « 2025 ». */
  car?: { make: string; model: string; year: number } | null
  /** Sentences written on screen; without it they are only said. */
  captions?: boolean
  /** The length asked for; 20 to 40 seconds otherwise. */
  limits?: Limits
  /** The music's level, 1 as usual. */
  musicLevel?: number
  /** The cover: which picture, what it says. Without it, the poster is the film's opening. */
  cover?: { index: number; title: string; price: string | null; /** Its own picture, when it is not one of the film's. */ picture?: Pick<VideoRequest['pictures'][number], 'image' | 'box'> | null } | null
  /** Which piece is played (music.ts). */
  musicFile?: string
}

const n = (v: number) => v.toFixed(4)
const TEXT_FADE = 0.3

/** The picture as wide as it is, as high as the frame, which stands `left` pixels in. */
interface Plate { image: Buffer; width: number; height: number; left: number; place: Rect }

/** A picture as every drawing here expects it: upright, bounded, in plain colours. */
async function readPicture(file: Buffer): Promise<{ image: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(file).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').removeAlpha().png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true })
  return { image: data, width: info.width, height: info.height }
}

/** The picture over the whole frame: no band, no plain ground, nothing made up around it. */
async function drawPlate(picture: { image: Buffer; width: number; height: number }, box: VideoRequest['pictures'][number]['box'], format: VideoRequest['format']): Promise<Plate> {
  const frame = VIDEO_FORMATS[format]
  const place = placePicture(picture, box, format)
  const [width, height] = [Math.max(frame.width, Math.round(place.width)), Math.max(frame.height, Math.round(place.height))]
  const image = await sharp(picture.image).resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .extract({ left: 0, top: Math.min(height - frame.height, Math.max(0, Math.round(-place.y))), width, height: frame.height }).png({ compressionLevel: 1 }).toBuffer()
  return { image, width, height: frame.height, left: Math.min(width - frame.width, Math.max(0, Math.round(-place.x))), place }
}
/** What the frame shows of a plate when the camera does not move. */
const inFrame = (plate: Plate, format: VideoRequest['format']) => sharp(plate.image).extract({ left: plate.left, top: 0, ...VIDEO_FORMATS[format] })

/**
 * A shade behind the words, light enough for the decor to be seen through it and lighter again below
 * them: the bottom of a Reel must not look like an empty black band. Drawn on the picture itself, where
 * the camera's window will be: laid over the film instead, it nearly doubled the time to make it.
 */
function shade(format: VideoRequest['format'], size: { width: number; height: number } = VIDEO_FORMATS[format], window = { y: 0, height: 1 }): Buffer {
  const { text } = SIGNATURE_LAYOUTS[format]
  const [top, bottom] = [text.y / VIDEO_FORMATS[format].height, (text.y + text.height) / VIDEO_FORMATS[format].height]
  const stops = [[top - 0.12, 0], [top - 0.01, 0.42], [(top + bottom) / 2, 0.56], [Math.min(0.98, bottom), 0.46], [1, 0.3]]
    .map(([at, o]) => `<stop offset="${n(Math.min(1, window.y + at * window.height))}" stop-color="${INK}" stop-opacity="${o}"/>`).join('')
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"><linearGradient id="g" x1="0" x2="0" y1="0" y2="1">${stops}</linearGradient><rect width="100%" height="100%" fill="url(#g)"/></svg>`)
}

// ── Words ───────────────────────────────────────────────────────────────────

interface Drawn { png: Buffer; width: number; height: number }
interface Ink { main: string; accent: string }
const ON_DARK: Ink = { main: CREAM, accent: SAND }

const svgOf = (width: number, height: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="${Math.ceil(height)}">${body}</svg>`)
const even = (v: number) => Math.ceil(v / 2) * 2
async function drawn(width: number, height: number, body: string): Promise<Drawn> {
  const [w, h] = [even(width), even(height)]
  return { png: await sharp(svgOf(w, h, body)).png().toBuffer(), width: w, height: h }
}

/** A line as large as `size`, or smaller to hold in `max`. */
function headline(face: opentype.Font, text: string, size: number, max: number, x: number, top: number, fill: string): { svg: string; size: number; width: number } {
  const own = face.getAdvanceWidth(text, size)
  const fit = Math.min(size, (size * max) / Math.max(1, own))
  return { svg: `<path d="${face.getPath(text, x, top + fit * 0.74, fit).toPathData(2)}" fill="${fill}"/>`, size: fit, width: Math.min(own, max) }
}
function kicker(face: opentype.Font, text: string, size: number, max: number, x: number, top: number, fill: string): string {
  const measured = spacedPath(face, text, size, 0, 0).width
  const fit = Math.min(size, (size * max) / Math.max(1, measured))
  return `<path d="${spacedPath(face, text, fit, x, top + size * 0.76).d}" fill="${fill}"/>`
}

/** The opening: the make, the model as large as the frame allows, the year. */
function drawOpening(face: opentype.Font, car: NonNullable<SignatureRequest['car']>, layout: SignatureLayout, ink: Ink): Promise<Drawn> {
  const gap = layout.kicker * 0.75
  const model = headline(face, drawable(face, car.model).toLocaleUpperCase(), layout.headline, layout.text.width, 0, layout.kicker + gap, ink.main)
  return drawn(layout.text.width, layout.kicker + gap + model.size * 0.8, kicker(face, drawable(face, `${car.make} · ${car.year}`).toLocaleUpperCase(), layout.kicker, layout.text.width, 0, 0, ink.accent) + model.svg)
}

/** A sentence on two lines at most, its figures in the accent colour; smaller when it is long. */
async function drawCaption(face: opentype.Font, text: string, names: ReadonlySet<string>, layout: SignatureLayout, ink: Ink): Promise<Drawn | null> {
  const runs = runsOf(drawable(face, text), names)
  if (!runs.length) return null
  let size = layout.size
  let lines = wrapRuns(runs, measurer(face, size), layout.text.width)
  while (!lines && size > layout.size * 0.6) { size -= 2; lines = wrapRuns(runs, measurer(face, size), layout.text.width) }
  lines ??= [runs]
  const m = measurer(face, size)
  const paths: string[] = []
  lines.forEach((line, i) => {
    let x = 0
    line.forEach((run, j) => {
      if (j) x += m.space
      for (const piece of run) {
        if (piece.space) x += m.space
        paths.push(`<path d="${face.getPath(piece.text, x, size * 0.8 + i * size * 1.12, size).toPathData(2)}" fill="${piece.figure ? ink.accent : ink.main}"/>`)
        x += face.getAdvanceWidth(piece.text, size)
      }
    })
  })
  return drawn(Math.max(...lines.map(l => lineWidth(l, m))) + 4, size * (1.12 * lines.length), paths.join(''))
}

/** The note: a dot on the detail, a fine line, the words on ink. `dot` is the dot's place in it. */
async function drawNote(face: opentype.Font, text: string, up: boolean, reach: number, toLeft: boolean, scale: number): Promise<Drawn & { dot: Point }> {
  const size = 34 * scale
  const pad = 20 * scale
  const words = drawable(face, text)
  const plate = { width: face.getAdvanceWidth(words, size) + 2 * pad, height: size + 1.3 * pad }
  const r = 15 * scale
  const width = plate.width + r * 2
  const height = plate.height + reach + r
  // The line comes down (or up) from the plate's end nearest the detail.
  const dot = { x: toLeft ? width - r - pad : r + pad, y: up ? height - r : r }
  const plateX = r
  const plateY = up ? 0 : height - plate.height
  const from = up ? plate.height : plateY
  const image = await drawn(width, height, `<line x1="${dot.x}" y1="${from}" x2="${dot.x}" y2="${dot.y}" stroke="${CREAM}" stroke-width="${2.5 * scale}"/>`
    + `<circle cx="${dot.x}" cy="${dot.y}" r="${r - 2}" fill="${INK}" fill-opacity=".45" stroke="${CREAM}" stroke-width="${2.5 * scale}"/><circle cx="${dot.x}" cy="${dot.y}" r="${5 * scale}" fill="${SAND}"/>`
    + `<rect x="${plateX}" y="${plateY}" width="${plate.width}" height="${plate.height}" rx="${4 * scale}" fill="${INK}" fill-opacity=".88"/>`
    + `<path d="${face.getPath(words, plateX + pad, plateY + pad * 0.65 + size * 0.79, size).toPathData(2)}" fill="${CREAM}"/>`)
  return { ...image, dot }
}

/**
 * The sheet that closes the film: the car, its name, what the dealer gave of it, its price, his logo
 * and number. Everything stays where the apps lay nothing on a vertical film.
 */
async function drawSheet(face: opentype.Font, sheet: Sheet, brand: Brand | null, format: VideoRequest['format']): Promise<Drawn> {
  const frame = VIDEO_FORMATS[format]
  const side = format === 'landscape'
  const area = format === 'vertical' ? { x: 64, y: 940, width: 850, bottom: 1440 } : side ? { x: 96, y: 150, width: 740, bottom: 960 } : { x: 56, y: 600, width: 968, bottom: 1040 }
  const unit = format === 'square' ? 0.66 : side ? 1 : 0.88
  const parts: string[] = []
  // It stands on the bottom of its area, as low as it can: the car is above it.
  const tall = 100 * unit + sheet.rows.length * 68 * unit + (sheet.price || sheet.contact || brand ? 200 * unit : 30 * unit)
  area.y += Math.max(0, area.bottom - area.y - tall) * (side ? 0.5 : 1)
  let y = area.y
  const title = headline(face, drawable(face, sheet.title).toLocaleUpperCase(), 92 * unit, area.width, area.x, y, CREAM)
  parts.push(title.svg)
  y += title.size * 0.8 + 26 * unit
  for (const row of sheet.rows) {
    const height = 68 * unit
    parts.push(`<line x1="${area.x}" x2="${area.x + area.width}" y1="${y}" y2="${y}" stroke="${CREAM}" stroke-opacity=".22" stroke-width="2"/>`)
    parts.push(kicker(face, drawable(face, row.label).toLocaleUpperCase(), 28 * unit, area.width * 0.34, area.x, y + 25 * unit, SAND))
    // A long value is made smaller, then loses its last items, then words: never under the label. An
    // item goes whole: « garantie 12 mois » cut at a word promised « garantie 12 ».
    const max = area.width * 0.64
    let value = drawable(face, row.value)
    const least = 28 * unit
    while (face.getAdvanceWidth(value, least) > max && /[,;·]/.test(value)) value = value.replace(/\s*[,;·][^,;·]*$/, '')
    while (face.getAdvanceWidth(value, least) > max && /\s/.test(value)) value = value.replace(/[\s,;·]+[^\s,;·]*$/, '')
    const size = Math.max(least, Math.min(38 * unit, (38 * unit * max) / Math.max(1, face.getAdvanceWidth(value, 38 * unit))))
    parts.push(`<path d="${face.getPath(value, area.x + area.width - face.getAdvanceWidth(value, size), y + height / 2 + size * 0.36, size).toPathData(2)}" fill="${CREAM}"/>`)
    y += height
  }
  parts.push(`<line x1="${area.x}" x2="${area.x + area.width}" y1="${y}" y2="${y}" stroke="${CREAM}" stroke-opacity=".22" stroke-width="2"/>`)
  const foot = y + 30 * unit
  let priceWidth = 0
  if (sheet.price) {
    const price = headline(face, drawable(face, sheet.price), 112 * unit, area.width * 0.56, area.x, foot, SAND)
    parts.push(price.svg)
    priceWidth = price.width
  }
  const layers: { input: Buffer; left: number; top: number }[] = []
  let contactY = foot
  const logo = brand?.logo ? await drawLogo(brand.logo, { width: Math.round((area.width - priceWidth) * 0.8), height: Math.round((sheet.contact ? 110 : 170) * unit) }) : null
  if (logo) {
    layers.push({ input: logo.png, left: Math.round(area.x + area.width - logo.width), top: Math.round(foot) })
    contactY += logo.height + 14 * unit
  } else if (brand?.name) {
    const name = drawable(face, brand.name)
    const size = Math.min(40 * unit, (40 * unit * (area.width - priceWidth - 40)) / face.getAdvanceWidth(name, 40 * unit))
    parts.push(`<path d="${face.getPath(name, area.x + area.width - face.getAdvanceWidth(name, size), foot + size * 0.8, size).toPathData(2)}" fill="${CREAM}"/>`)
    contactY += size * 1.2
  }
  if (sheet.contact) {
    const size = 34 * unit
    const text = drawable(face, sheet.contact)
    parts.push(`<path d="${face.getPath(text, area.x + area.width - face.getAdvanceWidth(text, size), contactY + size * 0.8, size).toPathData(2)}" fill="${CREAM}"/>`)
  }
  const veil = side
    ? `<linearGradient id="v" x1="0" x2="1"><stop offset="0" stop-color="${INK}" stop-opacity=".84"/><stop offset=".3" stop-color="${INK}" stop-opacity=".74"/><stop offset=".45" stop-color="${INK}" stop-opacity=".56"/><stop offset=".62" stop-color="${INK}" stop-opacity=".2"/><stop offset=".8" stop-color="${INK}" stop-opacity="0"/></linearGradient>`
    : `<linearGradient id="v" x1="0" x2="0" y1="0" y2="1"><stop offset="${n((area.y - 190) / frame.height)}" stop-color="${INK}" stop-opacity="0"/><stop offset="${n((area.y + 20) / frame.height)}" stop-color="${INK}" stop-opacity=".74"/><stop offset="1" stop-color="${INK}" stop-opacity=".8"/></linearGradient>`
  const png = await sharp(svgOf(frame.width, frame.height, `${veil}<rect width="100%" height="100%" fill="url(#v)"/>${parts.join('')}`)).composite(layers).png().toBuffer()
  return { png, width: frame.width, height: frame.height }
}

/** Behind the sheet, the opening picture nearer, seen from lower down: the car goes up, or aside. */
const SHEET_ZOOM: Record<VideoRequest['format'], number> = { vertical: 1.07, square: 1.14, landscape: 1.2 }
function sheetWindow(zoom: number, middle: number, format: VideoRequest['format']): Window {
  const size = 1 / zoom
  return format === 'landscape' ? { x: 0, y: (1 - size) / 2, width: size, height: size } : { ...windowAt(zoom, middle, 1) }
}

/** How low words may end when the car leaves them no room above. Upright, a little past the zone kept
 *  for the apps' buttons (SOCIAL_SAFE), still above the name and the caption of a post. */
const LOWEST: Record<VideoRequest['format'], number> = { vertical: 1540, square: 1050, landscape: 1050 }

// ── The film ────────────────────────────────────────────────────────────────

/** The share of a move done at `t` seconds of the film, as ffmpeg reads it (plan.ts, ease). */
const easing = (start: number, seconds: number) => `((1-cos(PI*clip((t-${n(start)})/${n(seconds)},0,1)))/2)`

/** A still of the film: `chain` turns its file into frames at their time in the film, in seconds. */
interface Layer { file: string; start: number; end: number; x: string; y: string; chain: string }

/** The film between two frames, with only the stills seen in it. Times stay those of the whole film. */
async function drawStretch(layers: Layer[], frame: { width: number; height: number }, from: number, to: number, closing: string, output: string, signal?: AbortSignal): Promise<void> {
  const [a, b] = [from / FPS, to / FPS]
  // A frame more on each side: `overlay` shows the last one at or before its time.
  const seen = layers.filter(l => l.end > a && l.start < b)
  const filters = [`color=c=0x${INK.slice(1)}:s=${frame.width}x${frame.height}:r=${FPS}:d=${n(b - a)},format=rgb24,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setpts=N+${from}[f0]`]
  for (const [i, l] of seen.entries()) {
    filters.push(`[${i}:v]${l.chain},trim=start=${n(Math.max(0, a - 1 / FPS))}:end=${n(b + 1 / FPS)}[l${i}]`)
    filters.push(`[f${i}][l${i}]overlay=x='${l.x}':y='${l.y}':eof_action=pass[f${i + 1}]`)
  }
  filters.push(`[f${seen.length}]${closing}setpts=N[out]`)
  await runFfmpeg([
    ...seen.flatMap(l => ['-framerate', String(FPS), '-i', l.file]),
    '-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', String(to - from), '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'superfast', '-crf', '19', '-x264-params', 'aq-mode=3', '-maxrate', '16M', '-bufsize', '32M', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', '15360', output,
  ], signal)
}

export async function renderSignatureVideo(request: SignatureRequest, signal?: AbortSignal): Promise<RenderedVideo> {
  const { format } = request
  const frame = VIDEO_FORMATS[format]
  const layout = SIGNATURE_LAYOUTS[format]
  const lines = request.lines.map(line => line.map(s => s.trim()).filter(Boolean))
  if (lines.length !== request.pictures.length) throw new Error('signature video: one line per picture')
  const settings = request.pictures.map((_, i) => request.settings?.[i] ?? NO_SETTINGS)
  const sheet = request.sheet ?? (request.brand ? { title: request.brand.name || '', rows: [], price: null, contact: null } : null)
  const timeline = buildTimeline(lines, { spoken: request.voice, card: sheet ? SHEET_SECONDS : 0, holds: settings.map(s => s.hold), limits: request.limits })
  const face = await loadFont()
  const names = new Set([request.car?.make, request.car?.model].flatMap(name => (name ?? '').toLowerCase().split(/\s+/)).map(w => w.replace(/[^\p{L}\p{N}-]/gu, '')).filter(Boolean))

  const started = Date.now()
  const dir = await mkdtemp(path.join(tmpdir(), 'signature-'))
  try {
    // Every still of the film, back to front, with the time it is on screen. They are drawn stretch
    // by stretch below: all of them in one pass took more memory than the function has (31/12/2026,
    // a film of 15 s killed in production).
    const layers: Layer[] = []
    const cuts: number[] = []
    const add = async (png: Buffer) => {
      const file = path.join(dir, `${layers.length}.png`)
      await writeFile(file, png)
      return file
    }
    /** Lays a still from `start` to `end`, at a place that may move with the time `t`. */
    const lay = async (image: Buffer, start: number, end: number, x: string, y: string, fadeIn = TEXT_FADE, fadeOut = TEXT_FADE) => {
      const frames = Math.max(2, Math.round((end - start) * FPS))
      layers.push({ file: await add(image), start, end: start + frames / FPS, x, y, chain: [
        `format=rgba,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p`, `loop=loop=${frames - 1}:size=1:start=0`, `setpts=N/${FPS}/TB`,
        ...(fadeIn ? [`fade=t=in:st=0:d=${n(fadeIn)}:alpha=1`] : []), ...(fadeOut ? [`fade=t=out:st=${n(frames / FPS - fadeOut)}:d=${n(fadeOut)}:alpha=1`] : []), `setpts=PTS+${n(start)}/TB`,
      ].join(',') })
    }
    /** Words rise into place. */
    const rise = (y: number, start: number) => `${n(y)}+22*pow(1-clip((t-${n(start)})/0.55,0,1),3)`

    /** A take on screen; `soft` dissolves it into the one before. */
    const film_ = async (plate: Plate, from: Window, to: Window, start: number, end: number, soft: boolean, shaded: boolean) => {
      const frames = Math.max(2, Math.round((end - start) * FPS))
      // The camera speaks in fractions of the frame; the plate may be wider.
      const on = (w: Window): Window => ({ x: (plate.left + w.x * frame.width) / plate.width, y: w.y, width: (w.width * frame.width) / plate.width, height: w.height })
      const window = { y: (from.y + to.y) / 2, height: (from.height + to.height) / 2 }
      const image = shaded ? await sharp(plate.image).composite([{ input: shade(format, plate, window) }]).removeAlpha().png({ compressionLevel: 1 }).toBuffer() : plate.image
      const prepared = await prepareShot({ ...plate, image }, frame, { from: on(from), to: on(to), fills: true })
      const file = await add(prepared.png)
      const chain = [
        'format=rgb24,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', `loop=loop=${frames - 1}:size=1:start=0`, `setpts=N/${FPS}/TB`,
        cameraFilter(prepared, frame, frames),
      ].join(',')
      const later = `setpts=PTS+${n(start)}/TB`
      // Only the dissolve is blended: the rest of the take, opaque, is laid at a fraction of the cost.
      const blended = soft ? Math.min(frames, Math.ceil(DISSOLVE * FPS)) : 0
      if (blended) layers.push({ file, start, end: start + blended / FPS, x: '0', y: '0', chain: `${chain},trim=end_frame=${blended},format=yuva420p,fade=t=in:st=0:d=${DISSOLVE}:alpha=1,${later}` })
      if (frames > blended) layers.push({ file, start: start + blended / FPS, end: start + frames / FPS, x: '0', y: '0', chain: `${chain},${blended ? `trim=start_frame=${blended},` : ''}${later}` })
      // A stretch begins once the take covers the frame: the one before is no longer needed.
      if (start > 0) cuts.push(start + blended / FPS)
    }

    const words: (() => Promise<void>)[] = []
    let hero: { plate: Plate; middle: number } | null = null
    let cover: Buffer | null = null
    for (const [i, shot] of timeline.shots.entries()) {
      const picture = request.pictures[i]
      const read = await readPicture(picture.image)
      const interior = picture.scene.kind === 'interior'
      const plate = await drawPlate(read, picture.box, format)
      signal?.throwIfAborted()
      if (request.cover?.index === i) {
        const own = request.cover.picture
        cover = await drawCover(face, own ? await drawPlate(await readPicture(own.image), own.box, format) : plate, request.cover, request.brand ?? null, format)
      }
      const ink = ON_DARK
      const at = settings[i].point ? pointInFrame(settings[i].point!, plate.place, format) : null
      const start = i === 0 ? 0 : shot.start - DISSOLVE / 2
      const end = i < timeline.shots.length - 1 || timeline.card !== null ? shot.end + DISSOLVE / 2 : timeline.seconds
      const seen = picture.box ? pointInFrame({ x: (picture.box.x0 + picture.box.x1) / 2, y: (picture.box.y0 + picture.box.y1) / 2 }, plate.place, format) : null
      const middle = interior || !seen ? { x: 0.5, y: 0.45 } : { x: Math.min(0.75, Math.max(0.25, seen.x)), y: seen.y }
      if (!hero && !interior) hero = { plate, middle: middle.x }
      const takes = takesOf(settings[i], i, at, middle, start, end, sweepOf(plate.place, picture.box, format, end - start))
      for (const [k, take] of takes.entries()) await film_(plate, take.from, take.to, take.start, take.end, i > 0 && k === 0, request.captions !== false || (i === 0 && !!request.car))

      // The note follows its detail as the camera moves.
      if (at && settings[i].note) {
        const take = takes[0]
        const scale = format === 'square' ? 0.85 : 1
        const screen = (w: Window, p: Point) => ({ x: (p.x - w.x) / w.width * frame.width, y: (p.y - w.y) / w.height * frame.height })
        const now = screen(take.from, at)
        const carTop = picture.box && !take.close ? plate.place.y + picture.box.y0 * plate.place.height : now.y - 190
        const carBottom = picture.box && !take.close ? plate.place.y + picture.box.y1 * plate.place.height : now.y + 190
        // Up from the detail, or down when it is low on the car and the words leave it the room.
        const below = layout.text.y - now.y - 110
        const up = take.close || at.y <= layout.car.y + 0.02 || below < 60
        const reach = Math.max(70, up ? (at.y <= layout.car.y + 0.02 ? now.y - carTop + 24 : 150) : Math.min(carBottom - now.y + 14, below))
        const toLeft = now.x > frame.width * 0.5
        const note = await drawNote(face, settings[i].note, up, reach, toLeft, scale)
        const [noteStart, noteEnd] = [take.start + (i === 0 ? 0.9 : 0.6), take.end - 0.05]
        const e = easing(take.start, take.end - take.start)
        const along = (a: number, b: number) => `(${n(a)}+${n(b - a)}*${e})`
        const x = `(${n(at.x)}-${along(take.from.x, take.to.x)})/${along(take.from.width, take.to.width)}*${frame.width}-${n(note.dot.x)}`
        const y = `(${n(at.y)}-${along(take.from.y, take.to.y)})/${along(take.from.height, take.to.height)}*${frame.height}-${n(note.dot.y)}`
        if (noteEnd - noteStart > 0.9) words.push(() => lay(note.png, noteStart, noteEnd, x, y, 0.25, 0.2))
      }

      const captions: { screen: RenderedVideo['timeline']['screens'][number]; drawn: Drawn }[] = []
      for (const screen of request.captions === false ? [] : timeline.screens.filter(s => s.line === i)) {
        const caption = await drawCaption(face, screen.text, names, layout, ink)
        if (caption) captions.push({ screen, drawn: caption })
      }
      // Where the car comes lowest while the camera moves: a render may stand lower than its layout.
      const foot = interior || !picture.box ? 0 : Math.max(...takes.filter(t => !t.close).flatMap(t => [t.from, t.to]).map(w => ((plate.place.y + picture.box!.y1 * plate.place.height) / frame.height - w.y) / w.height * frame.height), 0)
      /** The top of a block of words: under the car when it can be, never under the apps' buttons. */
      const clear = (wanted: number, tall: number) => Math.max(wanted, Math.min(foot + 16, wanted + 120, LOWEST[format] - tall))
      const deepest = captions.length ? Math.max(...captions.map(c => c.drawn.height)) : 0
      let top = clear(layout.text.y, deepest)
      if (i === 0 && request.car) {
        const opening = await drawOpening(face, request.car, layout, ink)
        // The name and a sentence of two lines go up together rather than touch the foot of the frame.
        const under = layout.size * 0.55
        const tall = opening.height + (captions.length ? under + deepest : 0)
        top = clear(layout.text.y - Math.max(0, tall - layout.text.height), tall)
        const at = top
        words.push(() => lay(opening.png, start, end - 0.1, String(layout.text.x), rise(at, 0), 0.01))
        top += opening.height + under
      }
      const line = top
      for (const { screen, drawn } of captions) words.push(() => lay(drawn.png, screen.start, screen.end, String(layout.text.x), rise(line, screen.start), screen.start ? TEXT_FADE : 0.01))
    }
    if (timeline.card !== null && sheet) {
      const drawing = await drawSheet(face, sheet, request.brand ?? null, format)
      if (hero) {
        const { plate, middle } = hero
        const near = SHEET_ZOOM[format]
        await film_(plate, sheetWindow(near, middle, format), sheetWindow(near * (format === 'vertical' ? 1.03 : 1.05), middle, format), timeline.card - DISSOLVE / 2, timeline.seconds, true, false)
      }
      words.push(() => lay(drawing.png, timeline.card! - DISSOLVE / 2, timeline.seconds, '0', '0', DISSOLVE, 0))
    }
    for (const word of words) await word()

    const drawnMs = Date.now() - started
    const total = Math.round(timeline.seconds * FPS)
    const edges = [...new Set([0, ...cuts.map(cut => Math.ceil(cut * FPS - 1e-6)).filter(f => f > 0 && f < total - 1), total])].sort((a, b) => a - b)
    const parts: string[] = []
    for (let k = 0; k + 1 < edges.length; k++) {
      signal?.throwIfAborted()
      const part = path.join(dir, `part${k}.mp4`)
      const closing = !sheet && k + 2 === edges.length ? `fade=t=out:st=${n(timeline.seconds - 0.5)}:d=0.5:c=0x${INK.slice(1)},` : ''
      await drawStretch(layers, frame, edges[k], edges[k + 1], closing, part, signal)
      parts.push(part)
    }
    const partsMs = Date.now() - started - drawnMs
    const list = path.join(dir, 'parts.txt')
    await writeFile(list, parts.map(part => `file '${part}'`).join('\n'))
    const filters: string[] = []
    const { args, label } = await soundOf(request, timeline, 1, filters, dir, signal)
    const output = path.join(dir, 'video.mp4')
    await runFfmpeg([
      '-f', 'concat', '-safe', '0', '-i', list, ...args, ...(filters.length ? ['-filter_complex', filters.join(';')] : []), '-map', '0:v', '-c:v', 'copy',
      ...(label ? ['-map', label, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000'] : []), '-t', n(timeline.seconds), '-movflags', '+faststart', output,
    ], signal)
    // Where the time goes: a film took four times longer online than on the same bench (31/12/2026).
    console.info('[presentation-video] film', JSON.stringify({ format, seconds: timeline.seconds, parts: parts.length, drawnMs, partsMs, soundMs: Date.now() - started - drawnMs - partsMs, cores: availableParallelism(), freeMb: Math.round(freemem() / 1e6) }))
    const still = path.join(dir, 'poster.png')
    if (!cover) await runFfmpeg(['-ss', '0.8', '-i', output, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', still], signal)
    const poster = await sharp(cover ?? still).jpeg({ quality: 88 }).toBuffer()
    return { video: await readFile(output), poster, ...frame, timeline }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** The cover: the car in its decor, a title of two lines at most, the price, the dealer's logo. */
async function drawCover(face: opentype.Font, plate: Plate, cover: NonNullable<SignatureRequest['cover']>, brand: Brand | null, format: VideoRequest['format']): Promise<Buffer> {
  const frame = VIDEO_FORMATS[format]
  const { text, headline: large } = SIGNATURE_LAYOUTS[format]
  const ink = ON_DARK
  const words = drawable(face, cover.title).toLocaleUpperCase().split(/\s+/).filter(Boolean)
  const widthOf = (line: string[]) => face.getAdvanceWidth(line.join(' '), 100)
  // One line when it holds large, else cut in two where the halves are the most even.
  let lines = words.length ? [words] : []
  if (words.length > 1 && (widthOf(words) * large * 0.7) / 100 > text.width) {
    const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1), words.slice(i + 1)])
    lines = cuts.reduce((best, cut) => (Math.max(...cut.map(widthOf)) < Math.max(...best.map(widthOf)) ? cut : best))
  }
  const size = Math.min(large * (lines.length > 1 ? 0.8 : 1), ...lines.map(l => (100 * text.width) / widthOf(l)))
  const parts = lines.map((l, i) => `<path d="${face.getPath(l.join(' '), text.x, text.y + size * (0.74 + i * 0.92), size).toPathData(2)}" fill="${ink.main}"/>`)
  const under = text.y + size * 0.92 * lines.length + size * 0.1
  if (cover.price) parts.push(headline(face, drawable(face, cover.price), large * 0.62, text.width * 0.7, text.x, under, ink.accent).svg)
  const layers: { input: Buffer; left: number; top: number }[] = [{ input: shade(format), left: 0, top: 0 }, { input: svgOf(frame.width, frame.height, parts.join('')), left: 0, top: 0 }]
  const logo = brand?.logo ? await drawLogo(brand.logo, { width: 260, height: 100 }) : null
  if (logo) layers.push({ input: logo.png, left: text.x, top: format === 'vertical' ? 262 : format === 'square' ? 44 : 80 })
  return sharp(await inFrame(plate, format).png({ compressionLevel: 1 }).toBuffer()).composite(layers).png({ compressionLevel: 1 }).toBuffer()
}

/** The music, lower while the voice speaks, and the voice: the report's own mix (render.server.ts). */
async function soundOf(request: SignatureRequest, timeline: RenderedVideo['timeline'], first: number, filters: string[], dir: string, signal?: AbortSignal): Promise<{ args: string[]; label: string | null }> {
  const args: string[] = []
  const labels: string[] = []
  const said = request.voice && timeline.voice.length ? timeline.voice : null
  if (request.music) {
    const last = said?.[said.length - 1]
    const under = said && last
      ? `,volume=eval=frame:volume='1-${n(1 - MUSIC_UNDER)}*min(clip((t-${n(said[0].at - 0.5)})/0.4,0,1),clip((${n(last.at + last.to - last.from + 0.9)}-t)/0.7,0,1))'` : ''
    filters.push(`[${first}:a]atrim=0:${n(timeline.seconds)}${request.musicLevel ? `,volume=${n(request.musicLevel)}` : ''}${under},afade=t=in:d=0.02,afade=t=out:st=${n(Math.max(0, timeline.seconds - MUSIC_FADE))}:d=${MUSIC_FADE}[music]`)
    // Looped: a film of a minute outlasts the piece.
    args.push('-stream_loop', '-1', '-i', request.musicFile ? path.join(path.dirname(MUSIC), request.musicFile) : MUSIC)
    labels.push('[music]')
  }
  if (said) {
    const file = await voiceTrack(request.voice!, timeline, dir, signal)
    filters.push(`[${first + labels.length}:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${n(timeline.seconds)}[voice]`)
    args.push('-f', 's16le', '-ar', String(request.voice!.rate), '-ac', '1', '-i', file)
    labels.push('[voice]')
  }
  if (labels.length === 2) filters.push(`${labels.join('')}amix=inputs=2:duration=first,volume=2,alimiter=limit=0.9:level=disabled[sound]`)
  return { args, label: labels.length === 2 ? '[sound]' : labels[0] ?? null }
}
