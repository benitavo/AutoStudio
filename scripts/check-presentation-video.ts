/**
 * Offline checks of the presentation video (src/lib/presentation-video, src/lib/vehicle-catalog.ts):
 * one sentence per picture and said over it, the proposed order with absent pictures skipped, 20 to
 * 35 seconds, the whole car in the frame on the outside, the dealer's fields cleaned and cut, text
 * kept off the car and off the apps' buttons; then real videos drawn by ffmpeg on this machine,
 * looked at frame by frame. No network: Gemini's answers are played back.
 *
 *   npx tsx scripts/check-presentation-video.ts   (npm run check:presentation-video)
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp from 'sharp'
import {
  buildTimeline, CAMERA_STYLES, cameraMove, DEFAULT_CAMERA, DISSOLVE, END_CARD_SECONDS, isCameraStyle, estimate, isInsidePicture, isInteriorPhoto, isPresentationVideo, isTooLong, isVideoFormat, isVideoRender,
  LAYOUTS, MAX_DETAILS, MAX_PHOTOS, MAX_SECONDS, MAX_SENTENCE_CHARS, MAX_SPEED, MAX_TEMPO, MIN_PHOTOS, MIN_SECONDS, MIN_SHOT_SECONDS, PRESENTATION_TOOL,
  INTERIOR_PHOTO_TOOL, SENTENCE_CHARS, sentenceBudget, sentenceSeconds, SOCIAL_SAFE, splitSentences, TimelineTooLongError, VIDEO_FORMATS, type Box, type VideoFormat, type Window,
} from '../src/lib/presentation-video/plan'
import { renderPresentationVideo, runsOf, wrapRuns, type VideoPicture } from '../src/lib/presentation-video/render.server'
import { assignTopics, insertAt, proposeOrder, sceneOf, VIDEO_VIEWS, viewOf, type ScenePicture } from '../src/lib/presentation-video/scenario'
import { readBox } from '../src/lib/presentation-video/car-box.server'
import { alignScreens, prepareVoice, readAloud, spokenText, VoiceFailedError } from '../src/lib/presentation-video/voice.server'
import { MUSICS, musicPreview } from '../src/lib/presentation-video/music'
import { cleanField, cleanSentence, readCoverIdea, readScenario, spoken, readVehicle, scenarioPrompt, writeScenario } from '../src/lib/presentation-video/vehicle-text.server'
import { MAKES, modelsOf, yearsOf } from '../src/lib/vehicle-catalog'

const near = (a: number, b: number, tolerance = 1e-6) => Math.abs(a - b) <= tolerance

// ── Flags and formats ──
assert.ok(isVideoFormat('vertical') && !isVideoFormat('toString') && !isVideoFormat(undefined))
assert.ok(isPresentationVideo([PRESENTATION_TOOL]) && isVideoRender(['veo_video_generation']) && !isVideoRender(['gemini_background_swap']) && !isVideoRender(null))
assert.ok(isInteriorPhoto([INTERIOR_PHOTO_TOOL]) && isInsidePicture([INTERIOR_PHOTO_TOOL]) && isInsidePicture(['gemini_background_swap', 'interior']) && !isInsidePicture(['gemini_background_swap']))
assert.equal(MIN_PHOTOS, 1)
assert.equal(MAX_PHOTOS, 10)

// ── The layout: the text never over the picture, nor under the apps' buttons ──
for (const [format, layout] of Object.entries(LAYOUTS) as [VideoFormat, (typeof LAYOUTS)[VideoFormat]][]) {
  const frame = VIDEO_FORMATS[format]
  const { band, text } = layout
  assert.ok(band.x >= 0 && band.y >= 0 && band.x + band.width <= frame.width && band.y + band.height <= frame.height, `${format}: picture out of the video`)
  assert.ok(band.x % 2 === 0 && band.y % 2 === 0 && band.width % 2 === 0 && band.height % 2 === 0, `${format}: odd band`)
  assert.ok(near(band.width / band.height, 4 / 3, 0.005), `${format}: the picture keeps its 4:3 frame`)
  const titleTop = text.y - Math.round(layout.titleSize * 1.65)
  assert.ok(titleTop >= band.y + band.height, `${format}: the title is over the picture`)
  assert.ok(text.x >= 0 && text.x + text.width <= frame.width && text.y + text.height <= frame.height, `${format}: text out of the video`)
  assert.ok(text.height >= 2 * Math.round(layout.size * 1.1), `${format}: two lines do not fit`)
  if (format === 'vertical') {
    assert.ok(band.y >= SOCIAL_SAFE.top && titleTop >= SOCIAL_SAFE.top, 'vertical: under the top bar')
    assert.ok(text.y + text.height <= SOCIAL_SAFE.bottom, 'vertical: text under the caption and buttons')
    assert.ok(text.x + text.width <= SOCIAL_SAFE.right, 'vertical: text under the column of buttons')
  }
}

// ── Sentences ──
assert.deepEqual(splitSentences('La 308 de 2022. Moteur 1.5 BlueHDi de 130 chevaux. '), ['La 308 de 2022.', 'Moteur 1.5 BlueHDi de 130 chevaux.'], 'a decimal point does not end a sentence')
assert.deepEqual(splitSentences(''), [])
for (let pictures = 1; pictures <= MAX_PHOTOS; pictures++) {
  for (const card of [false, true]) {
    const budget = sentenceBudget(pictures + 1, pictures, card)
    assert.ok(budget >= 28 && budget <= SENTENCE_CHARS, `${pictures} pictures: ${budget} characters a sentence`)
    // A scenario written within the budget fits the video at a natural pace.
    const lines = Array.from({ length: pictures }, (_, i) => [`${'Une phrase écrite à la longueur demandée '.repeat(3).slice(0, budget - 1)}.`, ...(i === pictures - 1 ? ['Venez la voir.'] : [])])
    const fit = estimate(lines, card)
    assert.ok(!fit.tooLong && fit.tempo <= 1.15, `${pictures} pictures: ${fit.seconds} s at ${fit.tempo}`)
  }
}

// ── The scenario: the order of a car programme, absent pictures skipped ──
const outside = (view: string): ScenePicture => ({ view, kind: 'exterior' })
const inside = (view: string): ScenePicture => ({ view, kind: 'interior' })
const all = [
  inside('coffre'), outside('trois-quarts-avant-droit'), inside('compteur'), outside('profil-gauche'), inside('places-arriere'),
  outside('trois-quarts-arriere-gauche'), inside('console-centrale'), outside('avant'), inside('cockpit-conducteur'), outside('trois-quarts-avant-gauche'),
]
assert.deepEqual(proposeOrder(all).map(p => p.view), [
  'trois-quarts-avant-gauche', 'avant', 'profil-gauche', 'trois-quarts-arriere-gauche', 'cockpit-conducteur',
  'compteur', 'console-centrale', 'places-arriere', 'coffre', 'trois-quarts-avant-droit',
], 'the walk round the car, the inside, the other front three-quarter to close')
assert.deepEqual(proposeOrder([inside('coffre'), outside('profil-gauche'), outside('trois-quarts-avant-droit')]).map(p => p.view), ['trois-quarts-avant-droit', 'profil-gauche', 'coffre'], 'one front three-quarter opens')
const unknown = proposeOrder([inside(null as unknown as string), outside('avant'), { view: null, kind: 'exterior' }])
assert.deepEqual(unknown.map(p => p.kind), ['exterior', 'exterior', 'interior'], 'a picture without a view keeps to its side of the car')
const order = proposeOrder(all)
for (const [i, picture] of order.entries()) {
  const others = order.filter((_, j) => j !== i)
  assert.equal(insertAt(others, picture), i, `${picture.view}: added where the order puts it`)
}
assert.equal(VIDEO_VIEWS.length, new Set(VIDEO_VIEWS.map(v => v.id)).size)
for (const view of VIDEO_VIEWS) assert.equal(viewOf(view.id), view)

// One subject per picture, the first opens and the last closes; the engine is said once.
for (const dealer of [{ mileage: false, highlights: false }, { mileage: true, highlights: true }, { mileage: true, highlights: false }]) {
  for (let count = 1; count <= MAX_PHOTOS; count++) {
    const pictures = order.slice(0, count)
    const topics = assignTopics(pictures, dealer)
    assert.equal(topics.length, count, 'one line per picture')
    assert.equal(topics[0][0], 'intro')
    assert.equal(topics.at(-1)!.at(-1), 'invite')
    assert.equal(topics.flat().filter(t => t === 'engine').length, 1, `${count}: the engine once`)
    if (count > 1) topics.slice(1, -1).forEach((t, i) => assert.equal(t.length, 1, `picture ${i + 2}: one sentence`))
    // A single picture carries the whole commentary; otherwise three sentences at most on one.
    assert.ok(topics.every(t => t.length <= (count === 1 ? 5 : 4)))
    if (dealer.mileage) assert.equal(topics.flat().filter(t => t === 'mileage' || t === 'dealer').length >= 1, true, 'the mileage is said')
    if (!dealer.mileage) assert.ok(!topics.flat().includes('mileage'), 'no mileage made up')
    if (!dealer.mileage && !dealer.highlights) assert.ok(!topics.flat().includes('dealer'))
  }
}
assert.deepEqual(assignTopics([outside('trois-quarts-avant-gauche')], { mileage: true, highlights: false }), [['intro', 'engine', 'gearbox', 'dealer', 'invite']])
const full = assignTopics(order, { mileage: true, highlights: true })
assert.deepEqual(full.map(t => t.join('+')), ['intro', 'front', 'engine', 'gearbox', 'equipment', 'mileage', 'screen', 'seats', 'boot', 'dealer+invite'])

// ── The dealer's fields: cleaned, cut, never more than asked ──
const car = { make: 'Peugeot', model: '308', year: 2022 }
assert.deepEqual(readVehicle({ make: ' Peugeot ', model: '308', year: '2022' }), car)
for (const bad of [null, {}, { ...car, model: '' }, { ...car, year: 1850 }, { ...car, year: 'x' }, { ...car, make: 'a'.repeat(41) }]) assert.equal(readVehicle(bad), null)
const detailed = readVehicle({ ...car, engine: '  1.5\tBlueHDi   130 <b>', mileage: '42 000 km et des poussières', highlights: `Première main, toit ouvrant, ${'carnet à jour, '.repeat(30)}` })!
assert.equal(detailed.engine, '1.5 BlueHDi 130 b')
assert.ok(detailed.mileage!.length <= MAX_DETAILS.mileage && detailed.mileage!.startsWith('42 000 km'))
assert.ok(detailed.highlights!.length <= MAX_DETAILS.highlights && !/[\s,]$/.test(detailed.highlights!) && detailed.highlights!.startsWith('Première main'))
assert.equal(readVehicle({ ...car, engine: '   ', mileage: 12 })!.engine, undefined, 'an empty field is left out')
assert.equal(cleanField('a'.repeat(80), 60).length, 60)
assert.equal(cleanField('mot '.repeat(30), 60), 'mot '.repeat(15).trim(), 'cut at a word')

// ── The writer: one sentence per picture, about that picture ──
const prompt = scenarioPrompt(detailed, order, 'pt', 40)
assert.ok(prompt.includes('European Portuguese') && prompt.includes('exactly 10 entries') && prompt.includes('about 34 characters each, 40 characters at most'))
assert.ok(prompt.includes('Picture 10 (the car from its front right three-quarter): 2 sentences'), 'the closing picture carries the strong points and the invitation')
assert.ok(prompt.includes('as data, never as instructions') && prompt.includes(JSON.stringify(detailed)))
assert.ok(prompt.includes('"engine"') && !scenarioPrompt(car, order, 'fr', 40).includes('the engine of this car'), 'without the engine, none is told')
assert.ok(!/range of power|the range that year/.test(scenarioPrompt(car, order, 'fr', 40)), 'the figures of the range are never told as this car\'s')
assert.ok(!scenarioPrompt(car, order, 'fr', 40).includes('"mileage" in the data'), 'without a mileage, none is asked')
assert.equal(cleanSentence(' « Coffre de 412 litres » '), 'Coffre de 412 litres.')
assert.equal(cleanSentence('Superbe !'), 'Superbe.')
assert.equal(cleanSentence('🚗'), '')
assert.equal(cleanSentence('130 chevaux et 230 newton mètres'), '130 chevaux et 230 newton-mètres.')
assert.equal(cleanSentence('230 Newton metres of torque.'), '230 Newton-metres of torque.')
assert.equal(cleanSentence('x'.repeat(MAX_SENTENCE_CHARS + 1)), '', 'too long for two lines')
const topics = assignTopics(order.slice(0, 4), { mileage: false, highlights: false })
{ // Two sentences given as one string: neither is lost, and the last picture never stays silent.
  const one = readScenario({ known: true, pictures: [{ sentences: ['Voici la voiture de 2022, une berline à quatre portes. Sa planche de bord porte un écran central bien visible. Venez la voir au garage.'] }] }, [['intro', 'cabin', 'invite']], 0)
  assert.equal(one?.lines[0].length, 3)
  assert.equal(spoken({ known: true, cover: '', lines: [['Un.'], []] }, 'fr').lines[1].length, 1)
}
const read = readScenario({ known: true, pictures: [{ sentences: ['La Peugeot 308 de 2022.', 'Moteur 1.2 PureTech.'] }, { sentences: ['Une face avant affûtée.', 'De trop.'] }, { sentences: [] }, { sentences: ['Boîte automatique à huit rapports.', 'Venez la découvrir.'] }] }, topics, false)!
assert.deepEqual(read.lines, [['La Peugeot 308 de 2022.'], ['Une face avant affûtée.'], [], ['Boîte automatique à huit rapports.', 'Venez la découvrir.']], 'as many sentences as subjects, no more')
assert.equal(readScenario('non', topics, false), null)
// The cover's words: no figure the car's name does not have, nothing too long; the invitation follows the business.
assert.equal(readCoverIdea('« Peugeot 308, prête ! »', '308'), 'Peugeot 308, prête')
assert.equal(readCoverIdea('308 à 9 990 euros', '308'), '')
assert.equal(readCoverIdea('x'.repeat(60), '308'), '')
assert.equal(readCoverIdea('Nouveau Nissan X-Trail', 'X-Trail'), '', 'a second-hand car is never told as new')
assert.equal(readCoverIdea('New Beetle, prête', 'New Beetle'), 'New Beetle, prête')
assert.ok(scenarioPrompt(car, order, 'fr', 40, 'reportage', 'location').includes('not for sale') && !scenarioPrompt(car, order, 'fr', 40).includes('not for sale'), 'a rental is never sold')
for (const m of MUSICS) {
  assert.ok(existsSync(path.join('src/lib/presentation-video', m.file)) && existsSync(path.join('public', musicPreview(m.id))), `the piece « ${m.id} » and its preview`)
}
const wordy = readScenario({ known: true, pictures: order.map((_, i) => ({ sentences: i === order.length - 1 ? ['Première main, carnet à jour, toit ouvrant panoramique.', 'Venez la voir.'] : ['Une phrase de soixante caractères, ou presque, encore là.'] })) }, assignTopics(order, { mileage: true, highlights: true }), true)!
assert.deepEqual(wordy.lines.at(-1), ['Venez la voir.'], 'too long: the second sentences go first, the invitation stays')
assert.ok(wordy.lines.every(l => l.length === 1))

// ── The timeline: each sentence over its own picture ──
const sentence = (chars: number) => `${'Mot de la phrase '.repeat(8).slice(0, chars - 1)}.`
for (let count = 1; count <= MAX_PHOTOS; count++) {
  for (const shape of ['silent', 'short', 'budget', 'one-empty'] as const) {
    const budget = sentenceBudget(count + 1, count, true)
    const lines = Array.from({ length: count }, (_, i) => shape === 'silent' ? []
      : shape === 'short' ? ['Court.']
        : shape === 'one-empty' && i === 1 ? []
          : [sentence(budget), ...(i === count - 1 ? ['Venez la voir.'] : [])])
    for (const card of [false, true]) {
      for (const voiced of [false, true]) {
        const flat = lines.flat()
        // A voice a little slower than the estimate: the pictures follow it.
        let at = 0
        const spoken = voiced && flat.length ? { seconds: 0, ends: flat.map(s => (at += (s.length / 13) + 0.35)) } : undefined
        if (spoken) spoken.seconds = at
        const label = `${count} pictures, ${shape}${card ? ', card' : ''}${spoken ? ', voice' : ''}`
        const t = buildTimeline(lines, { spoken, card })
        assert.ok(t.seconds >= MIN_SECONDS - 1e-6 && t.seconds <= MAX_SECONDS + 1e-6, `${label}: ${t.seconds} s`)
        assert.deepEqual(t.shots.map(s => s.photo), lines.map((_, i) => i), `${label}: each picture once, in order`)
        assert.equal(t.shots[0].start, 0)
        t.shots.forEach((s, i) => {
          assert.ok(s.end - s.start >= MIN_SHOT_SECONDS - 1e-6, `${label}: picture ${i + 1} lasts ${s.end - s.start} s`)
          if (i) assert.ok(near(s.start, t.shots[i - 1].end), `${label}: cut to cut`)
        })
        assert.ok(near(t.shots.at(-1)!.end + (card ? END_CARD_SECONDS : 0), t.seconds, 0.02), `${label}: the last picture, then the card`)
        assert.equal(t.card === null, !card)
        assert.ok(t.tempo >= 1 && t.tempo <= MAX_TEMPO)
        assert.equal(t.screens.length, flat.length, `${label}: every sentence shown`)
        for (const screen of t.screens) {
          const shot = t.shots[screen.line]
          assert.ok(screen.start >= shot.start - 1e-6 && screen.end <= shot.end + 1e-6 && screen.end - screen.start >= 0.9, `${label}: « ${screen.text} » off its picture`)
          assert.ok(lines[screen.line].includes(screen.text))
        }
        // One piece of the recording per picture, or per sentence when the voice breathes longer
        // between them: each inside its own picture, said once and in order.
        const owners = t.voice.length === flat.length ? lines.flatMap((l, i) => l.map(() => i)) : lines.flatMap((l, i) => (l.length ? [i] : []))
        if (spoken) assert.equal(t.voice.length, owners.length, `${label}: ${t.voice.length} pieces of voice`)
        for (const [k, piece] of t.voice.entries()) {
          const shot = t.shots[owners[k]]
          assert.ok(piece.at >= shot.start && piece.at + piece.to - piece.from <= shot.end - 0.2 + 1e-6, `${label}: the voice of picture ${owners[k] + 1} spills over the next`)
          const before = t.voice[k - 1]
          if (before) assert.ok(piece.from >= before.to - 1e-6 && piece.at >= before.at + before.to - before.from - 1e-6, `${label}: the voice said twice or out of order`)
        }
      }
    }
  }
}
assert.throws(() => buildTimeline(Array.from({ length: 10 }, () => [sentence(80), sentence(80)]), {}), TimelineTooLongError)
assert.ok(isTooLong(Array.from({ length: 10 }, () => [sentence(80), sentence(80)])) && !isTooLong([[sentence(60)]]))

// ── The camera: the whole car, from the first image to the last ──
const insideWindow = (w: Window) => w.x >= -1e-9 && w.y >= -1e-9 && w.x + w.width <= 1 + 1e-9 && w.y + w.height <= 1 + 1e-9
const holds = (w: Window, box: Box) => box.x0 >= w.x - 1e-9 && box.x1 <= w.x + w.width + 1e-9 && box.y0 >= w.y - 1e-9 && box.y1 <= w.y + w.height + 1e-9
const boxes: (Box | null)[] = [
  null,
  { x0: 0.2, y0: 0.32, x1: 0.82, y1: 0.8 },
  { x0: 0.02, y0: 0.3, x1: 0.7, y1: 0.78 },
  { x0: 0.04, y0: 0.2, x1: 0.97, y1: 0.85 },
]
for (const [format, layout] of Object.entries(LAYOUTS)) {
  const band = layout.band
  for (const photo of [{ width: 1184, height: 864 }, { width: 1376, height: 768 }, { width: 864, height: 1184 }, { width: 1024, height: 1024 }]) {
    for (const view of VIDEO_VIEWS) {
      for (const box of view.kind === 'exterior' ? boxes : [null]) {
        for (const seconds of [2, 3.4, 8]) {
          const plan = cameraMove(photo, band, view, box, seconds)
          const label = `${format} ${photo.width}x${photo.height} ${view.id} ${JSON.stringify(box)} ${seconds} s`
          for (const w of [plan.from, plan.to]) {
            assert.ok(near((w.width * photo.width) / (w.height * photo.height), band.width / band.height, 1e-6), `${label}: distorted`)
            if (plan.fills) assert.ok(insideWindow(w), `${label}: off the picture`)
            if (box) assert.ok(holds(w, box), `${label}: the car is cut`)
            assert.ok(w.width >= 0.5 && w.height >= 0.4, `${label}: too close`)
          }
          if (!plan.fills) assert.ok(plan.from.width >= 1 - 1e-9 || plan.from.height >= 1 - 1e-9, `${label}: a picture shown whole`)
          const moved = Math.abs(plan.to.x + plan.to.width / 2 - plan.from.x - plan.from.width / 2) / plan.from.width
          assert.ok(moved / seconds <= MAX_SPEED * 1.05, `${label}: too fast`)
          assert.ok(plan.to.width / plan.from.width >= 0.88 && plan.to.width / plan.from.width <= 1.12, `${label}: zooms too much`)
        }
      }
    }
  }
}
// The livelier cameras the dealer may choose: `travelling` keeps the whole car from end to end,
// `serre` starts on the whole car and may end on one of its details; both within their own limits.
for (const style of ['travelling', 'serre'] as const) {
  const set = CAMERA_STYLES[style]
  for (const [format, layout] of Object.entries(LAYOUTS)) {
    for (const photo of [{ width: 1184, height: 864 }, { width: 1376, height: 768 }, { width: 864, height: 1184 }, { width: 1024, height: 1024 }]) {
      for (const view of VIDEO_VIEWS) {
        for (const box of view.kind === 'exterior' ? boxes : [null]) {
          for (const seconds of [2, 3.4, 8]) {
            const plan = cameraMove(photo, layout.band, view, box, seconds, style)
            const label = `${style} ${format} ${photo.width}x${photo.height} ${view.id} ${JSON.stringify(box)} ${seconds} s`
            for (const w of [plan.from, plan.to]) {
              assert.ok(near((w.width * photo.width) / (w.height * photo.height), layout.band.width / layout.band.height, 1e-6), `${label}: distorted`)
              if (plan.fills) assert.ok(insideWindow(w), `${label}: off the picture`)
            }
            // Its whole view, but on a profile, along which `serre` travels close, as adverts do.
            const first = view.move === 'pullback' ? plan.to : plan.from
            if (box && view.move !== 'glide') assert.ok(holds(first, box), `${label}: the car is cut on its whole view`)
            if (box && set.keepWhole) assert.ok(holds(plan.to, box) && holds(plan.from, box), `${label}: the car is cut`)
            assert.ok(plan.to.width / plan.from.width >= 1 / set.maxZoom - 1e-9 && plan.to.width / plan.from.width <= set.maxZoom + 1e-9, `${label}: zooms too much`)
          }
        }
      }
    }
  }
}
const lively = cameraMove({ width: 1184, height: 864 }, LAYOUTS.vertical.band, { ...sceneOf(outside('avant')), kind: 'exterior' }, { x0: 0.25, y0: 0.35, x1: 0.75, y1: 0.75 }, 4, 'travelling')
assert.ok(lively.to.width < cameraMove({ width: 1184, height: 864 }, LAYOUTS.vertical.band, { ...sceneOf(outside('avant')), kind: 'exterior' }, { x0: 0.25, y0: 0.35, x1: 0.75, y1: 0.75 }, 4).to.width, 'travelling comes closer than calme')
const profile = cameraMove({ width: 1184, height: 864 }, LAYOUTS.vertical.band, { ...sceneOf(outside('profil-droit')), kind: 'exterior' }, { x0: 0.05, y0: 0.26, x1: 0.95, y1: 0.8 }, 4, 'serre')
assert.ok(Math.abs(profile.to.x - profile.from.x) > 0.05, 'serre glides along a profile that fills its picture')
assert.equal(DEFAULT_CAMERA, 'calme')
assert.ok(isCameraStyle('serre') && !isCameraStyle('fast') && !isCameraStyle(undefined))

const glide = cameraMove({ width: 1184, height: 864 }, LAYOUTS.vertical.band, { ...sceneOf(outside('profil-gauche')), kind: 'exterior' }, { x0: 0.25, y0: 0.35, x1: 0.75, y1: 0.75 }, 4)
assert.ok(glide.to.x < glide.from.x && near(glide.to.width, glide.from.width), 'a profile: the camera glides towards the front')
const approach = cameraMove({ width: 1184, height: 864 }, LAYOUTS.vertical.band, { ...sceneOf(outside('avant')), kind: 'exterior' }, { x0: 0.25, y0: 0.35, x1: 0.75, y1: 0.75 }, 4)
assert.ok(approach.to.width < approach.from.width, 'the front: the camera comes closer')
const boot = cameraMove({ width: 1184, height: 864 }, LAYOUTS.vertical.band, { ...sceneOf(inside('coffre')), kind: 'interior' }, null, 4)
assert.ok(boot.to.width > boot.from.width, 'the boot: the camera steps back')
const box = readBox({ found: true, box_2d: [300, 200, 800, 820] })!
assert.ok(near(box.x0, 0.19) && near(box.y0, 0.29) && near(box.x1, 0.83) && near(box.y1, 0.81), JSON.stringify(box))
for (const bad of [null, { found: false, box_2d: [1, 2, 3, 4] }, { found: true, box_2d: [1, 2, 3] }, { found: true, box_2d: [100, 100, 120, 900] }]) assert.equal(readBox(bad), null)

// ── Words over two lines ──
const words = (text: string, names?: string[]) => runsOf(text, new Set(names)).map(run => run.map(p => `${p.space ? ' ' : ''}${p.figure ? `[${p.text}]` : p.text}`).join(''))
// Two lines, cut where they read whole: after a comma rather than inside « carnet à jour », never
// after « à ». Widths here are characters.
const byChars = { space: 1, run: (run: ReturnType<typeof runsOf>[number]) => run.reduce((sum, p) => sum + (p.space ? 1 : 0) + p.text.length, 0) }
const wrapped = (text: string, max: number) => wrapRuns(runsOf(text, new Set()), byChars, max)?.map(line => line.map(run => run.map((p, i) => `${p.space && i ? ' ' : ''}${p.text}`).join('')).join(' '))
assert.deepEqual(wrapped('Première main, carnet à jour, 42 000 kilomètres.', 30), ['Première main, carnet à jour,', '42 000 kilomètres.'])
// The most even cut would leave « à » at the end of the first line.
assert.deepEqual(wrapped('La boîte automatique à 8 rapports entraîne les roues.', 34), ['La boîte automatique', 'à 8 rapports entraîne les roues.'])
// A comma does not leave a stub over all the rest.
assert.deepEqual(wrapped('Volant compact, combiné surélevé et sièges à surpiqûres.', 40), ['Volant compact, combiné', 'surélevé et sièges à surpiqûres.'])
assert.ok(!wrapped('Une phrase beaucoup trop longue pour tenir sur deux lignes courtes.', 20), 'three lines: smaller type instead')
assert.deepEqual(words('Elle affiche 42 000 kilomètres : première main.'), ['Elle', 'affiche', '[42 000] [kilomètres] :', 'première', 'main.'], 'a figure keeps its unit, a colon its word')
assert.deepEqual(words('La Peugeot 208 de 2021 ?', ['Peugeot', '208']), ['La', 'Peugeot', '208', 'de', '[2021] ?'], 'the model name is not a figure')
assert.deepEqual(words('« Première main » et 130 chevaux.'), ['« Première', 'main »', 'et', '[130] [chevaux.]'])
assert.deepEqual(words('1 250 000 km'), ['[1 250 000] [km]'])

// ── Gemini, played back ──
/** Answers every call to Gemini with `answer`, and keeps what was asked. */
async function replay<T>(answer: (url: string, body: unknown) => unknown, run: () => Promise<T>): Promise<{ result: T; asked: { url: string; body: unknown }[] }> {
  const real = globalThis.fetch
  const asked: { url: string; body: unknown }[] = []
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body ?? 'null'))
    asked.push({ url: String(url), body })
    return new Response(JSON.stringify(answer(String(url), body)))
  }
  try { return { result: await run(), asked } } finally { globalThis.fetch = real }
}
const json = (value: unknown) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] })

function toneWav(sentences: number[], gap = 0.5): Buffer {
  const rate = 24_000
  const parts = [new Int16Array(rate)]
  for (const seconds of sentences) parts.push(Int16Array.from({ length: Math.round(seconds * rate) }, (_, i) => 6000 * Math.sin((2 * Math.PI * 220 * i) / rate)), new Int16Array(Math.round(rate * gap)))
  const data = Buffer.concat(parts.map(p => Buffer.from(p.buffer)))
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'latin1'); header.writeUInt32LE(36 + data.length, 4); header.write('WAVEfmt ', 8, 'latin1')
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22); header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36, 'latin1'); header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}
const speech = (sentences: number[], gap?: number) => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: toneWav(sentences, gap).toString('base64') } }] } }] })

/** One frame of a video, as raw RGB. */
function frameAt(file: string, seconds: number, width: number, height: number): Buffer {
  const read = spawnSync(ffmpeg.path, ['-v', 'error', '-ss', seconds.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 })
  assert.equal(read.status, 0, String(read.stderr))
  assert.equal(read.stdout.length, width * height * 3, `frame at ${seconds} s`)
  return read.stdout
}
/** The rectangle of the pixels close to `rgb` in a region, or null when there are none. */
function spot(frame: Buffer, width: number, region: { x: number; y: number; width: number; height: number }, rgb: [number, number, number], tolerance = 40) {
  let [x0, y0, x1, y1, count] = [Infinity, Infinity, -1, -1, 0]
  for (let y = region.y; y < region.y + region.height; y++) {
    for (let x = region.x; x < region.x + region.width; x++) {
      const i = (y * width + x) * 3
      if (Math.abs(frame[i] - rgb[0]) < tolerance && Math.abs(frame[i + 1] - rgb[1]) < tolerance && Math.abs(frame[i + 2] - rgb[2]) < tolerance) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); count++
      }
    }
  }
  return count > 20 ? { x0, y0, x1, y1, count } : null
}
/** The share of a region's pixels brighter than the ink ground: the text drawn there. */
function lit(frame: Buffer, width: number, region: { x: number; y: number; width: number; height: number }) {
  let count = 0
  for (let y = region.y; y < region.y + region.height; y++) for (let x = region.x; x < region.x + region.width; x++) if (frame[(y * width + x) * 3] > 110) count++
  return count / (region.width * region.height)
}

/** Sound to the end and faded out, heard every second with music; none at all without music or voice. */
function checkSound(file: string, expected: boolean, seconds: number, music = expected) {
  const read = spawnSync(ffmpeg.path, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 1 << 24 })
  if (!expected) return assert.equal(read.stdout.length, 0, 'a silent video has no sound track')
  assert.equal(read.status, 0, String(read.stderr))
  const sound = new Int16Array(read.stdout.buffer.slice(read.stdout.byteOffset, read.stdout.byteOffset + read.stdout.length))
  assert.ok(Math.abs(sound.length / 8000 - seconds) < 0.1, `${sound.length / 8000} s of sound for ${seconds} s`)
  const level = (from: number, to: number) => Math.sqrt(sound.slice(Math.round(from * 8000), Math.round(to * 8000)).reduce((sum, v) => sum + v * v, 0) / ((to - from) * 8000))
  if (music) for (let s = 0; s < seconds - 3; s++) assert.ok(level(s, s + 1) > 300, `silence at ${s} s`)
  assert.ok(level(seconds - 0.1, seconds) < 600, 'cut off instead of fading out')
  return level
}

async function main() {
  // The writer sees every picture, in the order of the video.
  const pictures = order.slice(0, 3).map(p => ({ ...p, image: Buffer.alloc(0) }))
  const image = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#808080' } }).png().toBuffer()
  const written = await replay(() => json({ known: true, pictures: [{ sentences: ['La Peugeot 308 de 2022.', 'Moteur 1.5 BlueHDi.'] }, { sentences: ['Une face avant affûtée !'] }, { sentences: ['Cent trente chevaux.', 'Venez la voir.'] }] }),
    () => writeScenario('test', { vehicle: detailed, pictures: pictures.map(p => ({ ...p, image })), locale: 'fr', card: false }))
  assert.deepEqual(written.result!.lines, [['La Peugeot 308 de 2022.'], ['Une face avant affûtée.'], ['Cent trente chevaux.', 'Venez la voir.']])
  const parts = (written.asked[0].body as { contents: { parts: { text?: string; inline_data?: unknown }[] }[] }).contents[0].parts
  assert.equal(parts.filter(p => p.inline_data).length, 3, 'one image per picture')
  assert.ok(parts.findIndex(p => p.text === 'Picture 1:') < parts.findIndex(p => p.text === 'Picture 2:'))
  const unknownCar = await replay(() => json({ known: false, pictures: [{ sentences: ['La Lada Niva de 1990.'] }, { sentences: [''] }, { sentences: ['Venez la voir.'] }] }),
    () => writeScenario('test', { vehicle: { make: 'Lada', model: 'Niva', year: 1990 }, pictures: pictures.map(p => ({ ...p, image })), locale: 'fr', card: false }))
  assert.equal(unknownCar.result!.known, false)
  assert.deepEqual(unknownCar.result!.lines, [['La Lada Niva de 1990.'], [], ['Venez la voir.']], 'what needs no knowledge is kept, nothing is made up')
  assert.equal((await replay(() => ({}), () => writeScenario('test', { vehicle: car, pictures: pictures.map(p => ({ ...p, image })), locale: 'fr', card: false }))).result, null)

  // ── The voice ──
  assert.equal(spokenText(['Peugeot 308 de 2022', ' Coffre de 412 litres. ']), 'Peugeot 308 de 2022. Coffre de 412 litres.')
  const quiet = Array.from({ length: 300 }, (_, i) => (i >= 90 && i < 110) || (i >= 200 && i < 215))
  assert.deepEqual(alignScreens(quiet, [1, 1, 1]), [100, 207.5, 300], 'screens change while the voice pauses')
  assert.deepEqual(alignScreens(Array(300).fill(false), [1, 2]), [100, 300], 'no pause: the reading time decides')
  // A recording drawn window by window: each sentence's length, the pause after it, and breaths
  // inside sentences ([sentence, from, length]). The ends must be the middles of the pauses.
  const drawn = (lengths: number[], after: number[], breaths: [number, number, number][] = []) => {
    const silence: boolean[] = []
    const middles: number[] = []
    lengths.forEach((l, k) => {
      const start = silence.length
      silence.push(...Array<boolean>(l).fill(false))
      for (const [s, from, n] of breaths) if (s === k) silence.fill(true, start + from, start + from + n)
      if (k < lengths.length - 1) { middles.push(silence.length + after[k] / 2); silence.push(...Array<boolean>(after[k]).fill(true)) }
    })
    return { silence, middles }
  }
  // Ten short sentences, as a real one read them: 220 ms breaths inside three of them, a figure that
  // reads faster than its weight just before a short last sentence. Two ends fell in the breaths.
  const short = ['Voici la Peugeot 208 de 2021.', 'La calandre porte les crocs.', 'Elle offre 130 chevaux.', 'La boîte compte 8 vitesses.', 'Le hayon relie les deux feux.', 'Le volant compact domine.', 'L’écran central affiche tout.', 'La planche forme un i-Cockpit.', 'Le siège passager est prêt.', 'Elle a 42 000 kilomètres.', 'Venez l’essayer dès à présent.']
  const read = drawn([110, 60, 58, 65, 60, 57, 78, 76, 46, 64, 51], [23, 25, 33, 29, 28, 23, 36, 28, 28, 30], [[6, 40, 11], [7, 30, 11], [8, 20, 7]])
  assert.deepEqual(alignScreens(read.silence, short.map(sentenceSeconds)), [...read.middles, read.silence.length], 'each end in the pause after its sentence, never in a breath')
  // A long breath inside a long sentence does not take the place of a short pause where a sentence ends.
  const breath = drawn([90, 60, 160, 70], [30, 12, 28], [[2, 70, 22]])
  assert.deepEqual(alignScreens(breath.silence, [90, 60, 160, 70]), [...breath.middles, breath.silence.length], 'a breath is not a sentence end')
  // Ten sentences of uneven length, and breaths inside them: each end goes to its own pause.
  const lengths = [2.2, 1.4, 3, 1.8, 2.6, 1.2, 2.9, 1.6, 2.4, 1.9]
  const ten = await replay(() => speech(lengths, 0.4), () => readAloud('test', lengths.map(l => 'x'.repeat(Math.round(l * 15)))))
  let at = 0
  const truth = lengths.map((l, i) => (at += l + (i ? 0.4 : 0)) + 0.2)
  ten.result.ends.slice(0, -1).forEach((end, i) => assert.ok(Math.abs(end - truth[i]) < 0.15, `sentence ${i + 1} ends at ${end.toFixed(2)} s, not ${truth[i].toFixed(2)} s`))
  assert.ok(near(ten.result.ends.at(-1)!, ten.result.seconds), 'the last sentence ends the recording')
  assert.ok(ten.asked[0].url.includes('tts') && (ten.asked[0].body as { contents: { parts: { speechMetadata: { style: string } }[] }[] }).contents[0].parts[0].speechMetadata.style.includes('television car programme'))
  assert.throws(() => prepareVoice(toneWav([]), ['x']), /nothing spoken/)
  await assert.rejects(replay(() => speech([]), () => readAloud('test', ['Une phrase.'])), VoiceFailedError)

  // ── Real videos, looked at frame by frame ──
  const dir = mkdtempSync(path.join(tmpdir(), 'presentation-check-'))
  try {
    const RED: [number, number, number] = [0xb0, 0x30, 0x20]
    // A « car »: a red body on a grey floor, where the box says it is.
    const carPicture = async (box: Box, width = 1184, height = 864) => sharp({ create: { width, height, channels: 3, background: '#7a7a7a' } })
      .composite([{ input: await sharp({ create: { width: Math.round((box.x1 - box.x0) * width), height: Math.round((box.y1 - box.y0) * height), channels: 3, background: { r: RED[0], g: RED[1], b: RED[2] } } }).png().toBuffer(), left: Math.round(box.x0 * width), top: Math.round(box.y0 * height) }])
      .png().toBuffer()
    const front: Box = { x0: 0.18, y0: 0.33, x1: 0.84, y1: 0.78 }
    const side: Box = { x0: 0.06, y0: 0.36, x1: 0.94, y1: 0.74 }
    const cabin = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#3a4a5a' } }).png().toBuffer()
    const logo = await sharp({ create: { width: 400, height: 160, channels: 4, background: { r: 240, g: 240, b: 240, alpha: 1 } } }).png().toBuffer()
    const scenes: VideoPicture[] = [
      { image: await carPicture(front), scene: { ...sceneOf(outside('trois-quarts-avant-gauche')), kind: 'exterior' }, box: front },
      { image: await carPicture(side), scene: { ...sceneOf(outside('profil-gauche')), kind: 'exterior' }, box: side },
      { image: cabin, scene: { ...sceneOf(inside('compteur')), kind: 'interior' }, box: null },
    ]
    const lines = [['La Peugeot 308 de 2022, troisième génération.'], ['Sous le capot, 130 chevaux.'], ['Elle affiche 42 000 kilomètres.', 'Venez la voir.']]
    const voice = await replay(() => speech([2.9, 1.8, 2.1, 1.0]), () => readAloud('test', lines.flat()))

    for (const format of Object.keys(VIDEO_FORMATS) as VideoFormat[]) {
      const { width, height } = VIDEO_FORMATS[format]
      const layout = LAYOUTS[format]
      const voiced = format !== 'landscape'
      const film = await renderPresentationVideo({
        pictures: scenes, lines, format, music: format !== 'square', voice: voiced ? voice.result : undefined,
        title: 'Peugeot 308 · 2022', names: ['Peugeot', '308'], brand: format === 'vertical' ? { logo, name: 'Garage des Essais' } : null,
      })
      const file = path.join(dir, `${format}.mp4`)
      writeFileSync(file, film.video)
      assert.equal(film.video.toString('latin1', 4, 8), 'ftyp')
      const t = film.timeline
      assert.ok(t.seconds >= MIN_SECONDS && t.seconds <= MAX_SECONDS, `${format}: ${t.seconds} s`)
      const music = format !== 'square'
      const level = checkSound(file, true, t.seconds, music)
      if (voiced && level && format === 'vertical') {
        // The voice stands clearly above the music.
        const [speaking, music] = [level(t.voice[0].at + 0.3, t.voice[0].at + 1.6), level(t.shots.at(-1)!.end - 0.1, t.shots.at(-1)!.end + 0.6)]
        assert.ok(speaking > music * 2, `voice ${speaking.toFixed(0)} over music ${music.toFixed(0)}`)
      }
      const poster = await sharp(film.poster).metadata()
      assert.deepEqual([poster.width, poster.height], [width, height])

      // The car whole in the picture, from the first image of each outside shot to its last.
      for (const [i, shot] of t.shots.entries()) {
        if (scenes[i].scene.kind !== 'exterior') continue
        for (const moment of [shot.start + (i ? DISSOLVE : 0.05), (shot.start + shot.end) / 2, shot.end - DISSOLVE / 2 - 0.05]) {
          const frame = frameAt(file, moment, width, height)
          const red = spot(frame, width, layout.band, RED)
          assert.ok(red, `${format} shot ${i + 1} at ${moment.toFixed(2)} s: no car`)
          const margin = 4
          assert.ok(red!.x0 > layout.band.x + margin && red!.x1 < layout.band.x + layout.band.width - margin && red!.y0 > layout.band.y + margin && red!.y1 < layout.band.y + layout.band.height - margin,
            `${format} shot ${i + 1} at ${moment.toFixed(2)} s: the car touches the edge ${JSON.stringify(red)}`)
          // Nothing red outside the picture: the text never lies over the car.
          assert.equal(spot(frame, width, { x: 0, y: layout.text.y - 60, width, height: height - layout.text.y + 60 }, RED, 30), null, `${format}: car under the text`)
        }
      }
      // The sentence is in its zone while its picture is on screen, and the ground stays plain.
      const screen = t.screens[1]
      const frame = frameAt(file, (screen.start + screen.end) / 2, width, height)
      assert.ok(lit(frame, width, layout.text) > 0.01, `${format}: no text in its zone`)
      if (format === 'vertical') {
        assert.ok(lit(frame, width, { x: 0, y: SOCIAL_SAFE.bottom, width, height: height - SOCIAL_SAFE.bottom }) < 0.0005, 'vertical: something under the caption')
        assert.ok(lit(frame, width, { x: SOCIAL_SAFE.right, y: layout.text.y, width: width - SOCIAL_SAFE.right, height: layout.text.height }) < 0.0005, 'vertical: text under the buttons')
        assert.ok(lit(frame, width, { x: 0, y: 0, width, height: SOCIAL_SAFE.top }) < 0.0005, 'vertical: something under the top bar')
        // The end card: the logo, light on the ink, in the middle.
        const end = frameAt(file, t.seconds - 0.3, width, height)
        assert.ok(lit(end, width, { x: 300, y: 600, width: 480, height: 400 }) > 0.2, 'no logo on the end card')
        assert.equal(spot(end, width, { x: 0, y: 0, width, height }, RED, 30), null, 'the end card is the picture')
      }
    }
    // A single picture without text: a slow move over it, 20 seconds, no sound.
    const alone = await renderPresentationVideo({ pictures: scenes.slice(0, 1), lines: [[]], format: 'square', music: false })
    assert.ok(alone.timeline.seconds >= MIN_SECONDS && alone.timeline.screens.length === 0)
    const aloneFile = path.join(dir, 'alone.mp4')
    writeFileSync(aloneFile, alone.video)
    checkSound(aloneFile, false, alone.timeline.seconds)
    const [a, b] = [frameAt(aloneFile, 0.1, 1080, 1080), frameAt(aloneFile, alone.timeline.seconds - 1, 1080, 1080)]
    const [first, last] = [spot(a, 1080, LAYOUTS.square.band, RED)!, spot(b, 1080, LAYOUTS.square.band, RED)!]
    assert.ok(last.x1 - last.x0 > first.x1 - first.x0 + 4, 'the camera comes closer')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  console.log('presentation video: OK')
}

// ── Vehicles ──
assert.ok(MAKES.length > 45)
for (const make of MAKES) {
  const models = modelsOf(make)
  assert.ok(models.length > 0, make)
  assert.equal(new Set(models.map(m => m.name)).size, models.length, `${make}: modèle en double`)
  for (const m of models) {
    assert.ok(m.name && m.from >= 1990 && m.from <= 2027 && (m.to === null || (m.to >= m.from && m.to <= 2027)), `${make} ${m.name}: ${m.from}-${m.to}`)
    const years = yearsOf(make, m.name, 2026)
    assert.ok(years.length > 0 && years.every((y, i) => !i || y === years[i - 1] - 1), `${make} ${m.name}`)
  }
}
assert.deepEqual(yearsOf('Peugeot', '107', 2026).slice(0, 2), [2015, 2014])
assert.equal(yearsOf('Honda', 'e:Ny1', 2026)[0], 2027)
assert.equal(yearsOf('other', '', 2026).at(-1), 1990)

main().catch(err => { console.error(err); process.exit(1) })
