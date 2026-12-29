// The example videos of the home page's gallery (29/12/2026): nine cars, each made the way a dealer
// makes it with VirtuAuto, each showing other features (decor, own background with logo, format,
// camera, text and voice or music alone, interior kept as is). Their photos were generated for the
// demo (Gemini, by Benoit), generic cars without logo or readable plate (ASSETS.md); their
// sentences and figures are examples written by hand, in every language (exemples_cars.ts).
//   npx tsx scripts/marketing/exemples.ts vues                 views.json: each outside photo's angle, read by the product
//   npx tsx scripts/marketing/exemples.ts rendus [voiture…]   the renders, by render.ts (budget in its ledger)
//   npx tsx scripts/marketing/exemples.ts boites               boxes.json: where the car is on each render
//   npx tsx scripts/marketing/exemples.ts videos <langue|all> [voiture…]   public/exemples/<voiture>-<langue>.{mp4,webp}
// The key is read from .env (GEMINI_API_KEY) and never printed.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import dotenv from 'dotenv'
import sharp from 'sharp'
import { checkVehiclePhoto } from '../../src/lib/photo-check.server'
import { readCarBox } from '../../src/lib/presentation-video/car-box.server'
import type { Box } from '../../src/lib/presentation-video/plan'
import { renderPresentationVideo } from '../../src/lib/presentation-video/render.server'
import { sceneOf } from '../../src/lib/presentation-video/scenario'
import { readAloud } from '../../src/lib/presentation-video/voice.server'
import { CARS, LANGUAGES, type ExampleCar } from './exemples_cars'

dotenv.config({ quiet: true })

const SOURCES = 'scripts/marketing/sources/exemples'
const RENDERS = 'scripts/marketing/renders'
const OUT = 'public/exemples'
const MODEL = 'gemini-nano-banana-2.1'
const key = () => {
  const k = process.env.GEMINI_API_KEY
  if (!k) throw new Error('GEMINI_API_KEY absent de .env')
  return k
}
const readJson = <T>(file: string, empty: T): T => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : empty)
const VIEWS_FILE = path.join(SOURCES, 'views.json')
const BOXES_FILE = path.join(SOURCES, 'boxes.json')

const renderFile = (car: string, file: string, decor: string) => path.join(RENDERS, `exemple-${car}-${file.replace(/\.jpg$/, '')}__${decor}__${MODEL}__1.png`)

async function views() {
  const known = readJson<Record<string, string>>(VIEWS_FILE, {})
  for (const car of CARS) {
    for (const p of car.pictures.filter(p => p.kind === 'exterior')) {
      const id = `${car.slug}/${p.file}`
      if (known[id]) continue
      const base64 = (await sharp(path.join(SOURCES, car.slug, p.file)).jpeg().toBuffer()).toString('base64')
      const check = await checkVehiclePhoto(key(), base64)
      known[id] = check.ok && check.view ? check.view : 'inconnu'
      console.log(id, known[id])
    }
  }
  writeFileSync(VIEWS_FILE, JSON.stringify(known, null, 1) + '\n')
}

function renders(only: string[]) {
  const known = readJson<Record<string, string>>(VIEWS_FILE, {})
  for (const car of CARS.filter(c => !only.length || only.includes(c.slug))) {
    for (const p of car.pictures.filter(p => p.kind === 'exterior')) {
      const out = renderFile(car.slug, p.file, car.decor)
      if (existsSync(out)) continue
      const view = known[`${car.slug}/${p.file}`]
      if (!view || view === 'inconnu') throw new Error(`angle inconnu : ${car.slug}/${p.file}`)
      const args = ['tsx', 'scripts/marketing/render.ts', path.join(SOURCES, car.slug, p.file), car.decor, `--view=${view}`]
      if (car.decorFile) args.push(`--decor-file=${car.decorFile}`)
      const { status } = spawnSync('npx', args, { stdio: 'inherit', shell: true })
      if (status !== 0) throw new Error(`rendu échoué : ${car.slug}/${p.file}`)
      // render.ts names its file after the photo: "<n>"; give it the car's name.
      const made = path.join(RENDERS, `${p.file.replace(/\.jpg$/, '')}__${car.decor}__${MODEL}__1.png`)
      writeFileSync(out, readFileSync(made))
    }
  }
}

/** The render shown in the video: the dealer's own logo on his own background's wall, as the editor does. */
async function picture(car: ExampleCar, file: string): Promise<Buffer> {
  const render = readFileSync(renderFile(car.slug, file, car.decor))
  if (!car.logoOnRender) return render
  const { applyLogo } = await import('../../src/lib/logo-overlay.server')
  const logo = `data:image/png;base64,${readFileSync(car.logoOnRender).toString('base64')}`
  return Buffer.from((await applyLogo(render.toString('base64'), logo, 'top-right')).base64, 'base64')
}

async function boxes() {
  const known = readJson<Record<string, Box | null>>(BOXES_FILE, {})
  for (const car of CARS) {
    for (const p of car.pictures.filter(p => p.kind === 'exterior')) {
      const id = `${car.slug}/${p.file}`
      if (id in known) continue
      known[id] = await readCarBox(key(), await picture(car, p.file))
      console.log(id, JSON.stringify(known[id]))
    }
  }
  writeFileSync(BOXES_FILE, JSON.stringify(known, null, 1) + '\n')
}

const run = (...args: string[]) => {
  const { status, stderr } = spawnSync(ffmpeg.path, ['-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (status !== 0) throw new Error(stderr)
}

// The size each format is shown at in the gallery, twice for sharp screens.
const SHOWN = { vertical: '360:640', landscape: '640:360' } as const
// The gallery's switch shows every car in both: vertical for Reels and TikTok, landscape for a
// listing page or YouTube. One voice per car and language serves both.
const FORMATS = ['vertical', 'landscape'] as const

async function videos(language: string, only: string[]) {
  const known = readJson<Record<string, Box | null>>(BOXES_FILE, {})
  const views = readJson<Record<string, string>>(VIEWS_FILE, {})
  mkdirSync(OUT, { recursive: true })
  const languages = language === 'all' ? LANGUAGES : [language]
  for (const car of CARS.filter(c => !only.length || only.includes(c.slug))) {
    for (const lang of languages) {
      const text = car.text?.[lang]
      if (car.text && !text) throw new Error(`${car.slug} : pas de texte en ${lang}`)
      const lines = car.pictures.map((_, i) => text?.lines[i] ?? [])
      const todo = FORMATS.filter(f => !existsSync(path.join(OUT, `${car.slug}-${f}-${lang}.mp4`)))
      if (!todo.length) continue
      const voice = text && car.voice ? await readAloud(key(), lines.flat()) : undefined
      const pictures = await Promise.all(car.pictures.map(async p => ({
        image: p.kind === 'exterior' ? await picture(car, p.file) : readFileSync(path.join(SOURCES, car.slug, p.file)),
        scene: { ...sceneOf({ view: p.kind === 'exterior' ? views[`${car.slug}/${p.file}`] : p.view!, kind: p.kind }), kind: p.kind },
        box: p.kind === 'exterior' ? known[`${car.slug}/${p.file}`] ?? null : null,
      })))
      for (const format of todo) {
        const t0 = Date.now()
        const { video, poster, timeline } = await renderPresentationVideo({
          pictures,
          lines,
          title: text ? text.title : undefined,
          format,
          music: car.music,
          voice,
          camera: car.camera,
          brand: { logo: readFileSync(lang === 'fr' ? 'scripts/marketing/demo/logo-votre-garage.png' : `scripts/marketing/demo/logo-garage-${lang}.png`), name: '' },
        })
        const full = path.join(RENDERS, `exemple-${car.slug}-${format}-${lang}.mp4`)
        writeFileSync(full, video)
        const out = path.join(OUT, `${car.slug}-${format}-${lang}`)
        run('-i', full, '-vf', `scale=${SHOWN[format]}`, '-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', `${out}.mp4`)
        await sharp(poster).resize({ width: Number(SHOWN[format].split(':')[0]) }).webp({ quality: 78 }).toFile(`${out}.webp`)
        console.log(`${car.slug} ${format} ${lang} : ${timeline.seconds.toFixed(1)} s, voix à ${timeline.tempo.toFixed(2)}, fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`)
      }
    }
  }
}

const [what, ...rest] = process.argv.slice(2)
const jobs: Record<string, () => Promise<void> | void> = {
  vues: views,
  rendus: () => renders(rest),
  boites: boxes,
  videos: () => videos(rest[0], rest.slice(1)),
}
void (async () => {
  const job = jobs[what]
  if (!job) throw new Error('vues | rendus [voiture…] | boites | videos <langue|all> [voiture…]')
  await job()
})().catch(err => { console.error(err); process.exit(1) })
