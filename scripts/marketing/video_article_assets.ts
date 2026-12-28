// The pictures of the articles about video (content/blog, content/guides). No image or voice model
// is called: the film stills come from the product's own code
// (src/lib/presentation-video/render.server.ts) run on renders already on the site, one per language
// because their text is in the picture; the others are laid out from the site's photos and renders.
// But for the Nissan X-Trail (x_trail.ts), the cars are examples without any make, and so are their
// figures: the captions say so.
//   npx tsx scripts/marketing/video_article_assets.ts films [fr en …]   public/blog/video/film-<car>-<lang>.webp
//   npx tsx scripts/marketing/video_article_assets.ts layouts            public/blog/video/{avant-apres-<car>,formats,decors-<car>,vitrine}.webp
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp, { type OverlayOptions } from 'sharp'
import type { Box, VideoFormat } from '../../src/lib/presentation-video/plan'
import { renderPresentationVideo, type VideoPicture } from '../../src/lib/presentation-video/render.server'
import { sceneOf } from '../../src/lib/presentation-video/scenario'
import { CAR, EXAMPLES, PICTURES, TITLE } from './x_trail'

const OUT = 'public/blog/video'
const INK = '#15171A'
/** The page's own ground: the dark frame of each format shows on it. */
const CREAM = '#F2EFE6'
const AMBER = '#F2A93B'
const W = 1600
const H = 900
const GAP = 12

type Film = { title: string; text: [string, string, string] }
// Each render, and where its car is (read by eye: the product asks a model, car-box.server.ts).
const RENDERS: Record<string, { file: string; view: string; box: Box }> = {
  berline: { file: 'berline/studio-noir', view: 'trois-quarts-avant-droit', box: { x0: 0.15, y0: 0.38, x1: 0.83, y1: 0.82 } },
  suv: { file: 'suv/showroom-nuit', view: 'trois-quarts-avant-gauche', box: { x0: 0.27, y0: 0.23, x1: 0.87, y1: 0.81 } },
  citadine: { file: 'citadine/showroom-lumiere', view: 'trois-quarts-avant-gauche', box: { x0: 0.1, y0: 0.27, x1: 0.92, y1: 0.91 } },
  coupe: { file: 'coupe/studio-blanc', view: 'trois-quarts-avant-droit', box: { x0: 0.05, y0: 0.17, x1: 0.95, y1: 0.84 } },
  sportive: { file: 'sportive/showroom-nuit', view: 'trois-quarts-avant-gauche', box: { x0: 0.2, y0: 0.3, x1: 0.81, y1: 0.79 } },
}
const picture = (image: Buffer, view: string, kind: VideoPicture['scene']['kind'], box: Box | null): VideoPicture =>
  ({ image, scene: { ...sceneOf({ view, kind }), kind }, box })
const example = (car: string) => { const r = RENDERS[car]; return picture(readFileSync(`public/renders/${r.file}.webp`), r.view, 'exterior', r.box) }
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
  de: {
    berline: { title: 'Elektro-Limousine · 2023', text: ['Elektrische Limousine mit fünf Sitzen.', 'Batterie geprüft, Bericht vorhanden.', 'Schnellladen, Kabel inklusive.'] },
    suv: { title: 'Großer SUV · 2021', text: ['Großer SUV mit fünf Sitzen.', 'Dieselmotor, 300 PS.', 'Achtgang-Automatikgetriebe.'] },
    citadine: { title: 'Kleinwagen · 2010', text: ['Kleinwagen mit fünf Türen.', 'Benzinmotor, 70 PS.', 'Scheckheftgepflegt, Rechnungen vorhanden.'] },
    coupe: { title: 'Gran Turismo · 2019', text: ['Gran Turismo mit zwei Türen.', 'Benzinmotor, 510 PS.', 'Automatikgetriebe, erste Hand.'] },
    sportive: { title: 'Kompaktsportler · 2022', text: ['Kompaktsportler mit fünf Türen.', 'Benzinmotor, 200 PS.', 'Sechsgang-Schaltgetriebe.'] },
  },
}

function run(...args: string[]) {
  const { status, stderr } = spawnSync(ffmpeg.path, ['-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (status !== 0) throw new Error(stderr)
}
const board = (layers: OverlayOptions[], file: string, height = H, background = INK) =>
  sharp({ create: { width: W, height, channels: 3, background } }).composite(layers).webp({ quality: 86 }).toFile(`${OUT}/${file}.webp`)
const cut = (file: string, width: number, height: number, position = 'centre') => sharp(file).resize(width, height, { fit: 'cover', position }).png().toBuffer()

/** A silent film, and the picture at the given moments. */
async function stills(name: string, pictures: VideoPicture[], lines: string[][], title: string | undefined, format: VideoFormat, at: (t: Awaited<ReturnType<typeof renderPresentationVideo>>['timeline']) => number[]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'films-'))
  const { video, timeline } = await renderPresentationVideo({ pictures, lines, title, names: ['Nissan', 'X-Trail'], format })
  const full = path.join(dir, 'full.mp4')
  writeFileSync(full, video)
  console.log(name)
  return at(timeline).map((t, i) => {
    const still = path.join(dir, `${i}.png`)
    run('-ss', t.toFixed(2), '-i', full, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709,format=rgb24', still)
    return still
  })
}

async function films(languages: string[]) {
  // The middle of each still, where the picture and its sentence are: the film's plain margins
  // would make them too small to read on a phone.
  const tile = async (file: string, width: number) => sharp(await sharp(file).extract({ left: 360, top: 0, width: 1200, height: 1040 }).toBuffer()).resize(width).png().toBuffer()
  const heightOf = (width: number) => Math.round(width * 1040 / 1200)
  const half = (W - GAP) / 2
  const third = Math.floor((W - 2 * GAP) / 3)
  const boxes = JSON.parse(readFileSync(path.join(CAR, 'boxes.json'), 'utf8')) as (Box | null)[]
  const XTRAIL = PICTURES.map((p, i) => picture(readFileSync(path.join(CAR, p.file)), p.view, p.kind, boxes[i]))
  for (const lang of languages) {
    for (const [car, { title, text }] of Object.entries(FILMS[lang])) {
      const s = await stills(`${car} ${lang}`, [example(car)], [[...text]], title, 'landscape', t => t.screens.map(x => (x.start + x.end) / 2))
      await board([
        { input: await tile(s[0], half), left: 0, top: 0 },
        { input: await tile(s[1], half), left: half + GAP, top: 0 },
      ], `film-${car}-${lang}`, heightOf(half))
    }
    // The six pictures of a report, each with its sentence, in the order of the film.
    const lines = EXAMPLES[lang].lines.map(l => [l[0]])
    const s = await stills(`x-trail ${lang}`, XTRAIL, lines, TITLE, 'landscape', t => t.screens.map(x => (x.start + x.end) / 2))
    await board(await Promise.all(s.map(async (file, i) => ({ input: await tile(file, third), left: (i % 3) * (third + GAP), top: Math.floor(i / 3) * (heightOf(third) + GAP) }))), `film-x-trail-${lang}`, 2 * heightOf(third) + GAP)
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
  // The same car in the three formats the product makes.
  const [v, q, l] = await Promise.all((['vertical', 'square', 'landscape'] as const).map(async f => (await stills(f, [example('suv')], [[]], undefined, f, t => [t.seconds / 2]))[0]))
  const top = (size: number) => Math.round((H - size) / 2)
  const wide = W - 80 - 461 - 440 - 2 * 40
  await board([
    { input: await cut(v, 461, 820), left: 40, top: top(820) },
    { input: await cut(q, 440, 440), left: 541, top: top(440) },
    { input: await cut(l, wide, Math.round(wide * 9 / 16)), left: 1021, top: top(wide * 9 / 16) },
  ], 'formats', H, CREAM)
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
