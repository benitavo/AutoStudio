import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import * as opentype from 'opentype.js'
import sharp from 'sharp'
import { buildTimeline, cameraMove, DISSOLVE, FPS, TEXT_LEAD, VIDEO_FORMATS, type Shot, type Timeline, type VideoFormat, type Window } from './plan'
import type { Voice } from './voice.server'

// Draws the presentation video (plan.ts says what goes in it) with ffmpeg, on our own server: a
// camera travelling over the dealer's renders. No video model is asked for the movement: it would
// have to invent the car between two photos, and the car must stay the one photographed.
//
// ffmpeg comes from npm (@ffmpeg-installer, 4.1): its checksum is in package-lock.json, and
// nothing is downloaded from elsewhere during the build. It predates `xfade`, hence the
// dissolves made of an alpha fade and an overlay.

export interface VideoRequest {
  photos: Buffer[]
  format: VideoFormat
  text?: string
  /** « Peugeot 308 · 2022 », above the text. */
  title?: string
  /** Our own piece (scripts/marketing/video_music.py), as long as the video. Otherwise it is silent. */
  music?: boolean
  /** The text read aloud (voice.server.ts), over the music. */
  voice?: Voice & { tempo: number }
}

const MUSIC = path.join(process.cwd(), 'src', 'lib', 'presentation-video', 'musique.m4a')
/** Seconds the music takes to fade out under the last shot. */
const MUSIC_FADE = 2.5
/** The music's level under the voice. */
const MUSIC_UNDER = 0.55

const INK = '#15171A'
const CREAM = '#F2EFE6'
const ACTION = '#F2A93B'

// ── Pictures ────────────────────────────────────────────────────────────────

const even = (n: number) => Math.ceil(n / 2) * 2

interface PreparedShot {
  png: Buffer
  width: number
  height: number
  /** The camera's rectangle in the picture's pixels, at both ends of the shot. */
  from: Window
  to: Window
}

/**
 * The part of a photo a shot travels over, at the size it is shown. Where the camera sees past the
 * photo, the decor is carried on: the photo's edge drawn out and strongly blurred, under a soft edge.
 */
async function prepareShot(photo: { image: Buffer; width: number; height: number }, frame: { width: number; height: number }, shot: Shot): Promise<PreparedShot> {
  const { from, to } = cameraMove(photo, frame, shot)
  // Full resolution at the closest point of the move.
  const scale = frame.width / (Math.min(from.width, to.width) * photo.width)
  const width = Math.round(photo.width * scale)
  const height = Math.round(photo.height * scale)
  const px = (w: Window): Window => ({ x: w.x * width, y: w.y * height, width: w.width * width, height: w.height * height })
  const [a, b] = [px(from), px(to)]

  const left = Math.floor(Math.min(a.x, b.x))
  const top = Math.floor(Math.min(a.y, b.y))
  // At least the frame itself: ffmpeg's `perspective` gives back a picture of the size it is given.
  const areaWidth = even(Math.max(frame.width, Math.ceil(Math.max(a.x + a.width, b.x + b.width)) - left))
  const areaHeight = even(Math.max(frame.height, Math.ceil(Math.max(a.y + a.height, b.y + b.height)) - top))
  const right = left + areaWidth - width
  const bottom = top + areaHeight - height

  const picture = sharp(photo.image).resize(width, height, { fit: 'fill' })
  const pad = { left: Math.max(0, -left), top: Math.max(0, -top), right: Math.max(0, right), bottom: Math.max(0, bottom) }
  const crop = { left: Math.max(0, left), top: Math.max(0, top), width: areaWidth, height: areaHeight }
  const shifted = (w: Window) => ({ ...w, x: w.x - left, y: w.y - top })
  const result = { width: areaWidth, height: areaHeight, from: shifted(a), to: shifted(b) }

  if (!pad.left && !pad.top && !pad.right && !pad.bottom) {
    return { ...result, png: await picture.extract(crop).png({ compressionLevel: 1 }).toBuffer() }
  }

  // The surround is drawn at an eighth of its size: it only holds blurred colours.
  const small = 8
  const smallPad = { left: Math.ceil(pad.left / small), top: Math.ceil(pad.top / small), right: Math.ceil(pad.right / small), bottom: Math.ceil(pad.bottom / small) }
  const drawnOut = await sharp(photo.image).resize(Math.ceil(width / small), Math.ceil(height / small), { fit: 'fill' })
    .extend({ ...smallPad, extendWith: 'copy' }).png().toBuffer()
  const surround = await sharp(await sharp(drawnOut).blur(20).png().toBuffer())
    .resize(width + pad.left + pad.right, height + pad.top + pad.bottom, { fit: 'fill' }).png({ compressionLevel: 1 }).toBuffer()

  const soft = Math.round(Math.min(width, height) * 0.1)
  const edge = (on: boolean, id: string, x1: number, y1: number, x2: number, y2: number, box: string) => on
    ? `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><rect ${box} fill="url(#${id})"/>`
    : ''
  const shade = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    ${edge(!!pad.left, 'l', 0, 0, 1, 0, `width="${soft}" height="${height}"`)}
    ${edge(!!pad.right, 'r', 1, 0, 0, 0, `x="${width - soft}" width="${soft}" height="${height}"`)}
    ${edge(!!pad.top, 't', 0, 0, 0, 1, `width="${width}" height="${soft}"`)}
    ${edge(!!pad.bottom, 'b', 0, 1, 0, 0, `y="${height - soft}" width="${width}" height="${soft}"`)}
  </svg>`
  const softened = await picture.ensureAlpha().composite([{ input: Buffer.from(shade), blend: 'dest-out' }]).png({ compressionLevel: 1 }).toBuffer()
  const joined = await sharp(surround).composite([{ input: softened, left: pad.left, top: pad.top }]).png({ compressionLevel: 1 }).toBuffer()
  return { ...result, png: await sharp(joined).extract(crop).removeAlpha().png({ compressionLevel: 1 }).toBuffer() }
}

// ── Text ────────────────────────────────────────────────────────────────────

// Drawn as outlines from the site's own title face (Archivo condensed, src/lib/fonts.ts, here as a
// static TTF): a server function has no system fonts, and a missing one shows as empty boxes.
let font: Promise<opentype.Font> | null = null
function loadFont(): Promise<opentype.Font> {
  font ??= readFile(path.join(process.cwd(), 'src', 'lib', 'presentation-video', 'archivo-75-bold.ttf'))
    .then(file => opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer))
  font.catch(() => { font = null })
  return font
}

/** Characters the face does not draw (emojis, other alphabets) are left out, not shown as boxes. */
function drawable(face: opentype.Font, text: string): string {
  return [...text.normalize('NFC').replace(/[\u00a0\u202f]/g, ' ')].filter(c => c === ' ' || face.charToGlyphIndex(c) > 0).join('').replace(/ +/g, ' ').trim()
}

interface Plate { png: Buffer; width: number; height: number }

async function drawPlate(face: opentype.Font, text: string, style: { size: number; ink: string; plate: string; maxWidth: number; pad: number }): Promise<Plate | null> {
  const { size, pad } = style
  const measure = (s: string) => face.getAdvanceWidth(s, size)
  const words = drawable(face, text).split(' ').filter(Boolean)
  if (!words.length) return null
  // Balanced lines: as few as fit, then the narrowest width that keeps that number.
  const wrap = (limit: number) => words.reduce<string[]>((lines, word) => {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && measure(joined) <= limit) lines[lines.length - 1] = joined
    else lines.push(word)
    return lines
  }, [])
  const room = style.maxWidth - 2 * pad
  const widest = Math.max(...words.map(measure))
  // A word wider than the video (typed by hand): the whole plate is drawn smaller.
  if (widest > room) return drawPlate(face, text, { ...style, size: Math.floor(size * (room / widest)) - 1 })
  let limit = room
  const count = wrap(room).length
  while (limit > widest && wrap(limit - size / 4).length === count) limit -= size / 4
  const lines = wrap(limit)

  const leading = Math.round(size * 1.14)
  const width = even(Math.max(...lines.map(measure)) + 2 * pad)
  const height = even(lines.length * leading + 1.3 * pad)
  const paths = lines.map((line, i) => face.getPath(line, pad, 0.65 * pad + size * 0.9 + i * leading, size).toPathData(1))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="4" fill="${style.plate}"/><path d="${paths.join('')}" fill="${style.ink}"/></svg>`
  return { png: await sharp(Buffer.from(svg)).png().toBuffer(), width, height }
}

// ── The film ────────────────────────────────────────────────────────────────

const n = (v: number) => v.toFixed(4)

/** The camera's move as an expression of the frame number, for one corner of the picture. */
function corners({ from, to, width, height }: PreparedShot, frame: { width: number; height: number }, frames: number): string {
  const move = (a: number, b: number) => `${n(a)}+${n(b - a)}*on/${frames}`
  // `perspective` maps the four corners of the whole picture. The camera's rectangle has to land on
  // its top left part, the size of the video, which is then cropped.
  const x = [from.x, to.x] as const
  const y = [from.y, to.y] as const
  const w = [from.width * width / frame.width, to.width * width / frame.width] as const
  const h = [from.height * height / frame.height, to.height * height / frame.height] as const
  const left = move(x[0], x[1])
  const right = move(x[0] + w[0], x[1] + w[1])
  const top = move(y[0], y[1])
  const bottom = move(y[0] + h[0], y[1] + h[1])
  return `x0=${left}:y0=${top}:x1=${right}:y1=${top}:x2=${left}:y2=${bottom}:x3=${right}:y3=${bottom}`
}

function runFfmpeg(args: string[], signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg.path, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { signal, stdio: ['ignore', 'ignore', 'pipe'] })
    let errors = ''
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-2000) })
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}: ${errors.trim()}`)))
  })
}

export interface RenderedVideo { video: Buffer; poster: Buffer; width: number; height: number; timeline: Timeline }

export async function renderPresentationVideo(request: VideoRequest, signal?: AbortSignal): Promise<RenderedVideo> {
  const frame = VIDEO_FORMATS[request.format]
  const text = request.text?.trim() ?? ''
  const timeline = buildTimeline(request.photos.length, text, request.voice)

  // Upright, in sRGB, and measured once per photo.
  const photos = await Promise.all(request.photos.map(async photo => {
    const { data, info } = await sharp(photo).rotate().toColourspace('srgb').removeAlpha().png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true })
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

    // One at a time: the pictures are large and the server has one processor.
    // The shots are laid on a plain track as long as the video: `overlay` ends with its first input.
    filters.push(`color=c=black:s=${frame.width}x${frame.height}:r=${FPS}:d=${n(timeline.seconds)},format=yuv420p[ground]`)
    let film = 'ground'
    for (const [i, shot] of timeline.shots.entries()) {
      const prepared = await prepareShot(photos[shot.photo], frame, shot)
      signal?.throwIfAborted()
      const frames = Math.round(shot.duration * FPS)
      const input = await addInput(prepared.png)
      filters.push([
        `[${input}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`,
        `loop=loop=${frames - 1}:size=1:start=0`,
        `setpts=N/${FPS}/TB`,
        `perspective=${corners(prepared, frame, frames)}:interpolation=linear:sense=source:eval=frame`,
        `crop=${frame.width}:${frame.height}:0:0`,
        ...(i > 0 ? ['format=yuva420p', `fade=t=in:st=0:d=${DISSOLVE}:alpha=1`, `setpts=PTS+${n(shot.start)}/TB`] : []),
      ].join(',') + `[shot${i}]`)
      filters.push(`[${film}][shot${i}]overlay=eof_action=pass[film${i}]`)
      film = `film${i}`
    }

    if (timeline.screens.length) {
      const face = await loadFont()
      const short = Math.min(frame.width, frame.height)
      const margin = Math.round(short * 0.06)
      const maxWidth = frame.width - 2 * margin
      // Above the buttons and the caption Instagram and TikTok lay over a vertical video.
      const floor = request.format === 'vertical' ? Math.round(frame.height * 0.79) : frame.height - margin
      const first = timeline.screens[0].start
      const last = timeline.screens[timeline.screens.length - 1].end
      const size = Math.round(short * (request.format === 'landscape' ? 0.058 : 0.064))
      const show = async (plate: Plate, y: number, start: number, end: number, name: string) => {
        const input = await addInput(plate.png)
        const frames = Math.max(2, Math.round((end - start) * FPS))
        const seconds = frames / FPS
        filters.push(`[${input}:v]format=yuva420p,loop=loop=${frames - 1}:size=1:start=0,setpts=N/${FPS}/TB,fade=t=in:st=0:d=0.2:alpha=1,fade=t=out:st=${n(seconds - 0.2)}:d=0.2:alpha=1,setpts=PTS+${n(start)}/TB[${name}in]`)
        filters.push(`[${film}][${name}in]overlay=x=${margin}:y=${y}:eof_action=pass[${name}]`)
        film = name
      }

      const plates = await Promise.all(timeline.screens.map(s => drawPlate(face, s.text, { size, ink: CREAM, plate: INK, maxWidth, pad: Math.round(size * 0.42) })))
      const tallest = Math.max(0, ...plates.map(p => p?.height ?? 0))
      // The text hangs from one line, so it does not jump from screen to screen.
      const top = floor - tallest
      const title = request.title ? await drawPlate(face, request.title, { size: Math.round(size * 0.62), ink: INK, plate: ACTION, maxWidth, pad: Math.round(size * 0.3) }) : null
      if (title) await show(title, top - title.height, first, last, 'title')
      for (const [i, plate] of plates.entries()) {
        if (plate) await show(plate, top, timeline.screens[i].start, timeline.screens[i].end, `text${i}`)
      }
    }

    const output = path.join(dir, 'video.mp4')
    const still = path.join(dir, 'poster.png')
    const sounds: string[] = []
    const soundInputs: string[] = []
    const { voice } = request
    if (request.music) {
      // Steps back as the voice starts, and returns after it when the video goes on.
      const [on, off] = [TEXT_LEAD, TEXT_LEAD + (voice?.seconds ?? 0)]
      const under = voice ? `,volume=eval=frame:volume='1-${n(1 - MUSIC_UNDER)}*min(clip((t-${n(on - 0.4)})/0.4,0,1),clip((${n(off + 0.6)}-t)/0.6,0,1))'` : ''
      filters.push(`[${inputs.length + sounds.length}:a]atrim=0:${n(timeline.seconds)}${under},afade=t=in:d=0.02,afade=t=out:st=${n(timeline.seconds - MUSIC_FADE)}:d=${MUSIC_FADE}[music]`)
      soundInputs.push('-i', MUSIC)
      sounds.push('[music]')
    }
    if (voice) {
      const file = path.join(dir, 'voice.raw')
      await writeFile(file, Buffer.from(voice.samples.buffer, voice.samples.byteOffset, voice.samples.byteLength))
      const delay = Math.round(TEXT_LEAD * 1000)
      filters.push(`[${inputs.length + sounds.length}:a]${voice.tempo > 1 ? `atempo=${n(voice.tempo)},` : ''}aresample=48000,aformat=channel_layouts=stereo,adelay=${delay}|${delay},apad,atrim=0:${n(timeline.seconds)}[voice]`)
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
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '10M', '-bufsize', '20M', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart', output,
    ], signal)
    await runFfmpeg(['-ss', '1', '-i', output, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', still], signal)
    return { video: await readFile(output), poster: await sharp(still).jpeg({ quality: 86 }).toBuffer(), ...frame, timeline }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
