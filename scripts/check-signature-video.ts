/**
 * Offline checks of the full-screen film (src/lib/presentation-video/signature*.ts): settings read
 * without trusting them, the frame filled by the picture whatever its shape, no
 * empty field on the sheet, the camera's takes, then one real film per format, one of them in a light
 * decor, looked at frame by frame. No network.
 *
 *   npx tsx scripts/check-signature-video.ts   (npm run check:signature-video)
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp from 'sharp'
import { buildTimeline, isTooLong, MAX_SECONDS, MIN_SECONDS, SOCIAL_SAFE, VIDEO_FORMATS, type Box, type VideoFormat } from '../src/lib/presentation-video/plan'
import { planCanvas } from '../src/lib/film-frame.server'
import { sceneOf } from '../src/lib/presentation-video/scenario'
import { DESTINATIONS, LENGTHS, limitsOf, MAX_COVER_CHARS, MAX_NOTE_CHARS, MAX_ROWS, NO_SETTINGS, placePicture, pointInFrame, readCover, readSettings, SHEET_SECONDS, sheetOf, SHOT_MOVES, SIGNATURE_LAYOUTS, sweepOf, takesOf, type ShotSettings } from '../src/lib/presentation-video/signature'
import { renderSignatureVideo } from '../src/lib/presentation-video/signature.server'

const FORMATS = Object.keys(VIDEO_FORMATS) as VideoFormat[]
const BOXES: Box[] = [{ x0: 0.18, y0: 0.33, x1: 0.84, y1: 0.78 }, { x0: 0.04, y0: 0.36, x1: 0.96, y1: 0.74 }, { x0: 0.3, y0: 0.2, x1: 0.72, y1: 0.86 }]

// ── Settings: whatever is sent, only what is known is kept ──
assert.deepEqual(readSettings(null), NO_SETTINGS)
assert.deepEqual(readSettings({ move: 'orbite', point: { x: 2, y: 0 }, note: 12, hold: 60 }), NO_SETTINGS)
assert.deepEqual(readSettings({ move: 'avant', point: { x: 0.2, y: 1 }, note: '  <b>Jantes\n19"  ', hold: 4 }), { move: 'avant', point: { x: 0.2, y: 1 }, note: 'b Jantes 19"', hold: 4 })
assert.equal(readSettings({ note: 'x'.repeat(90) }).note.length, MAX_NOTE_CHARS)
for (const d of DESTINATIONS) assert.ok(FORMATS.includes(d.format))

// ── The sheet: nothing that was not given ──
const labels = { year: 'Année', mileage: 'Kilométrage', engine: 'Motorisation', more: 'Atouts' }
const bare = sheetOf({ make: 'Fiat', model: '500', year: 2019 }, labels, {})
assert.deepEqual(bare, { title: 'Fiat 500', rows: [{ label: 'Année', value: '2019' }], price: null, contact: null })
assert.deepEqual(sheetOf({ make: 'Fiat', model: '500', year: 2019, engine: ' ', mileage: '42 000 km' }, labels, { showMileage: false }).rows.map(r => r.label), ['Année'])

const full = sheetOf({ make: 'Fiat', model: '500', year: 2019, engine: '1.2 69', fuel: 'Essence', gearbox: 'Manuelle', mileage: '42 000 km', highlights: 'Toit ouvrant' }, { ...labels, gearbox: 'Boîte' }, {})
assert.equal(full.rows.length, MAX_ROWS)
assert.ok(full.rows.some(r => r.value === '1.2 69 · Essence') && full.rows.some(r => r.label === 'Boîte'))
// The fuel is not said twice.
assert.ok(sheetOf({ make: 'Fiat', model: '500', year: 2019, engine: '1.3 Diesel 95', fuel: 'Diesel' }, labels, {}).rows.some(r => r.value === '1.3 Diesel 95'))

// ── The cover: a picture and a short title, nothing else ──
assert.equal(readCover({ title: 'x' }), null)
assert.deepEqual(readCover({ photoId: 'a', title: ' <Fiat>\n500 ' }), { photoId: 'a', title: 'Fiat 500' })
assert.equal(readCover({ photoId: 'a', title: 'x'.repeat(90) })!.title.length, MAX_COVER_CHARS)

// ── The length asked for is kept to, or refused before anything is paid ──
for (const length of LENGTHS.filter(l => l !== 'auto')) {
  const limits = limitsOf(length)
  for (const said of [true, false]) {
    const lines = Array.from({ length: Math.min(10, Math.round(Number(length) / 5)) }, () => (said ? ['Une phrase courte ici.'] : []))
    const { seconds } = buildTimeline(lines, { card: SHEET_SECONDS, limits })
    assert.ok(seconds <= limits.max + 0.01 && seconds >= limits.min - 0.01, `${length} s asked, ${seconds} s made`)
  }
}
assert.ok(isTooLong(Array.from({ length: 10 }, () => []), SHEET_SECONDS, undefined, limitsOf('15')), 'ten pictures do not fit in 15 seconds')
assert.ok(!isTooLong(Array.from({ length: 10 }, () => []), SHEET_SECONDS, undefined, limitsOf('30')))

// ── The frame: filled by the picture, the words clear of the apps' buttons ──
for (const format of FORMATS) {
  const frame = VIDEO_FORMATS[format]
  const { text } = SIGNATURE_LAYOUTS[format]
  assert.ok(text.x >= 0 && text.x + text.width <= frame.width && text.y + text.height <= frame.height, `${format}: text out of the video`)
  if (format === 'vertical') assert.ok(text.y + text.height <= SOCIAL_SAFE.bottom && text.x + text.width <= SOCIAL_SAFE.right, 'text under the buttons')
  for (const box of [...BOXES, null]) {
    for (const photo of [{ width: 1184, height: 864 }, { width: 1600, height: 900 }, { width: 900, height: 1200 }, { width: 768, height: 1376 }]) {
      const place = placePicture(photo, box, format)
      const label = `${format} ${photo.width}x${photo.height} ${JSON.stringify(box)}`
      assert.ok(place.x <= 0.01 && place.y <= 0.01 && place.x + place.width >= frame.width - 0.01 && place.y + place.height >= frame.height - 0.01, `${label}: part of the frame is empty`)
      const [low, high] = [place.x / frame.width - 1e-6, (place.x + place.width) / frame.width + 1e-6]
      for (const move of SHOT_MOVES) for (const index of [0, 1, 2]) for (const at of [null, { x: 0.9, y: 0.9 }]) {
        const takes = takesOf({ move }, index, at, { x: 0.5, y: 0.45 }, 2, 7, sweepOf(place, box, format, 5))
        assert.equal(takes[0].start, 2)
        assert.equal(takes.at(-1)!.end, 7)
        for (const take of takes) for (const w of [take.from, take.to]) assert.ok(w.x >= low && w.y >= -1e-9 && w.x + w.width <= high && w.y + w.height <= 1 + 1e-9, `${label} ${move}: camera out of the picture ${JSON.stringify(w)}`)
      }
    }
  }
  // A photo laid in the film's own frame: the whole car, above the words, whatever the move.
  for (const box of BOXES) for (const photo of [{ width: 1800, height: 1200 }, { width: 900, height: 1200 }]) {
    const plan = planCanvas(photo, box, format)
    assert.ok(Math.abs(plan.width / plan.height - frame.width / frame.height) < 1e-6)
    const laid: Box = { x0: (box.x0 * photo.width - plan.left) / plan.width, x1: (box.x1 * photo.width - plan.left) / plan.width, y0: (box.y0 * photo.height - plan.top) / plan.height, y1: (box.y1 * photo.height - plan.top) / plan.height }
    const place = placePicture(plan, laid, format)
    assert.equal(sweepOf(place, laid, format, 5), null, `${format}: the car made for the frame does not hold in it`)
    const bottom = pointInFrame({ x: laid.x1, y: laid.y1 }, place, format)
    assert.ok(bottom.x <= 1 && bottom.y * frame.height <= text.y, `${format}: words over the car ${bottom.y * frame.height}`)
  }
}
// A picture held longer than its sentence stays that long, the film within its limits.
const held = buildTimeline([['Une phrase.'], ['Une autre.']], { card: SHEET_SECONDS, holds: [null, 6] })
assert.ok(held.shots[1].end - held.shots[1].start >= 6 - 1e-6)
assert.ok(held.seconds <= MAX_SECONDS && held.seconds >= MIN_SECONDS)

// ── Real films ──
const RED = [0xb0, 0x30, 0x20]
async function carPicture(box: Box, ground: string) {
  const [width, height] = [1184, 864]
  const body = await sharp({ create: { width: Math.round((box.x1 - box.x0) * width), height: Math.round((box.y1 - box.y0) * height), channels: 3, background: { r: RED[0], g: RED[1], b: RED[2] } } }).png().toBuffer()
  return sharp({ create: { width, height, channels: 3, background: ground } }).composite([{ input: body, left: Math.round(box.x0 * width), top: Math.round(box.y0 * height) }]).png().toBuffer()
}
function frameAt(file: string, at: number, width: number, height: number): Buffer {
  const { stdout } = spawnSync(ffmpeg.path, ['-v', 'error', '-ss', at.toFixed(3), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 })
  assert.equal(stdout.length, width * height * 3, `no image at ${at}`)
  return stdout
}
/** Where the red car is, in pixels. A row with few red pixels is a letter's edge, not the car. */
function carIn(frame: Buffer, width: number) {
  const r = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 }
  for (let y = 0; y * width * 3 < frame.length; y++) {
    const reds: number[] = []
    for (let x = 0, i = y * width * 3; x < width; x++, i += 3) {
      if (Math.abs(frame[i] - RED[0]) <= 40 && Math.abs(frame[i + 1] - RED[1]) <= 40 && Math.abs(frame[i + 2] - RED[2]) <= 40) reds.push(x)
    }
    if (reds.length < 200) continue
    r.x0 = Math.min(r.x0, reds[0]); r.x1 = Math.max(r.x1, reds.at(-1)!); r.y0 = Math.min(r.y0, y); r.y1 = y
  }
  return r
}
/** How much a zone's lightness varies: words are there, or they are not. */
function contrast(frame: Buffer, width: number, z: { x: number; y: number; width: number; height: number }) {
  let [low, high] = [255, 0]
  for (let y = z.y; y < z.y + z.height; y += 2) for (let x = z.x; x < z.x + z.width; x += 2) {
    const v = frame[(y * width + x) * 3 + 1]
    low = Math.min(low, v); high = Math.max(high, v)
  }
  return high - low
}

async function film(dir: string, format: VideoFormat, colour: string) {
  const ground = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16))
  const { width, height } = VIDEO_FORMATS[format]
  const settings: ShotSettings[] = [{ ...NO_SETTINGS, point: { x: 0.5, y: 0.5 } }, { ...NO_SETTINGS, move: 'fixe', point: { x: 0.5, y: 0.5 }, note: 'Un détail' }]
  const { video, poster, timeline } = await renderSignatureVideo({
    pictures: await Promise.all(BOXES.slice(0, 2).map(async (box, i) => ({ image: await carPicture(box, colour), scene: { ...sceneOf({ view: i ? 'profil-gauche' : 'trois-quarts-avant-gauche', kind: 'exterior' }), kind: 'exterior' as const }, box }))),
    lines: [['La Peugeot 308 de 2022.'], ['Sous le capot, 130 chevaux.']], format, music: true, captions: true, settings,
    car: { make: 'Peugeot', model: '308', year: 2022 }, brand: { logo: null, name: 'Garage des Essais' },
    sheet: sheetOf({ make: 'Peugeot', model: '308', year: 2022, mileage: '42 000 km' }, labels, { price: '12 990 €' }),
    musicLevel: 1.4, cover: { index: 1, title: 'Peugeot 308 Allure Pack', price: '12 990 €' },
  })
  const file = path.join(dir, `${format}.mp4`)
  writeFileSync(file, video)
  const size = await sharp(poster).metadata()
  assert.deepEqual([size.width, size.height], [width, height])
  const front = await sharp(poster).removeAlpha().raw().toBuffer()
  assert.ok(contrast(front, width, SIGNATURE_LAYOUTS[format].text) > 110, `${format}: the cover's title cannot be read`)
  if (process.env.COVERS) writeFileSync(path.join(process.env.COVERS, `cover-${format}.jpg`), poster)
  assert.ok(timeline.seconds >= MIN_SECONDS && timeline.seconds <= MAX_SECONDS, `${format}: ${timeline.seconds} s`)
  const { text } = SIGNATURE_LAYOUTS[format]
  // Every side of the frame shows the picture (its ground is told from the ink by its colour).
  for (const [i, shot] of timeline.shots.entries()) {
    const image = frameAt(file, shot.start + 0.9, width, height)
    assert.ok(carIn(image, width).x1 > 0, `${format} image ${i + 1}: no car`)
    for (const [x, y] of [[4, 4], [width - 5, 4], [width >> 1, 6], [4, Math.round(text.y / 2)], [width - 5, Math.round(text.y / 2)]]) {
      const k = (y * width + x) * 3
      assert.ok(Math.abs(image[k] - ground[0]) < 26 && Math.abs(image[k + 1] - ground[1]) < 26 && Math.abs(image[k + 2] - ground[2]) < 26 || Math.abs(image[k] - RED[0]) < 40, `${format} image ${i + 1}: empty at ${x},${y}`)
    }
    // Under the words the decor is shaded, never replaced.
    const k = ((height - 6) * width + (width >> 1)) * 3
    assert.ok(image[k + 2] > ground[2] * 0.3, `${format} image ${i + 1}: a plain ground under the words`)
  }
  const screen = timeline.screens[1]
  assert.ok(contrast(frameAt(file, (screen.start + screen.end) / 2, width, height), width, text) > 110, `${format}: the sentence cannot be read`)
  // Closer to a detail, the same words stay readable over the car.
  const near = takesOf(settings[0], 0, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, 0, timeline.shots[0].end).find(t => t.close)
  assert.ok(near, 'the first picture is held long enough for two takes')
  const words = { ...text, height: Math.round(text.height * 0.45) }
  assert.ok(contrast(frameAt(file, near.start + 0.5, width, height), width, words) > 110, `${format}: the words are lost over the close take`)
  const last = frameAt(file, timeline.seconds - 1, width, height)
  assert.ok(contrast(last, width, { x: text.x, y: Math.round(height * (format === 'landscape' ? 0.14 : 0.62)), width: 700, height: Math.round(height * 0.2) }) > 110, `${format}: the sheet cannot be read`)
  if (format === 'vertical') assert.ok(contrast(last, width, { x: 0, y: SOCIAL_SAFE.bottom, width, height: height - SOCIAL_SAFE.bottom }) < 60, 'something under the apps’ buttons')
}

async function main() {
  const dir = mkdtempSync(path.join(tmpdir(), 'signature-check-'))
  try {
    await Promise.all([film(dir, 'vertical', '#7a5a9a'), film(dir, 'square', '#e9e7e2'), film(dir, 'landscape', '#7a7a7a')])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  console.log('signature video: OK')
}
void main()
