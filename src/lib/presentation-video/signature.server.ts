import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type * as opentype from 'opentype.js'
import sharp from 'sharp'
import { buildTimeline, DISSOLVE, FPS, VIDEO_FORMATS, type Limits, type Rect, type Window } from './plan'
import {
  corners, CREAM, drawable, drawLogo, INK, lineWidth, loadFont, measurer, MUSIC, MUSIC_FADE, MUSIC_UNDER, prepareShot, runFfmpeg, runsOf, SAND, spacedPath, voiceTrack, wrapRuns,
  type Brand, type RenderedVideo, type VideoRequest,
} from './render.server'
import { NO_SETTINGS, placePicture, pointInFrame, SHEET_SECONDS, SIGNATURE_LAYOUTS, takesOf, type Point, type Sheet, type ShotSettings, type SignatureLayout } from './signature'

// Draws the « signature » film (signature.ts says what the camera does). Like the report
// (render.server.ts), it is ffmpeg over the dealer's own pictures: no video model, so the car is the
// one photographed on every image. What is made up around the picture is only its own edges, carried
// on and blurred until they melt into one plain colour.

export interface SignatureRequest extends Omit<VideoRequest, 'camera'> {
  /** One per picture. */
  settings?: readonly ShotSettings[]
  sheet?: Sheet | null
  /** The car, for the opening: « Nissan », « X-Trail », « 2025 ». */
  car?: { make: string; model: string; year: number } | null
  /** Sentences written on screen; without it they are only said. */
  captions?: boolean
  /** The length asked for; 20 to 35 seconds otherwise. */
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
const SMALL = 8

type Rgb = [number, number, number]
const hex = ([r, g, b]: Rgb) => `rgb(${r},${g},${b})`
const luminance = ([r, g, b]: Rgb) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255

interface Plate { image: Buffer; place: Rect; light: boolean; floor: string }

/** A picture as every drawing here expects it: upright, bounded, in plain colours. */
async function readPicture(file: Buffer): Promise<{ image: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(file).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').removeAlpha().png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true })
  return { image: data, width: info.width, height: info.height }
}

/** The colour a side of the picture melts into: its edge's own, pushed towards ink when it is dark. */
async function edgeColour(image: Buffer, region: { left: number; top: number; width: number; height: number }): Promise<Rgb> {
  const { data } = await sharp(image).extract(region).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return [data[0], data[1], data[2]]
}

/**
 * The picture laid in the whole frame. Outside, its edges are carried on: stretched, blurred, then
 * faded to one colour, and the picture's own rim is feathered into them, short of the car. Inside, a
 * picture that does not cover the frame lies over its own blurred, darkened enlargement.
 */
async function drawPlate(picture: { image: Buffer; width: number; height: number }, box: VideoRequest['pictures'][number]['box'], interior: boolean, format: VideoRequest['format']): Promise<Plate> {
  const frame = VIDEO_FORMATS[format]
  if (interior) {
    // As large as keeps two thirds of the picture, centred where the car would be.
    const cover = Math.max(frame.width / picture.width, frame.height / picture.height)
    const contain = Math.min(frame.width / picture.width, frame.height / picture.height)
    const scale = Math.min(cover, contain * 1.5)
    const [width, height] = [Math.round(picture.width * scale), Math.round(picture.height * scale)]
    const covers = height >= frame.height && width >= frame.width
    const x = Math.round((frame.width - width) / 2)
    const y = Math.round(covers ? (frame.height - height) / 2 : Math.min(0.42 * frame.height, frame.height / 2) - height / 2)
    const scaled = await sharp(picture.image).resize(width, height, { fit: 'fill' }).png({ compressionLevel: 1 }).toBuffer()
    const crop = { left: Math.max(0, -x), top: Math.max(0, -y), width: Math.min(width, frame.width), height: Math.min(height, frame.height - Math.max(0, y)) }
    const inner = await sharp(scaled).extract(crop).png({ compressionLevel: 1 }).toBuffer()
    const feathered = covers ? inner : await feather(inner, crop.width, crop.height, { left: x > 0 ? 80 : 0, right: x > 0 ? 80 : 0, top: y > 0 ? 80 : 0, bottom: 80 })
    const back = await sharp(picture.image).resize(Math.round(frame.width / SMALL), Math.round(frame.height / SMALL), { fit: 'cover' }).blur(9).modulate({ brightness: 0.4 }).png().toBuffer()
    const image = await sharp(await sharp(back).resize(frame.width, frame.height, { fit: 'fill' }).png({ compressionLevel: 1 }).toBuffer())
      .composite([{ input: feathered, left: Math.max(0, x), top: Math.max(0, y) }, { input: scrim(frame, format) }]).removeAlpha().png({ compressionLevel: 1 }).toBuffer()
    return { image, place: { x, y, width, height }, light: false, floor: INK }
  }

  const place = placePicture(picture, box, format)
  const [x, y, width, height] = [Math.round(place.x), Math.round(place.y), Math.round(place.width), Math.round(place.height)]
  const crop = { left: Math.max(0, -x), top: Math.max(0, -y), width: Math.min(frame.width, x + width) - Math.max(0, x), height: Math.min(frame.height, y + height) - Math.max(0, y) }
  const [left, top] = [Math.max(0, x), Math.max(0, y)]
  const room = { left, top, right: frame.width - left - crop.width, bottom: frame.height - top - crop.height }
  const scaled = await sharp(picture.image).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer()
  const inner = await sharp(scaled).extract(crop).png({ compressionLevel: 1 }).toBuffer()

  // The edges carried on, at an eighth of the size: a wide blur there costs nothing.
  const s = (v: number) => Math.max(0, Math.round(v / SMALL))
  const small = { width: Math.round(frame.width / SMALL), height: Math.round(frame.height / SMALL) }
  const core = { width: Math.max(1, small.width - s(room.left) - s(room.right)), height: Math.max(1, small.height - s(room.top) - s(room.bottom)) }
  const shrunk = await sharp(inner).resize(core.width, core.height, { fit: 'fill' }).png().toBuffer()
  const carried = await sharp(await sharp(shrunk).extend({ left: s(room.left), top: s(room.top), right: s(room.right), bottom: s(room.bottom), extendWith: 'copy' }).png().toBuffer()).blur(4).png().toBuffer()

  const strip = (side: 'top' | 'bottom' | 'left' | 'right') => {
    const depth = 12
    return edgeColour(inner, side === 'top' ? { left: 0, top: 0, width: crop.width, height: depth } : side === 'bottom' ? { left: 0, top: crop.height - depth, width: crop.width, height: depth }
      : side === 'left' ? { left: 0, top: 0, width: depth, height: crop.height } : { left: crop.width - depth, top: 0, width: depth, height: crop.height })
  }
  const floor = await strip('bottom')
  const light = luminance(floor) > 0.5
  // A dark room melts into ink; a light one stays the colour of its floor.
  const towards = (c: Rgb): Rgb => (light ? c : [Math.round(c[0] * 0.35 + 21 * 0.5), Math.round(c[1] * 0.35 + 23 * 0.5), Math.round(c[2] * 0.35 + 26 * 0.5)])
  // The rim melts into what carries it on, short of the car.
  const b = box ?? { x0: 0.06, y0: 0.08, x1: 0.94, y1: 0.92 }
  const rim = (gap: number, size: number) => Math.round(Math.min(size * 0.3, Math.max(0, gap * size) * 0.92))
  const soft = {
    left: room.left ? rim(b.x0, width) : 0, right: room.right ? rim(1 - b.x1, width) : 0,
    top: room.top ? rim(b.y0, height) : 0, bottom: room.bottom ? rim(1 - b.y1, height) : 0,
  }
  const melts: string[] = []
  // Nothing at the rim's inner edge, over half once past it: no line where it starts.
  const half = (rect: Rect, over: number) => Math.max(0.12, over / Math.max(1, rect.width < frame.width ? rect.width : rect.height))
  const melt = (id: string, colour: Rgb, rect: Rect, dir: string, over: number) => melts.push(
    `<linearGradient id="${id}" ${dir}><stop offset="0" stop-color="${hex(colour)}" stop-opacity="0"/><stop offset="${n(half(rect, over))}" stop-color="${hex(colour)}" stop-opacity=".6"/><stop offset="${n(Math.min(0.95, half(rect, over) * 1.9 + 0.1))}" stop-color="${hex(colour)}" stop-opacity=".97"/><stop offset="1" stop-color="${hex(colour)}"/></linearGradient>`
    + `<rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" fill="url(#${id})"/>`)
  if (room.left) melt('l', towards(await strip('left')), { x: 0, y: 0, width: room.left + soft.left, height: frame.height }, 'x1="1" x2="0" y1="0" y2="0"', soft.left)
  if (room.right) melt('r', towards(await strip('right')), { x: frame.width - room.right - soft.right, y: 0, width: room.right + soft.right, height: frame.height }, 'x1="0" x2="1" y1="0" y2="0"', soft.right)
  if (room.top) melt('t', towards(light ? await strip('top') : [16, 18, 21]), { x: 0, y: 0, width: frame.width, height: room.top + soft.top }, 'x1="0" x2="0" y1="1" y2="0"', soft.top)
  if (room.bottom) melt('b', towards(floor), { x: 0, y: frame.height - room.bottom - soft.bottom, width: frame.width, height: room.bottom + soft.bottom }, 'x1="0" x2="0" y1="0" y2="1"', soft.bottom)
  const melting = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}">${melts.join('')}</svg>`)

  const ground = await sharp(carried).resize(frame.width, frame.height, { fit: 'fill', kernel: 'cubic' }).png({ compressionLevel: 1 }).toBuffer()
  const laid = await sharp(ground).composite([{ input: melting }, { input: await feather(inner, crop.width, crop.height, soft), left, top }]).png({ compressionLevel: 1 }).toBuffer()
  const image = await grain(laid, frame)
  return { image, place: { x: place.x, y: place.y, width: place.width, height: place.height }, light, floor: light ? hex(floor) : INK }
}

/** A grain too fine to be seen, which keeps a dark gradient from showing as bands once encoded. */
async function grain(image: Buffer, frame: { width: number; height: number }): Promise<Buffer> {
  const data = await sharp(image).removeAlpha().raw().toBuffer()
  let seed = 1
  for (let i = 0; i < data.length; i += 3) {
    seed = (seed * 48271) % 2147483647
    const d = (seed % 5) - 2
    for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, data[i + c] + d))
  }
  return sharp(data, { raw: { ...frame, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer()
}

/** One plain colour where the words go, for a picture that fills the frame: ink, or a light room's floor. */
function scrim(frame: { width: number; height: number }, format: VideoRequest['format'], colour: string = INK): Buffer {
  const side = format === 'landscape'
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}"><linearGradient id="g" ${side ? 'x1="1" x2="0" y1="0" y2="0"' : 'x1="0" x2="0" y1="0" y2="1"'}><stop offset=".4" stop-color="${colour}" stop-opacity="0"/><stop offset=".66" stop-color="${colour}" stop-opacity=".82"/><stop offset="1" stop-color="${colour}" stop-opacity=".96"/></linearGradient><rect width="100%" height="100%" fill="url(#g)"/></svg>`)
}

/** The picture with its rims fading out over so many pixels. */
async function feather(image: Buffer, width: number, height: number, soft: { left: number; right: number; top: number; bottom: number }): Promise<Buffer> {
  const mask = Buffer.alloc(width * height)
  const curve = (d: number, over: number) => { const t = over ? Math.min(1, d / over) : 1; return t * t * (3 - 2 * t) }
  const across = Array.from({ length: width }, (_, i) => curve(i + 0.5, soft.left) * curve(width - i - 0.5, soft.right))
  for (let j = 0; j < height; j++) {
    const down = curve(j + 0.5, soft.top) * curve(height - j - 0.5, soft.bottom) * 255
    for (let i = 0; i < width; i++) mask[j * width + i] = Math.round(down * across[i])
  }
  // `image` has no alpha: `removeAlpha` here would run after the join, and drop the mask.
  return sharp(image).joinChannel(mask, { raw: { width, height, channels: 1 } }).png({ compressionLevel: 1 }).toBuffer()
}

// ── Words ───────────────────────────────────────────────────────────────────

interface Drawn { png: Buffer; width: number; height: number }
interface Ink { main: string; accent: string }
const ON_DARK: Ink = { main: CREAM, accent: SAND }
const ON_LIGHT: Ink = { main: INK, accent: '#7A4505' }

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
async function drawSheet(face: opentype.Font, sheet: Sheet, brand: Brand | null, format: VideoRequest['format']): Promise<Drawn & { down: number }> {
  const frame = VIDEO_FORMATS[format]
  const side = format === 'landscape'
  const area = format === 'vertical' ? { x: 64, y: 800, width: 850, bottom: 1440 } : side ? { x: 96, y: 150, width: 740, bottom: 940 } : { x: 56, y: 470, width: 968, bottom: 1030 }
  const unit = format === 'square' ? 0.8 : 1
  const parts: string[] = []
  // A short sheet comes down, and the car with it (sheetCar): no empty half screen under one line.
  const tall = 100 * unit + sheet.rows.length * 68 * unit + (sheet.price || sheet.contact || brand ? 160 * unit : 30 * unit)
  const down = side ? 0 : Math.round(Math.min(sheetLift(format), Math.max(0, area.bottom - area.y - tall) / 2))
  area.y += down
  let y = area.y
  const title = headline(face, drawable(face, sheet.title).toLocaleUpperCase(), 92 * unit, area.width, area.x, y, CREAM)
  parts.push(title.svg)
  y += title.size * 0.8 + 26 * unit
  for (const row of sheet.rows) {
    const height = 68 * unit
    parts.push(`<line x1="${area.x}" x2="${area.x + area.width}" y1="${y}" y2="${y}" stroke="${CREAM}" stroke-opacity=".22" stroke-width="2"/>`)
    parts.push(kicker(face, drawable(face, row.label).toLocaleUpperCase(), 24 * unit, area.width * 0.32, area.x, y + 25 * unit, SAND))
    // A long value is made smaller, then cut at a word: never under the label.
    const max = area.width * 0.64
    let value = drawable(face, row.value)
    const least = 28 * unit
    while (face.getAdvanceWidth(value, least) > max && /[\s,;·]/.test(value)) value = value.replace(/[\s,;·]+[^\s,;·]*$/, '')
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
  const logo = brand?.logo ? await drawLogo(brand.logo, { width: Math.round((area.width - priceWidth) * 0.8), height: Math.round((sheet.contact ? 84 : 110) * unit) }) : null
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
    ? `<linearGradient id="v" x1="0" x2="1"><stop offset=".3" stop-color="${INK}" stop-opacity=".97"/><stop offset=".62" stop-color="${INK}" stop-opacity="0"/></linearGradient>`
    : `<linearGradient id="v" x1="0" x2="0" y1="0" y2="1"><stop offset="${n((area.y - 130 * unit) / frame.height - 0.1)}" stop-color="${INK}" stop-opacity="0"/><stop offset="${n((area.y - 30) / frame.height)}" stop-color="${INK}" stop-opacity=".97"/></linearGradient>`
  const png = await sharp(svgOf(frame.width, frame.height, `${veil}<rect width="100%" height="100%" fill="url(#v)"/>${parts.join('')}`)).composite(layers).png().toBuffer()
  return { png, width: frame.width, height: frame.height, down }
}

/** How far up the car goes to leave a full sheet its room. */
const sheetLift = (format: VideoRequest['format']) => Math.round(VIDEO_FORMATS[format].height * (format === 'vertical' ? 0.085 : 0.13))

// ── The film ────────────────────────────────────────────────────────────────

/** The share of a move done at `t` seconds of the film, as ffmpeg reads it (plan.ts, ease). */
const easing = (start: number, seconds: number) => `((1-cos(PI*clip((t-${n(start)})/${n(seconds)},0,1)))/2)`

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

  const dir = await mkdtemp(path.join(tmpdir(), 'signature-'))
  try {
    const inputs: string[] = []
    const filters: string[] = []
    const add = async (png: Buffer) => {
      const file = path.join(dir, `${inputs.length}.png`)
      await writeFile(file, png)
      return inputs.push(file) - 1
    }
    let film = 'ground'
    let layer = 0
    /** Lays a still from `start` to `end`, at a place that may move with the time `t`. */
    const lay = async (image: Buffer, start: number, end: number, x: string, y: string, fadeIn = TEXT_FADE, fadeOut = TEXT_FADE) => {
      const frames = Math.max(2, Math.round((end - start) * FPS))
      const label = `w${layer++}`
      filters.push([
        `[${await add(image)}:v]format=rgba,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p`, `loop=loop=${frames - 1}:size=1:start=0`, `setpts=N/${FPS}/TB`,
        ...(fadeIn ? [`fade=t=in:st=0:d=${n(fadeIn)}:alpha=1`] : []), ...(fadeOut ? [`fade=t=out:st=${n(frames / FPS - fadeOut)}:d=${n(fadeOut)}:alpha=1`] : []), `setpts=PTS+${n(start)}/TB`,
      ].join(',') + `[${label}]`)
      filters.push(`[${film}][${label}]overlay=x='${x}':y='${y}':eof_action=pass[${label}on]`)
      film = `${label}on`
    }
    /** Words rise into place. */
    const rise = (y: number, start: number) => `${n(y)}+22*pow(1-clip((t-${n(start)})/0.55,0,1),3)`
    filters.push(`color=c=0x${INK.slice(1)}:s=${frame.width}x${frame.height}:r=${FPS}:d=${n(timeline.seconds)},format=rgb24,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[ground]`)

    /** A take on screen; `soft` dissolves it into the one before. */
    let shots = 0
    const film_ = async (plate: Buffer, from: Window, to: Window, start: number, end: number, soft: boolean) => {
      const frames = Math.max(2, Math.round((end - start) * FPS))
      const prepared = await prepareShot({ image: plate, ...frame }, frame, { from, to, fills: true })
      const label = `s${shots++}`
      filters.push([
        `[${await add(prepared.png)}:v]format=rgb24,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`, `loop=loop=${frames - 1}:size=1:start=0`, `setpts=N/${FPS}/TB`,
        `perspective=${corners(prepared, frame, frames)}:interpolation=cubic:sense=source:eval=frame`, `crop=${frame.width}:${frame.height}:0:0`,
        ...(soft ? ['format=yuva420p', `fade=t=in:st=0:d=${DISSOLVE}:alpha=1`] : []), `setpts=PTS+${n(start)}/TB`,
      ].join(',') + `[${label}]`)
      filters.push(`[${film}][${label}]overlay=x=0:y=0:eof_action=pass[${label}on]`)
      film = `${label}on`
    }

    const words: (() => Promise<void>)[] = []
    let hero: Buffer | null = null
    let cover: Buffer | null = null
    for (const [i, shot] of timeline.shots.entries()) {
      const picture = request.pictures[i]
      const read = await readPicture(picture.image)
      const interior = picture.scene.kind === 'interior'
      const plate = await drawPlate(read, picture.box, interior, format)
      signal?.throwIfAborted()
      if (!hero && !interior) hero = plate.image
      if (request.cover?.index === i) {
        const own = request.cover.picture
        cover = await drawCover(face, own ? await drawPlate(await readPicture(own.image), own.box, false, format) : plate, request.cover, request.brand ?? null, format)
      }
      const ink = plate.light ? ON_LIGHT : ON_DARK
      const at = settings[i].point ? pointInFrame(settings[i].point!, plate.place, format) : null
      const start = i === 0 ? 0 : shot.start - DISSOLVE / 2
      const end = i < timeline.shots.length - 1 || timeline.card !== null ? shot.end + DISSOLVE / 2 : timeline.seconds
      const middle = interior ? { x: 0.5, y: 0.45 } : { x: layout.car.x, y: layout.car.y }
      const takes = takesOf(settings[i], i, at, middle, start, end)
      // The words over a close-up lie on the room's own ground.
      for (const take of takes) if (take.close && !interior) words.push(async () => lay(await sharp(scrim(frame, format, plate.floor)).png().toBuffer(), take.start, take.end, '0', '0', take === takes[0] && i > 0 ? DISSOLVE : 0, 0))
      for (const [k, take] of takes.entries()) await film_(plate.image, take.from, take.to, take.start, take.end, i > 0 && k === 0)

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
        const up = take.close || at.y <= layout.car.y + 0.02 || (format !== 'landscape' && below < 60)
        const reach = Math.max(70, up ? (at.y <= layout.car.y + 0.02 ? now.y - carTop + 24 : 150) : Math.min(carBottom - now.y + 14, format === 'landscape' ? Infinity : below))
        const toLeft = now.x > frame.width * (format === 'landscape' ? 0.7 : 0.5)
        const note = await drawNote(face, settings[i].note, up, reach, toLeft, scale)
        const [noteStart, noteEnd] = [take.start + (i === 0 ? 0.9 : 0.6), take.end - 0.05]
        const e = easing(take.start, take.end - take.start)
        const along = (a: number, b: number) => `(${n(a)}+${n(b - a)}*${e})`
        const x = `(${n(at.x)}-${along(take.from.x, take.to.x)})/${along(take.from.width, take.to.width)}*${frame.width}-${n(note.dot.x)}`
        const y = `(${n(at.y)}-${along(take.from.y, take.to.y)})/${along(take.from.height, take.to.height)}*${frame.height}-${n(note.dot.y)}`
        if (noteEnd - noteStart > 0.9) words.push(() => lay(note.png, noteStart, noteEnd, x, y, 0.25, 0.2))
      }

      let top = layout.text.y
      if (i === 0 && request.car) {
        const opening = await drawOpening(face, request.car, layout, ink)
        words.push(() => lay(opening.png, start, end - 0.1, String(layout.text.x), rise(layout.text.y, 0), 0.01))
        top += opening.height + layout.size * 0.55
      } else if (format === 'landscape') top += layout.kicker * 2.5
      for (const screenful of request.captions === false ? [] : timeline.screens.filter(s => s.line === i)) {
        const caption = await drawCaption(face, screenful.text, names, layout, ink)
        if (caption) words.push(() => lay(caption.png, screenful.start, screenful.end, String(layout.text.x), rise(top, screenful.start), screenful.start ? TEXT_FADE : 0.01))
      }
    }
    if (timeline.card !== null && sheet) {
      const drawing = await drawSheet(face, sheet, request.brand ?? null, format)
      if (hero) await film_(await sheetCar(hero, format, drawing.down), { x: 0, y: 0, width: 1, height: 1 }, { x: 0.02, y: 0.015, width: 0.96, height: 0.96 }, timeline.card - DISSOLVE / 2, timeline.seconds, true)
      words.push(() => lay(drawing.png, timeline.card! - DISSOLVE / 2, timeline.seconds, '0', '0', DISSOLVE, 0))
    } else words.push(async () => {
      filters.push(`[${film}]fade=t=out:st=${n(timeline.seconds - 0.5)}:d=0.5:c=0x${INK.slice(1)}[ending]`)
      film = 'ending'
    })
    for (const lay of words) await lay()

    const { args, label } = await soundOf(request, timeline, inputs.length, filters, dir, signal)
    const output = path.join(dir, 'video.mp4')
    await runFfmpeg([
      ...inputs.flatMap(file => ['-framerate', String(FPS), '-i', file]), ...args,
      '-filter_complex', filters.join(';'), '-map', `[${film}]`, ...(label ? ['-map', label, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000'] : []), '-t', n(timeline.seconds), '-r', String(FPS),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-x264-params', 'aq-mode=3', '-maxrate', '16M', '-bufsize', '32M', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', output,
    ], signal)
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
  const ink = plate.light ? ON_LIGHT : ON_DARK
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
  const layers: { input: Buffer; left: number; top: number }[] = [{ input: svgOf(frame.width, frame.height, parts.join('')), left: 0, top: 0 }]
  const logo = brand?.logo && !plate.light ? await drawLogo(brand.logo, { width: 260, height: 100 }) : null
  if (logo) layers.push({ input: logo.png, left: text.x, top: format === 'vertical' ? 262 : format === 'square' ? 44 : 80 })
  return sharp(plate.image).composite(layers).png({ compressionLevel: 1 }).toBuffer()
}

/** The opening picture again behind the sheet: higher up, or aside, to leave the sheet its room. */
async function sheetCar(plate: Buffer, format: VideoRequest['format'], down: number): Promise<Buffer> {
  const frame = VIDEO_FORMATS[format]
  if (format === 'landscape') return plate
  const up = sheetLift(format) - down
  return sharp({ create: { ...frame, channels: 3, background: INK } }).composite([{ input: await sharp(plate).extract({ left: 0, top: up, width: frame.width, height: frame.height - up }).toBuffer(), left: 0, top: 0 }]).png({ compressionLevel: 1 }).toBuffer()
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
