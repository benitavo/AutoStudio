// Real VirtuAuto renders for the marketing pages and the guides, made the way the product makes
// them: the car photo + the editor's reference background + the product's own prompt
// (src/lib/carPrompts.ts), sent to Gemini. Every call is recorded in gemini-ledger.json with a
// cautious cost estimate, and no call starts once the budget is spent.
//
//   npx tsx scripts/marketing/render.ts <car> <decor> [--view=<angle>] [--model=<id>] [--size=1K|2K] [--tag=x]
//     (--view: the side the car is photographed from, an id of src/lib/car-view.ts, `avant` by
//     default; the decor is sent as seen from there)
//   npx tsx scripts/marketing/render.ts --spent
//   npx tsx scripts/marketing/render.ts --scene=<name> [--tag=x]   (an empty scene or a sample car
//     photo from SCENES, text only)
//   npx tsx scripts/marketing/render.ts <render.png> retouche --retouch="<consigne>" [--tag=x]
//     (the editor's retouch: the product's retouch prompt on one render)
//
// <car>: a sample photo of scripts/marketing/sources/<car>.webp, or a path to a photo.
// <decor>: one of the editor's backgrounds (src/lib/carBackgrounds.ts), or any name with
//   --decor-file=<photo> for a dealer's own background.
// Output: scripts/marketing/renders/<car>__<decor>__<model>__<tag>.png (not committed).
// The key is read from .env (GEMINI_API_KEY) and never printed.
import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import sharp from 'sharp'
import { buildBackgroundSwapPrompt, buildRetouchPrompt } from '../../src/lib/carPrompts'
import { CAR_BACKGROUNDS, isModelledRoom } from '../../src/lib/carBackgrounds'
import { loadBackgroundReference, loadFlatDecor } from '../../src/lib/background-reference.server'
import { isCarView } from '../../src/lib/car-view'

dotenv.config({ quiet: true })

const ROOT = process.cwd()
const HERE = path.join(ROOT, 'scripts/marketing')
const LEDGER = path.join(HERE, 'gemini-ledger.json')
const OUT = path.join(HERE, 'renders')
/** The budgets the user gave (3 EUR on 2026-11-22, +1.50 EUR on 2026-11-24, 3.80 EUR spent by then,
 *  +1.50 EUR on 2026-12-13 for the site redesign, +2 EUR on 2026-12-14 for the perspective fix and
 *  the croquis redesign, 4.30 EUR spent by then), with a margin kept back; +0.60 EUR on 2026-12-29
 *  for the editor examples of the eight single-picture decors, 6.16 EUR spent by then; +3 EUR the
 *  same day for the home gallery's example videos (about 0.40 EUR of it went to their voices,
 *  which are not counted here). */
const BUDGET_EUR = 9.76
const STOP_AT_EUR = 9.2
/** Cautious: Florelis measured about 0.05 EUR per image with the previous model; the newer one is cheaper. */
const EST_EUR_PER_IMAGE = 0.05

// Empty scenes generated from text, standing in for a dealer's own background photo in the demo.
// Generic on purpose: no brand, no sign, no car.
const SCENES: Record<string, string> = {
  // The editor's four backgrounds since 2026-11-24 (the former ones looked cheap): premium empty
  // showrooms and studios, generated so their rights are clear.
  'fond-showroom-lumiere': 'A luxury car dealership showroom in daylight: floor-to-ceiling glass facade on one side with soft natural light, large polished light-grey stone floor with soft reflections, white walls with warm oak panels, slim linear ceiling lights. Empty, no car, no people, no logo, no text, no signage, no brand anywhere. Photographed at the height of the headlights of a car with a 35 mm lens, looking slightly across the room, a wide clear floor area in the centre and foreground where a car will be parked. Photorealistic, high-end architectural photography, sharp, rich detail, 4:3.',
  'fond-studio-noir': 'A professional automotive photo studio: a deep black seamless infinity cove, one very large rectangular softbox overhead casting a soft pool of light on a glossy black reflective floor, subtle gradient into darkness at the edges. Empty, no car, no people, no logo, no text, no signage, no brand anywhere. Photographed at the height of the headlights of a car with a 35 mm lens, looking slightly across the room, a wide clear floor area in the centre and foreground where a car will be parked. Photorealistic, high-end architectural photography, sharp, rich detail, 4:3.',
  'fond-studio-blanc': 'A professional automotive photo studio: a bright white seamless infinity cyclorama with a soft curved floor-to-wall junction, even soft diffused lighting, faint natural shadow area in the middle of the floor, clean catalogue look. Empty, no car, no people, no logo, no text, no signage, no brand anywhere. Photographed at the height of the headlights of a car with a 35 mm lens, looking slightly across the room, a wide clear floor area in the centre and foreground where a car will be parked. Photorealistic, high-end architectural photography, sharp, rich detail, 4:3.',
  'fond-showroom-nuit': 'A premium architect-designed car showroom at dusk: dark anthracite walls, polished concrete floor with warm reflections, vertical walnut wood slats, warm indirect LED strips along the ceiling and floor edges, a few precise spotlights, large window showing a deep blue evening sky. Empty, no car, no people, no logo, no text, no signage, no brand anywhere. Photographed at the height of the headlights of a car with a 35 mm lens, looking slightly across the room, a wide clear floor area in the centre and foreground where a car will be parked. Photorealistic, high-end architectural photography, sharp, rich detail, 4:3.',
  // Sample "before" photos of premium cars (2026-11-23), standing in for a dealer's phone photos on
  // the home page: generic designs, no brand, no plate text. Shown as generated examples.
  coupe: 'A sleek modern two-door grand tourer coupe in metallic graphite grey with large dark alloy wheels, generic design not resembling any specific manufacturer. Realistic smartphone photo taken by a car dealer on his used-car lot, overcast soft daylight, the car seen in three-quarter front view from headlight height, the whole car in frame with some margin, slightly cluttered lot behind it (other cars out of focus, a fence, a low building), wet asphalt. Strictly no brand: no logo, no emblem, no badge, no model name anywhere on the car (smooth grille centre, plain wheel centre caps), plain blank white licence plate with no characters, no text or signs anywhere. Sharp, natural colours, 4:3.',
  suv: 'A large modern luxury SUV in glossy black with chrome window trim and 21-inch alloy wheels, generic design not resembling any specific manufacturer. Realistic smartphone photo taken by a car dealer on his used-car lot, overcast soft daylight, the car seen in three-quarter front view from headlight height, the whole car in frame with some margin, slightly cluttered lot behind it (other cars out of focus, a fence, a low building), wet asphalt. Strictly no brand: no logo, no emblem, no badge, no model name anywhere on the car (smooth grille centre, plain wheel centre caps), plain blank white licence plate with no characters, no text or signs anywhere. Sharp, natural colours, 4:3.',
  berline: 'A modern electric luxury fastback sedan in pearl white with flush door handles and aerodynamic alloy wheels, generic design not resembling any specific manufacturer. Realistic smartphone photo taken by a car dealer on his used-car lot, overcast soft daylight, the car seen in three-quarter front view from headlight height, the whole car in frame with some margin, slightly cluttered lot behind it (other cars out of focus, a fence, a low building), wet asphalt. Strictly no brand: no logo, no emblem, no badge, no model name anywhere on the car (smooth grille centre, plain wheel centre caps), plain blank white licence plate with no characters, no text or signs anywhere. Sharp, natural colours, 4:3.',
  sportive: 'A modern compact premium sports hatchback in deep metallic red with black alloy wheels and red brake calipers, generic design not resembling any specific manufacturer. Realistic smartphone photo taken by a car dealer on his used-car lot, overcast soft daylight, the car seen in three-quarter front view from headlight height, the whole car in frame with some margin, slightly cluttered lot behind it (other cars out of focus, a fence, a low building), wet asphalt. Strictly no brand: no logo, no emblem, no badge, no model name anywhere on the car (smooth grille centre, plain wheel centre caps), plain blank white licence plate with no characters, no text or signs anywhere. Sharp, natural colours, 4:3.',
  // A mainstream used car (2026-12-13): the premium samples are far from an independent garage's
  // stock. Same rules: generic design, no brand, no plate text, no sign.
  citadine: "A five-year-old compact five-door city hatchback in metallic silver grey with plain multi-spoke alloy wheels, the most common kind of used car on a small French dealer's lot, generic design not resembling any specific manufacturer. Realistic smartphone photo taken by the dealer on his used-car lot in a small French town, flat grey overcast daylight, the car seen in three-quarter front view from headlight height, the whole car in frame with some margin, cluttered lot behind it (other ordinary used cars out of focus, a wire fence, a low warehouse with a plain facade, a few bare trees), damp asphalt with faded white parking lines. Strictly no brand: no logo, no emblem, no badge, no model name anywhere on the car (smooth grille centre, plain wheel centre caps), plain blank white licence plate with no characters, no text or signs anywhere. Sharp, natural colours, 4:3.",
  showroom: 'A photograph of an empty, modern independent car dealership showroom in France, shot at eye level from the entrance: large glass front on the left with soft daylight, light grey polished concrete floor, white walls with warm wood slat panels on the back wall, a small reception desk far in the background, recessed ceiling lights. No cars, no people, no logos, no text, no signs, no brand names anywhere. Realistic photo, 4:3, natural colours, sharp, wide empty floor space in the centre where a car could be parked.',
}

interface Entry { at: string; model: string; size: string; car: string; decor: string; tag: string; ok: boolean; estEur: number; usage?: unknown; note?: string }

function ledger(): Entry[] {
  return fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : []
}
const spent = () => ledger().reduce((sum, e) => sum + e.estEur, 0)

async function jpegBase64(file: string, maxSide = 1600): Promise<string> {
  const buf = await sharp(file).rotate().resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer()
  return buf.toString('base64')
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--spent')) {
    const l = ledger()
    console.log(`${l.length} appels, ${spent().toFixed(3)} EUR estimés sur ${BUDGET_EUR} EUR (réussis : ${l.filter(e => e.ok).length})`)
    return
  }
  const opt = (k: string, d: string) => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1] ?? d
  const scene = opt('scene', '')
  const [car, decor] = scene ? ['scene', scene] : args.filter(a => !a.startsWith('--'))
  const model = opt('model', 'gemini-nano-banana-2.1')
  const size = opt('size', '2K')
  const tag = opt('tag', '1')
  // --decor-file=<photo>: a dealer's own background (the editor's "Votre propre fond"), named by <decor>.
  const decorFile = opt('decor-file', '')
  const retouch = opt('retouch', '')
  const view = opt('view', 'avant')
  if (!isCarView(view)) throw new Error('--view= : un angle de src/lib/car-view.ts')
  const bg = decorFile || retouch ? { slug: decor, image: '' } : CAR_BACKGROUNDS.find(b => b.slug === decor)
  if (scene && !SCENES[scene]) throw new Error(`scène inconnue : ${scene}`)
  if (!scene && (!car || !bg)) throw new Error('usage: render.ts <car> <decor> [--model=] [--size=] [--tag=]')
  if (spent() + EST_EUR_PER_IMAGE > STOP_AT_EUR) throw new Error(`budget atteint : ${spent().toFixed(2)} EUR estimés`)
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('GEMINI_API_KEY absent de .env')

  const isPath = car.includes('/') || car.includes('\\')
  const carFile = isPath ? car : path.join(HERE, 'sources', `${car}.webp`)
  const carName = scene ? 'scene' : isPath ? path.basename(car).replace(/\.[a-z]+$/i, '') : car
  const parts = scene ? [{ text: SCENES[scene] }] : retouch ? [
    { text: buildRetouchPrompt(retouch) },
    { inline_data: { mime_type: 'image/jpeg', data: await jpegBase64(carFile, 2400) } },
  ] : [
    // The product's prompt for this background: a seamless studio's leaves walls out.
    { text: buildBackgroundSwapPrompt(undefined, !decorFile && CAR_BACKGROUNDS.find(b => b.slug === decor)?.seamless ? 'seamless' : 'walls') },
    { inline_data: { mime_type: 'image/jpeg', data: await jpegBase64(carFile) } },
    // A preset goes as the product sends it: seen from the side the car is photographed from (--view=),
    // or its one picture for a decor that has no angles.
    { inline_data: { mime_type: 'image/jpeg', data: decorFile ? await jpegBase64(decorFile) : isModelledRoom(decor) ? (await loadBackgroundReference(decor, view)).base64 : (await loadFlatDecor(decor, view)).base64 } },
  ]
  const generationConfig: Record<string, unknown> = { responseModalities: ['IMAGE', 'TEXT'], imageConfig: { aspectRatio: '4:3', ...(size ? { imageSize: size } : {}) } }

  const started = Date.now()
  const entry: Entry = { at: new Date().toISOString(), model, size, car: carName, decor, tag, ok: false, estEur: EST_EUR_PER_IMAGE }
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts }], generationConfig }),
      signal: AbortSignal.timeout(200_000),
    })
    const data = await res.json()
    entry.usage = data?.usageMetadata
    if (!res.ok) {
      entry.note = `HTTP ${res.status}: ${JSON.stringify(data?.error?.message ?? data).slice(0, 200)}`
      // A refused request (4xx before generation) is most likely not billed; kept cautious anyway.
      if (res.status === 400 || res.status === 404) entry.estEur = 0
      throw new Error(entry.note)
    }
    const partsOut = (data?.candidates?.[0]?.content?.parts ?? []) as Array<{ inlineData?: { data: string; mimeType: string }; thought?: boolean }>
    const img = [...partsOut].reverse().find(p => p.inlineData?.data && !p.thought)
    if (!img?.inlineData) {
      entry.note = `pas d'image (${data?.candidates?.[0]?.finishReason ?? 'inconnu'})`
      throw new Error(entry.note)
    }
    fs.mkdirSync(OUT, { recursive: true })
    const file = path.join(OUT, `${carName}__${decor}__${model}__${tag}.png`)
    fs.writeFileSync(file, Buffer.from(img.inlineData.data, 'base64'))
    const meta = await sharp(file).metadata()
    entry.ok = true
    entry.note = `${meta.width}x${meta.height}, ${((Date.now() - started) / 1000).toFixed(0)} s`
    console.log(`OK ${path.relative(ROOT, file)} ${entry.note}`)
  } finally {
    fs.writeFileSync(LEDGER, JSON.stringify([...ledger(), entry], null, 2))
    console.log(`dépense estimée : ${spent().toFixed(3)} EUR / ${BUDGET_EUR} EUR`)
  }
}

main().catch(err => { console.error('ÉCHEC', err instanceof Error ? err.message : err); process.exit(1) })
