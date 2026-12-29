// The pictures of the guided shoot and the example presentation videos of the public pages.
//   images: no model is called, the outlines are the editor's own, laid on an example photo.
//   video:  the report of a real car, drawn by the product's own code (render.server.ts) from five
//           VirtuAuto renders and one photo of the inside kept as it is, as the editor made and kept
//           them on 28/12/2026 (scripts/marketing/sources/x-trail, ASSETS.md); one per language,
//           because the text is in the picture. The French sentences are those the product wrote
//           for this car, the others are translated by hand. The voice is the product's own
//           (voice.server.ts): one Gemini call per language, about one cent, the key read from .env
//           and never printed. The mileage and the strong points are examples typed as a dealer
//           would, which the pages say.
//   logos:  the example garage's logo, for the end card, in each language but French (its logo is
//           scripts/marketing/demo/logo-votre-garage.png).
//   examples: the X-Trail's photos (faces of passers-by blurred) beside its renders, the whole
//           series and the inside, for the articles and the guides (public/examples/x-trail).
//   formats: the three formats of the video at the same moment, in one language, drawn by the
//           product's renderer without voice or music: no call to any model.
//   npx tsx scripts/marketing/guided_and_video_assets.ts images     public/guides/images/photos-guidees-*.webp
//                                                                   and public/features/photo-guidee.webp
//   npx tsx scripts/marketing/guided_and_video_assets.ts logos      scripts/marketing/demo/logo-garage-<langue>.png
//   npx tsx scripts/marketing/guided_and_video_assets.ts video fr   public/features/video/presentation-fr.*
//           (after the language, no key: « sans-voix », music alone; « voix-anglaise », the sound of
//           the English film, which the German one uses)
//                                                                   and public/blog/images/video-presentation-fr.webp
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import dotenv from 'dotenv'
import sharp from 'sharp'
import { OUTLINES } from '../../src/components/app/guided-shoot-outlines'
import { INTERIOR_OUTLINES } from '../../src/components/app/interior-outlines'
import { INTERIOR_SHOTS } from '../../src/lib/guided-shots'
import { readCarBox } from '../../src/lib/presentation-video/car-box.server'
import type { Box } from '../../src/lib/presentation-video/plan'
import { renderPresentationVideo } from '../../src/lib/presentation-video/render.server'
import { sceneOf } from '../../src/lib/presentation-video/scenario'
import { readAloud } from '../../src/lib/presentation-video/voice.server'
import { CAR, EXAMPLES, PICTURES, TITLE } from './x_trail'

dotenv.config({ quiet: true })

const INK = '#15171A'

const logoFile = (language: string) => (language === 'fr' ? 'scripts/marketing/demo/logo-votre-garage.png' : `scripts/marketing/demo/logo-garage-${language}.png`)

// The French logo's drawing (logo-votre-garage.png) with the words of another language: the plate
// grows with a longer name rather than the name shrinking.
async function logos() {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const HEIGHT = 320
  for (const [language, { logo: [title, subtitle] }] of Object.entries(EXAMPLES)) {
    if (language === 'fr') continue
    const probe = `<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="200"><text x="0" y="150" font-family="Arial" font-weight="bold" font-size="112">${escape(title)}</text></svg>`
    const { info } = await sharp(Buffer.from(probe)).trim().toBuffer({ resolveWithObject: true })
    const width = Math.max(1059, info.width + 160)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}">
      <rect x="13" width="${width - 13}" height="${HEIGHT}" rx="40" fill="#25272B"/><rect x="13" width="60" height="${HEIGHT}" fill="#25272B"/>
      <rect width="26" height="${HEIGHT}" rx="13" fill="#F2A93B"/>
      <text x="80" y="156" font-family="Arial" font-weight="bold" font-size="112" fill="#EEE9E2">${escape(title)}</text>
      <text x="84" y="246" font-family="Arial" font-size="50" fill="#F2A93B">${escape(subtitle)}</text></svg>`
    await sharp(Buffer.from(svg)).png().toFile(logoFile(language))
  }
}

// Where the car is on each outside picture, read once by the product's own reader and kept, so that
// every language frames it the same way.
async function carBoxes(key: string): Promise<(Box | null)[]> {
  const file = path.join(CAR, 'boxes.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as (Box | null)[]
  const boxes = await Promise.all(PICTURES.map(p => (p.kind === 'exterior' ? readCarBox(key, readFileSync(path.join(CAR, p.file))) : null)))
  writeFileSync(file, JSON.stringify(boxes, null, 1) + '\n')
  return boxes
}

async function images() {
  const { body, details } = OUTLINES.front34
  const outline = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 400 300"><g fill="none" stroke-linejoin="round">
    <path d="${body + details}" stroke="${INK}" stroke-opacity=".55" stroke-width="4"/><path d="${details}" stroke="#fff" stroke-opacity=".75" stroke-width="1"/><path d="${body}" stroke="#fff" stroke-width="2"/></g></svg>`
  // Framed as the guide asks: the car fills its outline.
  const photo = await sharp('public/compare/citadine/before.webp').resize(1700, 1275, { fit: 'fill' })
    .extract({ left: 62, top: 75, width: 1600, height: 1200 }).png().toBuffer()
  await sharp(photo).resize(1100).webp({ quality: 80 }).toFile('public/features/photo-guidee.webp')
  await sharp(photo).composite([{ input: Buffer.from(outline) }]).webp({ quality: 82 }).toFile('public/guides/images/photos-guidees-exterieur.webp')

  // Seven views: a row of three, then a row of four.
  const place = (i: number) => (i < 3 ? { x: 230 + i * 390, y: 270 } : { x: 35 + (i - 3) * 390, y: 640 })
  const views = INTERIOR_SHOTS.map((shot, i) => {
    const { body, details } = INTERIOR_OUTLINES[shot.view]
    const { x, y } = place(i)
    return `<g transform="translate(${x} ${y}) scale(.9)"><g fill="none" stroke-linejoin="round"${shot.mirrored ? ' transform="matrix(-1 0 0 1 400 0)"' : ''}><path d="${details}" stroke="#EBCB94" stroke-width="2.5"/><path d="${body}" stroke="#F2EFE6" stroke-width="4"/></g></g>`
  })
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="${INK}"/>${views.join('')}</svg>`
  await sharp(Buffer.from(sheet)).webp({ quality: 88 }).toFile('public/guides/images/photos-guidees-interieur.webp')
}

// Where each sentence ends in the voice of presentation-en.mp4, measured on its pictures' dissolves
// and its text: the German film is cut on it, and carries that film's sound (« voix-anglaise »).
const ENGLISH_ENDS = [4.7, 8.12, 11.78, 15.02, 17.75, 20.57, 24.64, 25.92]

async function video(language: string, silent = false, englishVoice = false) {
  const example = EXAMPLES[language]
  if (!example) throw new Error(`langue inconnue : ${language}`)
  const dir = mkdtempSync(path.join(tmpdir(), 'demo-'))
  const full = path.join(dir, 'full.mp4')
  const run = (...args: string[]) => {
    const { status, stderr } = spawnSync(ffmpeg.path, ['-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
    if (status !== 0) throw new Error(stderr)
  }
  const key = process.env.GEMINI_API_KEY
  if (!key && !silent) throw new Error('GEMINI_API_KEY absent de .env (ou ajoutez « sans-voix »)')
  // Without a key, the car's places kept from an earlier run, and the music alone.
  const boxes = silent ? JSON.parse(readFileSync(path.join(CAR, 'boxes.json'), 'utf8')) : await carBoxes(key!)
  // As the product's route does it (api/presentation-video): the voice reads every sentence, the
  // end card shows the garage's logo; no garage name under it, the logo says it.
  const voice = englishVoice ? { samples: new Int16Array(Math.ceil(ENGLISH_ENDS.at(-1)! * 24000)), rate: 24000, seconds: ENGLISH_ENDS.at(-1)!, ends: ENGLISH_ENDS } : silent ? undefined : await readAloud(key!, example.lines.flat())
  const { video: file, timeline } = await renderPresentationVideo({
    pictures: PICTURES.map((p, i) => ({ image: readFileSync(path.join(CAR, p.file)), scene: { ...sceneOf(p), kind: p.kind }, box: boxes[i] })),
    lines: example.lines,
    title: TITLE,
    names: ['Nissan', 'X-Trail'],
    format: 'vertical',
    music: true,
    voice,
    brand: { logo: readFileSync(logoFile(language)), name: '' },
  })
  writeFileSync(full, file)
  mkdirSync('public/features/video', { recursive: true })
  const out = `public/features/video/presentation-${language}`
  // Half its size: it is shown 320 px wide.
  const sound = englishVoice ? 'public/features/video/presentation-en.mp4' : full
  run('-i', full, '-i', sound, '-map', '0:v', '-map', '1:a', '-vf', 'scale=540:960', '-c:v', 'libx264', '-crf', '25', '-preset', 'slow', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', `${out}.mp4`)
  // The opening picture, the profile and the inside, each in the middle of its shot.
  const stills = await Promise.all([0, 2, 5].map(async (photo, i) => {
    const shot = timeline.shots.find(s => s.photo === photo)!
    const still = path.join(dir, `${i}.png`)
    run('-ss', ((shot.start + shot.end) / 2).toFixed(2), '-i', full, '-frames:v', '1', still)
    return still
  }))
  // Above 1, the voice was played faster to fit the 35 seconds.
  console.log(`${language} : ${timeline.seconds.toFixed(1)} s, voix à ${timeline.tempo.toFixed(2)}`)
  await sharp(stills[0]).resize(540).webp({ quality: 80 }).toFile(`${out}.webp`)
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: INK } })
    .composite(await Promise.all(stills.map(async (s, i) => ({ input: await sharp(s).resize(315, 560).png().toBuffer(), left: 100 + i * 342, top: 35 }))))
    .webp({ quality: 82 }).toFile(`public/blog/images/video-presentation-${language}.webp`)
}

// The car's own photos, taken in a shopping centre in Japan (CC0, ASSETS.md), with the faces of the
// passers-by blurred once when they were copied here: the « before » of the examples.
const PHOTOS = path.join(CAR, 'photos')
const EXAMPLES_DIR = 'public/examples/x-trail'
// The page's paper, between the pictures of a composite: the gaps read as page, not as a frame.
const PAPER = '#F2EFE6'
// The console is a portrait photo: in a landscape tile, its middle (selector, cups, drive modes).
const CONSOLE_BAND = { left: 0, top: 440, width: 1500, height: 1125 }

const tile = (file: string, width: number, height: number) => {
  const picture = sharp(file)
  return (file.endsWith('6-console-centrale.jpg') ? picture.extract(CONSOLE_BAND) : picture).resize(width, height, { fit: 'cover' }).png().toBuffer()
}

async function grid(files: string[], columns: number, width: number, height: number, gap: number, out: string) {
  const rows = Math.ceil(files.length / columns)
  const tiles = await Promise.all(files.map(async (file, i) => ({ input: await tile(file, width, height), left: (i % columns) * (width + gap), top: Math.floor(i / columns) * (height + gap) })))
  await sharp({ create: { width: columns * width + (columns - 1) * gap, height: rows * height + (rows - 1) * gap, channels: 3, background: PAPER } })
    .composite(tiles).webp({ quality: 82 }).toFile(path.join(EXAMPLES_DIR, out))
}

// The examples of the articles and the guides: no model is called, every picture is the editor's
// output or the photo it was given.
async function examples() {
  mkdirSync(EXAMPLES_DIR, { recursive: true })
  const outside = PICTURES.filter(p => p.kind === 'exterior')
  // One view at a time: the photo on the left, its render on the right.
  for (const [i, p] of outside.entries()) await grid([path.join(PHOTOS, p.file), path.join(CAR, p.file)], 2, 790, 590, 20, `avant-apres-${i + 1}.webp`)
  // The five outside views, the photos above and the renders below.
  await grid([...outside.map(p => path.join(PHOTOS, p.file)), ...outside.map(p => path.join(CAR, p.file))], 5, 312, 234, 10, 'serie-avant-apres.webp')
  // The listing: the five renders and the inside, in the order of the video.
  await grid(PICTURES.map(p => path.join(CAR, p.file)), 3, 526, 394, 11, 'serie-annonce.webp')
  // The inside, kept as it was photographed.
  await sharp(path.join(CAR, '6-console-centrale.jpg')).resize(900).webp({ quality: 82 }).toFile(path.join(EXAMPLES_DIR, 'console.webp'))
}

// The three formats of a presentation video at the same moment (the profile, its sentence on screen),
// drawn by the product's renderer without the voice and the music: only the pictures are wanted, and
// they are the video's own. No call to any model.
async function formats(language: string) {
  const example = EXAMPLES[language]
  if (!example) throw new Error(`langue inconnue : ${language}`)
  const dir = mkdtempSync(path.join(tmpdir(), 'formats-'))
  const boxes = await carBoxes('')
  const pictures = PICTURES.map((p, i) => ({ image: readFileSync(path.join(CAR, p.file)), scene: { ...sceneOf(p), kind: p.kind }, box: boxes[i] }))
  const stills: Buffer[] = []
  for (const format of ['vertical', 'square', 'landscape'] as const) {
    const { video: file, timeline } = await renderPresentationVideo({
      pictures, lines: example.lines, title: TITLE, names: ['Nissan', 'X-Trail'], format, music: false,
      brand: { logo: readFileSync(logoFile(language)), name: '' },
    })
    const full = path.join(dir, `${format}.mp4`)
    writeFileSync(full, file)
    const screen = timeline.screens.find(s => s.line === 2)!
    const still = path.join(dir, `${format}.png`)
    const { status, stderr } = spawnSync(ffmpeg.path, ['-loglevel', 'error', '-y', '-ss', (screen.start + (screen.end - screen.start) * 0.65).toFixed(2), '-i', full, '-frames:v', '1', still], { encoding: 'utf8' })
    if (status !== 0) throw new Error(stderr)
    stills.push(readFileSync(still))
  }
  // Side by side at the same height: 9:16, 1:1 and 16:9.
  const height = 465
  const widths = [Math.round(height * 9 / 16), height, Math.round(height * 16 / 9)]
  const gap = Math.floor((1600 - widths.reduce((a, b) => a + b, 0)) / 2)
  let left = 0
  const parts = await Promise.all(stills.map(async (s, i) => {
    const at = left
    left += widths[i] + gap
    return { input: await sharp(s).resize(widths[i], height).png().toBuffer(), left: at, top: 0 }
  }))
  mkdirSync(EXAMPLES_DIR, { recursive: true })
  await sharp({ create: { width: 1600, height, channels: 3, background: PAPER } }).composite(parts).webp({ quality: 84 }).toFile(path.join(EXAMPLES_DIR, `formats-${language}.webp`))
  console.log(`${language} : formats-${language}.webp`)
}

const [what, language, option] = process.argv.slice(2)
void (what === 'images' ? images() : what === 'logos' ? logos() : what === 'video' ? video(language, option === 'sans-voix' || option === 'voix-anglaise', option === 'voix-anglaise')
  : what === 'examples' ? examples() : what === 'formats' ? formats(language)
    : Promise.reject(new Error('images | logos | video <langue> [sans-voix | voix-anglaise] | examples | formats <langue>')))
  .catch(err => { console.error(err); process.exit(1) })
