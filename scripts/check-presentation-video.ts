/**
 * Offline checks of the presentation video (src/lib/presentation-video, src/lib/vehicle-catalog.ts):
 * never longer than 15 seconds, every photo shown whole and in order, a camera that stays on the
 * photo and moves at a watchable speed, a text cut without losing a word, the lists of vehicles;
 * then one real video per format, drawn by ffmpeg on this machine.
 *
 *   npx tsx scripts/check-presentation-video.ts   (npm run check:presentation-video)
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp from 'sharp'
import {
  buildTimeline, cameraMove, DISSOLVE, fitText, isPresentationVideo, isVideoFormat, isVideoRender, MAX_PHOTOS, MAX_SECONDS,
  MIN_PHOTOS, PRESENTATION_TOOL, textScreens, textSeconds, VIDEO_FORMATS, type VideoFormat,
} from '../src/lib/presentation-video/plan'
import { renderPresentationVideo } from '../src/lib/presentation-video/render.server'
import { readVehicle, vehicleTextPrompt, writeVehicleText } from '../src/lib/presentation-video/vehicle-text.server'
import { MAKES, modelsOf, yearsOf } from '../src/lib/vehicle-catalog'

const TEXT = 'La Peugeot 308 de 2022, compacte à cinq portes.\nMoteurs 1.2 PureTech et 1.5 BlueHDi, de 110 à 130 ch. Jusqu’à 412 litres de coffre.'

// ── Text ──
assert.deepEqual(textScreens(''), [])
assert.deepEqual(textScreens(TEXT), ['La Peugeot 308 de 2022, compacte à cinq portes.', 'Moteurs 1.2 PureTech et 1.5 BlueHDi, de 110 à 130 ch.', 'Jusqu’à 412 litres de coffre.'], 'a decimal point does not end a sentence')
const long = 'Une très longue phrase sans aucun point qui décrit la voiture en détail avec son moteur, sa boîte, son coffre et ses cinq places'
assert.ok(textScreens(long).length > 1 && textScreens(long).every(s => s.length <= 64))
assert.equal(textScreens(long).join(' '), long, 'no word is lost')
assert.equal(textSeconds(''), 0)
assert.ok(textSeconds(TEXT) < MAX_SECONDS && textSeconds(`${TEXT}\n${long}\n${long}`) > MAX_SECONDS)
const fitted = fitText([...textScreens(TEXT), long, long, long])
assert.ok(textSeconds(fitted) <= MAX_SECONDS && fitted.startsWith('La Peugeot 308'))

// ── Timeline ──
for (let photos = MIN_PHOTOS; photos <= MAX_PHOTOS; photos++) {
  for (const text of ['', 'Court.', TEXT, fitted]) {
    const { seconds, shots, screens } = buildTimeline(photos, text)
    assert.ok(seconds >= 8 && seconds <= MAX_SECONDS, `${photos} photos : ${seconds} s`)
    assert.equal(shots[0].start, 0)
    assert.ok(Math.abs(shots.at(-1)!.start + shots.at(-1)!.duration - seconds) < 1e-6, 'the last shot ends the video')
    shots.forEach((s, i) => {
      if (!i) return
      assert.ok(Math.abs(shots[i - 1].start + shots[i - 1].duration - s.start - DISSOLVE) < 1e-6, 'no gap between two shots')
      assert.ok(s.photo >= shots[i - 1].photo)
    })
    assert.deepEqual(shots.filter(s => s.kind === 'wide').map(s => s.photo), Array.from({ length: photos }, (_, i) => i), 'each photo is seen whole, once, in order')
    assert.equal(screens.length, textScreens(text).length)
    screens.forEach((s, i) => assert.ok(s.end - s.start >= 1.4 && s.start >= (screens[i - 1]?.end ?? 0) - 1e-6 && s.end <= seconds, 'screens follow one another'))
  }
}

// ── Camera ──
for (const frame of Object.values(VIDEO_FORMATS)) {
  for (const photo of [{ width: 1200, height: 896 }, { width: 896, height: 1200 }, { width: 1024, height: 1024 }, { width: 1376, height: 768 }]) {
    for (const view of ['avant', 'profil-gauche', null]) for (const kind of ['wide', 'close'] as const) {
      const { from, to } = cameraMove({ ...photo, view }, frame, { kind, duration: 2.8 })
      const label = `${frame.width}x${frame.height} ${photo.width}x${photo.height} ${view} ${kind}`
      for (const w of [from, to]) {
        assert.ok(Math.abs((w.width * photo.width) / (w.height * photo.height) - frame.width / frame.height) < 1e-6, `${label} : déformé`)
        // Past an edge on one side only when the photo is too small for the frame that way.
        for (const [at, size] of [[w.x, w.width], [w.y, w.height]]) assert.ok(size >= 1 ? Math.abs(at + size / 2 - 0.5) < 1e-6 : at >= -1e-9 && at + size <= 1 + 1e-9, `${label} : hors de la photo`)
        assert.ok(w.width >= 0.3 && w.height >= 0.3, `${label} : trop près`)
      }
      const moved = Math.hypot(to.x + to.width / 2 - from.x - from.width / 2, to.width - from.width)
      assert.ok(moved > 0.01, `${label} : immobile`)
      assert.ok(Math.abs(to.x + to.width / 2 - from.x - from.width / 2) / from.width / 2.8 <= 0.27, `${label} : trop rapide`)
    }
  }
}

// ── Vehicles ──
assert.ok(MAKES.length > 45)
for (const make of MAKES) {
  const models = modelsOf(make)
  assert.ok(models.length > 0, make)
  assert.equal(new Set(models.map(m => m.name)).size, models.length, `${make} : modèle en double`)
  for (const m of models) {
    assert.ok(m.name && m.from >= 1990 && m.from <= 2027 && (m.to === null || (m.to >= m.from && m.to <= 2027)), `${make} ${m.name} : ${m.from}-${m.to}`)
    const years = yearsOf(make, m.name, 2026)
    assert.ok(years.length > 0 && years.every((y, i) => !i || y === years[i - 1] - 1), `${make} ${m.name}`)
  }
}
assert.deepEqual(yearsOf('Peugeot', '207', 2026).slice(0, 2), [2015, 2014])
assert.equal(yearsOf('Honda', 'e:Ny1', 2026)[0], 2027)
assert.equal(yearsOf('other', '', 2026).at(-1), 1990)

assert.ok(isVideoFormat('vertical') && !isVideoFormat('toString') && !isVideoFormat(undefined))
assert.ok(isPresentationVideo([PRESENTATION_TOOL]) && isVideoRender(['veo_video_generation']) && !isVideoRender(['gemini_background_swap']) && !isVideoRender(null))

// ── The proposed text ──
const car = { make: 'Peugeot', model: '308', year: 2022 }
assert.deepEqual(readVehicle({ make: ' Peugeot ', model: '308', year: '2022' }), car)
for (const bad of [null, {}, { ...car, model: '' }, { ...car, year: 1850 }, { ...car, year: 'x' }, { ...car, make: 'a'.repeat(41) }]) assert.equal(readVehicle(bad), null)
assert.ok(vehicleTextPrompt(car, 'pt').includes('European Portuguese'))

/** Gemini's answer, played without network. */
async function played(answer: unknown): Promise<string | null> {
  const real = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }))
  try { return await writeVehicleText('test', car, 'fr') } finally { globalThis.fetch = real }
}

/** The music is heard from the first second, ends with the video and fades out; without it, no sound at all. */
function checkSound(video: Buffer, music: boolean, seconds: number) {
  const dir = mkdtempSync(path.join(tmpdir(), 'sound-'))
  try {
    const file = path.join(dir, 'video.mp4')
    writeFileSync(file, video)
    const read = spawnSync(ffmpeg.path, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 1 << 24 })
    if (!music) return assert.equal(read.stdout.length, 0, 'a silent video has no sound track')
    assert.equal(read.status, 0, String(read.stderr))
    const sound = new Int16Array(read.stdout.buffer.slice(read.stdout.byteOffset, read.stdout.byteOffset + read.stdout.length))
    assert.ok(Math.abs(sound.length / 8000 - seconds) < 0.1, `${sound.length / 8000} s of music for ${seconds} s`)
    const level = (from: number, to: number) => Math.sqrt(sound.slice(from * 8000, to * 8000).reduce((sum, v) => sum + v * v, 0) / ((to - from) * 8000))
    for (let s = 0; s < seconds - 2; s++) assert.ok(level(s, s + 1) > 1500, `silence at ${s} s`)
    assert.ok(level(seconds - 0.1, seconds) < 600, 'cut off instead of fading out')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function main() {
  assert.equal(await played({ known: true, sentences: ['Peugeot 308 de 2022.', ' Coffre de 412 litres. '] }), 'Peugeot 308 de 2022.\nCoffre de 412 litres.')
  assert.equal(await played({ known: false, sentences: [] }), '', 'an unknown car: nothing is made up')
  assert.equal(await played('non'), null)
  assert.ok(textSeconds((await played({ known: true, sentences: Array(9).fill('Une phrase de cinquante caractères environ, encore.') }))!) <= MAX_SECONDS)

  // ── A real video per format ──
  const picture = (color: string, width: number, height: number) => sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer()
  const photos = [{ image: await picture('#B03020', 800, 600), view: 'avant' }, { image: await picture('#2050B0', 600, 800), view: 'profil-gauche' }]
  for (const format of Object.keys(VIDEO_FORMATS) as VideoFormat[]) {
    const film = await renderPresentationVideo({ photos, format, text: format === 'landscape' ? '' : 'Texte d’essai 🚗, œuvre à 100 %.', title: 'Citroën ë-C4 · 2022', music: format !== 'square' })
    assert.equal(film.video.toString('latin1', 4, 8), 'ftyp')
    checkSound(film.video, format !== 'square', film.timeline.seconds)
    const poster = await sharp(film.poster).metadata()
    assert.deepEqual([poster.width, poster.height], [VIDEO_FORMATS[format].width, VIDEO_FORMATS[format].height])
    // The first photo, still red once encoded: neither black nor another shot.
    const { channels: [r, g, b] } = await sharp(film.poster).extract({ left: Math.round(poster.width! * 0.4), top: Math.round(poster.height! * 0.3), width: 100, height: 100 }).stats()
    assert.ok(Math.abs(r.mean - 0xb0) < 12 && Math.abs(g.mean - 0x30) < 12 && Math.abs(b.mean - 0x20) < 12, `${format} : ${r.mean} ${g.mean} ${b.mean}`)
  }
  console.log('presentation video: OK')
}
main().catch(err => { console.error(err); process.exit(1) })
