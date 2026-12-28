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

const EXAMPLES: Record<string, { title: string; text: string }> = {
  fr: { title: 'Compacte sportive · 2022', text: 'Compacte sportive à cinq portes.\nMoteur essence, 200 chevaux.\nBoîte manuelle à six rapports.\nCinq places et 380 litres de coffre.' },
  en: { title: 'Sporty hatchback · 2022', text: 'Sporty five-door hatchback.\nPetrol engine, 200 horsepower.\nSix-speed manual gearbox.\nFive seats and 380 litres of boot space.' },
  es: { title: 'Compacto deportivo · 2022', text: 'Compacto deportivo de cinco puertas.\nMotor de gasolina, 200 caballos.\nCambio manual de seis velocidades.\nCinco plazas y 380 litros de maletero.' },
  pt: { title: 'Compacto desportivo · 2022', text: 'Compacto desportivo de cinco portas.\nMotor a gasolina, 200 cavalos.\nCaixa manual de seis velocidades.\nCinco lugares e 380 litros de bagageira.' },
  it: { title: 'Compatta sportiva · 2022', text: 'Compatta sportiva a cinque porte.\nMotore a benzina, 200 cavalli.\nCambio manuale a sei marce.\nCinque posti e 380 litri di bagagliaio.' },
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
  const { video: file } = await renderPresentationVideo({ photos: [readFileSync('public/compare/sportive/showroom-lumiere.webp')], format: 'vertical', ...example, music: true })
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
