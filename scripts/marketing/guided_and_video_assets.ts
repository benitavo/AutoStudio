// The pictures of the guided shoot and the example presentation videos of the public pages. No
// image or voice model is called: the outlines are the editor's own, laid on an example photo, and
// the videos are drawn by the product's own code (src/lib/presentation-video/render.server.ts) from
// a real render already on the site, one per language because their text is in the picture. The car
// is an example without any make: its figures are examples too, which the pages say.
//   npx tsx scripts/marketing/guided_and_video_assets.ts images     public/guides/images/photos-guidees-*.webp
//                                                                   and public/features/photo-guidee.webp
//   npx tsx scripts/marketing/guided_and_video_assets.ts video fr   public/features/video/presentation-fr.*
//                                                                   and public/blog/images/video-presentation-fr.webp
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp from 'sharp'
import { OUTLINES } from '../../src/components/app/guided-shoot-outlines'
import { INTERIOR_OUTLINES } from '../../src/components/app/interior-outlines'
import { INTERIOR_SHOTS } from '../../src/lib/guided-shots'
import { renderPresentationVideo } from '../../src/lib/presentation-video/render.server'

const INK = '#15171A'

// One picture, so its five sentences are said over it (render.server.ts takes one line per picture),
// written as the product's writer writes them for a single picture (scenario.ts: the car, its
// engine, its gearbox, the dealer's facts, the invitation): figures in digits, units in words. Long
// enough to fill the 20 seconds, so that no sentence is left on screen for long.
const EXAMPLES: Record<string, { title: string; lines: string[] }> = {
  fr: { title: 'Compacte sportive · 2022', lines: ['Cette compacte sportive à 5 portes date de 2022.', 'Son moteur essence développe 200 chevaux.', 'La boîte manuelle à 6 rapports entraîne les roues avant.', 'Première main, carnet à jour, 38 000 kilomètres.', 'Venez la découvrir en concession.'] },
  en: { title: 'Sporty hatchback · 2022', lines: ['This sporty 5-door hatchback is from 2022.', 'Its petrol engine puts out 200 horsepower.', 'The 6-speed manual gearbox drives the front wheels.', 'One owner from new, 24,000 miles.', 'Come and see it at the dealership.'] },
  es: { title: 'Compacto deportivo · 2022', lines: ['Este compacto deportivo de 5 puertas es de 2022.', 'Su motor de gasolina rinde 200 caballos.', 'Cambio manual de 6 velocidades y tracción delantera.', 'Un solo dueño, 38.000 kilómetros.', 'Ven a verlo al concesionario.'] },
  pt: { title: 'Compacto desportivo · 2022', lines: ['Este compacto desportivo de 5 portas é de 2022.', 'O motor a gasolina tem 200 cavalos.', 'Caixa manual de 6 velocidades e tração dianteira.', 'Um só dono, revisões em dia, 38 000 quilómetros.', 'Venha vê-lo ao stand.'] },
  it: { title: 'Compatta sportiva · 2022', lines: ['Questa compatta sportiva a 5 porte è del 2022.', 'Il motore a benzina eroga 200 cavalli.', 'Cambio manuale a 6 marce e trazione anteriore.', 'Unico proprietario, 38.000 chilometri.', 'Vieni a vederla in concessionaria.'] },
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

async function video(language: string) {
  const example = EXAMPLES[language]
  if (!example) throw new Error(`langue inconnue : ${language}`)
  const dir = mkdtempSync(path.join(tmpdir(), 'demo-'))
  const full = path.join(dir, 'full.mp4')
  const run = (...args: string[]) => {
    const { status, stderr } = spawnSync(ffmpeg.path, ['-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
    if (status !== 0) throw new Error(stderr)
  }
  const { video: file } = await renderPresentationVideo({
    pictures: [{ image: readFileSync('public/compare/sportive/showroom-lumiere.webp'), scene: { move: 'approach', front: 'left', kind: 'exterior' }, box: null }],
    lines: [example.lines],
    title: example.title,
    format: 'vertical',
    music: true,
  })
  writeFileSync(full, file)
  mkdirSync('public/features/video', { recursive: true })
  const out = `public/features/video/presentation-${language}`
  // Half its size: it is shown 320 px wide.
  run('-i', full, '-vf', 'scale=540:960', '-c:v', 'libx264', '-crf', '25', '-preset', 'slow', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', `${out}.mp4`)
  const stills = await Promise.all([2.5, 6, 13].map(async (at, i) => {
    const still = path.join(dir, `${i}.png`)
    run('-ss', String(at), '-i', full, '-frames:v', '1', still)
    return still
  }))
  await sharp(stills[1]).resize(540).webp({ quality: 80 }).toFile(`${out}.webp`)
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: INK } })
    .composite(await Promise.all(stills.map(async (s, i) => ({ input: await sharp(s).resize(315, 560).png().toBuffer(), left: 100 + i * 342, top: 35 }))))
    .webp({ quality: 82 }).toFile(`public/blog/images/video-presentation-${language}.webp`)
}

const [what, language] = process.argv.slice(2)
void (what === 'images' ? images() : what === 'video' ? video(language) : Promise.reject(new Error('images | video <langue>')))
  .catch(err => { console.error(err); process.exit(1) })
