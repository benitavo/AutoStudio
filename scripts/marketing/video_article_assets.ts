// The pictures of the articles about video (content/blog, content/guides). No image or voice model
// is called: the film stills and the film come from the product's own code
// (src/lib/presentation-video/render.server.ts) run on renders already on the site, one per language
// because their text is in the picture; the others are laid out from the site's photos and renders.
// The cars are examples without any make, and so are their figures: the captions say so.
//   npx tsx scripts/marketing/video_article_assets.ts films [fr en …]   public/blog/video/film-<car>-<lang>.webp, film-<lang>.mp4
//   npx tsx scripts/marketing/video_article_assets.ts layouts            public/blog/video/{avant-apres-<car>,formats,decors-<car>,vitrine}.webp
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp, { type OverlayOptions } from 'sharp'
import { renderPresentationVideo } from '../../src/lib/presentation-video/render.server'

const OUT = 'public/blog/video'
const INK = '#15171A'
const AMBER = '#F2A93B'
const W = 1600
const H = 900
const GAP = 12

type Film = { title: string; text: [string, string, string] }
const RENDERS: Record<string, string> = {
  berline: 'berline/studio-noir', suv: 'suv/showroom-nuit', citadine: 'citadine/showroom-lumiere',
  coupe: 'coupe/studio-blanc', sportive: 'sportive/showroom-nuit',
}
const FILMS: Record<string, Record<string, Film>> = {
  fr: {
    berline: { title: 'Berline électrique · 2023', text: ['Berline électrique à cinq places.', 'Batterie contrôlée, rapport disponible.', 'Recharge rapide et câbles fournis.'] },
    suv: { title: 'Grand SUV · 2021', text: ['Grand SUV à cinq places.', 'Moteur diesel, 300 chevaux.', 'Boîte automatique à huit rapports.'] },
    citadine: { title: 'Citadine · 2010', text: ['Citadine à cinq portes.', 'Moteur essence, 70 chevaux.', 'Entretien suivi, factures disponibles.'] },
    coupe: { title: 'Coupé grand tourisme · 2019', text: ['Coupé grand tourisme à deux portes.', 'Moteur essence, 510 chevaux.', 'Boîte automatique, première main.'] },
    sportive: { title: 'Compacte sportive · 2022', text: ['Compacte sportive à cinq portes.', 'Moteur essence, 200 chevaux.', 'Boîte manuelle à six rapports.'] },
  },
  en: {
    berline: { title: 'Electric saloon · 2023', text: ['Five-seat electric saloon.', 'Battery checked, report available.', 'Rapid charging, cables included.'] },
    suv: { title: 'Large SUV · 2021', text: ['Large five-seat SUV.', 'Diesel engine, 300 horsepower.', 'Eight-speed automatic gearbox.'] },
    citadine: { title: 'City car · 2010', text: ['Five-door city car.', 'Petrol engine, 70 horsepower.', 'Full service history.'] },
    coupe: { title: 'Grand tourer · 2019', text: ['Two-door grand tourer.', 'Petrol engine, 510 horsepower.', 'Automatic gearbox, one owner.'] },
    sportive: { title: 'Sporty hatchback · 2022', text: ['Sporty five-door hatchback.', 'Petrol engine, 200 horsepower.', 'Six-speed manual gearbox.'] },
  },
  es: {
    berline: { title: 'Berlina eléctrica · 2023', text: ['Berlina eléctrica de cinco plazas.', 'Batería revisada, informe disponible.', 'Carga rápida y cables incluidos.'] },
    suv: { title: 'SUV grande · 2021', text: ['SUV grande de cinco plazas.', 'Motor diésel, 300 caballos.', 'Cambio automático de ocho marchas.'] },
    citadine: { title: 'Utilitario · 2010', text: ['Utilitario de cinco puertas.', 'Motor de gasolina, 70 caballos.', 'Mantenimiento al día, con facturas.'] },
    coupe: { title: 'Cupé gran turismo · 2019', text: ['Cupé gran turismo de dos puertas.', 'Motor de gasolina, 510 caballos.', 'Cambio automático, un solo dueño.'] },
    sportive: { title: 'Compacto deportivo · 2022', text: ['Compacto deportivo de cinco puertas.', 'Motor de gasolina, 200 caballos.', 'Cambio manual de seis marchas.'] },
  },
  pt: {
    berline: { title: 'Berlina elétrica · 2023', text: ['Berlina elétrica de cinco lugares.', 'Bateria verificada, relatório disponível.', 'Carregamento rápido e cabos incluídos.'] },
    suv: { title: 'SUV grande · 2021', text: ['SUV grande de cinco lugares.', 'Motor a gasóleo, 300 cavalos.', 'Caixa automática de oito velocidades.'] },
    citadine: { title: 'Citadino · 2010', text: ['Citadino de cinco portas.', 'Motor a gasolina, 70 cavalos.', 'Manutenção em dia, com faturas.'] },
    coupe: { title: 'Coupé grande turismo · 2019', text: ['Coupé grande turismo de duas portas.', 'Motor a gasolina, 510 cavalos.', 'Caixa automática, um só dono.'] },
    sportive: { title: 'Compacto desportivo · 2022', text: ['Compacto desportivo de cinco portas.', 'Motor a gasolina, 200 cavalos.', 'Caixa manual de seis velocidades.'] },
  },
  it: {
    berline: { title: 'Berlina elettrica · 2023', text: ['Berlina elettrica a cinque posti.', 'Batteria controllata, report disponibile.', 'Ricarica rapida e cavi inclusi.'] },
    suv: { title: 'Grande SUV · 2021', text: ['Grande SUV a cinque posti.', 'Motore diesel, 300 cavalli.', 'Cambio automatico a otto marce.'] },
    citadine: { title: 'Citycar · 2010', text: ['Citycar a cinque porte.', 'Motore a benzina, 70 cavalli.', 'Tagliandi regolari, fatture disponibili.'] },
    coupe: { title: 'Coupé gran turismo · 2019', text: ['Coupé gran turismo a due porte.', 'Motore a benzina, 510 cavalli.', 'Cambio automatico, unico proprietario.'] },
    sportive: { title: 'Compatta sportiva · 2022', text: ['Compatta sportiva a cinque porte.', 'Motore a benzina, 200 cavalli.', 'Cambio manuale a sei marce.'] },
  },
}
/** The film shown whole in the articles, with its music. */
const PLAYED = 'suv'

function run(...args: string[]) {
  const { status, stderr } = spawnSync(ffmpeg.path, ['-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (status !== 0) throw new Error(stderr)
}
const board = (layers: OverlayOptions[], file: string, height = H) =>
  sharp({ create: { width: W, height, channels: 3, background: INK } }).composite(layers).webp({ quality: 86 }).toFile(`${OUT}/${file}.webp`)
const cut = (file: string, width: number, height: number, position = 'centre') => sharp(file).resize(width, height, { fit: 'cover', position }).png().toBuffer()

async function films(languages: string[]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'films-'))
  for (const lang of languages) for (const [car, { title, text }] of Object.entries(FILMS[lang])) {
    const { video, timeline } = await renderPresentationVideo({
      photos: [readFileSync(`public/renders/${RENDERS[car]}.webp`)], format: 'landscape', title, text: text.join('\n'), music: car === PLAYED,
    })
    const full = path.join(dir, `${car}-${lang}.mp4`)
    writeFileSync(full, video)
    // One still in the middle of each text: a large one, then two under it.
    const stills = timeline.screens.map((s, i) => {
      const still = path.join(dir, `${car}-${lang}-${i}.png`)
      run('-ss', ((s.start + s.end) / 2).toFixed(2), '-i', full, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', still)
      return still
    })
    // Every still whole, 16:9 like the film: the car is never cut by the layout.
    const w = (W - GAP) / 2
    const h = Math.round(w * 9 / 16)
    await board([
      { input: await cut(stills[0], W, H), left: 0, top: 0 },
      { input: await cut(stills[1], w, h), left: 0, top: H + GAP },
      { input: await cut(stills[2], w, h), left: w + GAP, top: H + GAP },
    ], `film-${car}-${lang}`, H + GAP + h)
    if (car === PLAYED) {
      run('-i', full, '-vf', 'scale=1280:720', '-c:v', 'libx264', '-crf', '25', '-preset', 'slow', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', `${OUT}/film-${lang}.mp4`)
      await sharp(stills[0]).resize(1280).webp({ quality: 84 }).toFile(`${OUT}/film-${lang}.webp`)
    }
    console.log(car, lang)
  }
}

async function layouts() {
  const line = (left: number) => ({ input: { create: { width: 6, height: H, channels: 3 as const, background: AMBER } }, left: left - 3, top: 0 })
  const AFTER: Record<string, string> = { berline: 'showroom-lumiere', citadine: 'studio-blanc', coupe: 'showroom-nuit', sportive: 'studio-noir', suv: 'studio-noir' }
  for (const [car, decor] of Object.entries(AFTER)) {
    // The two pictures side by side, whole: the car is not framed alike in every render.
    const w = W / 2
    await board([
      { input: await cut(`public/compare/${car}/before.webp`, w, 620), left: 0, top: 0 },
      { input: await cut(`public/renders/${car}/${decor}.webp`, w, 620), left: w, top: 0 },
      { ...line(w), input: { create: { width: 6, height: 620, channels: 3, background: AMBER } } },
    ], `avant-apres-${car}`, 620)
  }
  // The same render at the three sizes a video is published in.
  const h = 820
  const top = (H - h) / 2
  const v = Math.round(h * 9 / 16)
  const sq = 440
  const wide = W - 80 - v - sq - 2 * 40
  await board([
    { input: await cut('public/renders/suv/showroom-nuit.webp', v, h), left: 40, top },
    { input: await cut('public/renders/suv/showroom-nuit.webp', sq, sq), left: 40 + v + 40, top: (H - sq) / 2 },
    { input: await cut('public/renders/suv/showroom-nuit.webp', wide, Math.round(wide * 9 / 16)), left: 40 + v + 40 + sq + 40, top: Math.round((H - wide * 9 / 16) / 2) },
  ], 'formats')
  const three = (W - 2 * GAP) / 3
  const row = async (files: string[], name: string) => {
    const w = Math.floor(three)
    const cells = await Promise.all(files.map(f => cut(`public/renders/${f}.webp`, w, 400)))
    await board(cells.map((input, i) => ({ input, left: i * (w + GAP), top: 0 })), name, 400)
  }
  await row(['berline/showroom-nuit', 'coupe/showroom-nuit', 'suv/showroom-nuit'], 'vitrine')
  await row(['sportive/showroom-lumiere', 'sportive/showroom-nuit', 'sportive/studio-noir'], 'decors-sportive')
}

mkdirSync(OUT, { recursive: true })
const [what, ...languages] = process.argv.slice(2)
const job = what === 'layouts' ? layouts() : what === 'films' ? films(languages.length ? languages : Object.keys(FILMS)) : Promise.reject(new Error('films ou layouts'))
job.catch(err => { console.error(err); process.exit(1) })
