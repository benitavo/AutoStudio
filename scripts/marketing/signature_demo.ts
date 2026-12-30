// The « signature » film of the example car (x_trail.ts), drawn by the product's own code: five real
// renders, one photo of the inside, the French voice the product recorded for them, given as a WAV.
// No call to any model. The price, the mileage and the phone number are examples (01 99 00: numbers
// kept for fiction).
//   npx tsx scripts/marketing/signature_demo.ts <dossier de sortie> <voix.wav|-> [vertical|square|landscape…]
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Box, VideoFormat } from '../../src/lib/presentation-video/plan'
import { sceneOf } from '../../src/lib/presentation-video/scenario'
import { NO_SETTINGS, sheetOf, type ShotSettings } from '../../src/lib/presentation-video/signature'
import { renderSignatureVideo } from '../../src/lib/presentation-video/signature.server'
import { prepareVoice } from '../../src/lib/presentation-video/voice.server'
import { CAR, EXAMPLES, PICTURES } from './x_trail'

const NOTES: Partial<ShotSettings>[] = [
  {},
  { point: { x: 0.75, y: 0.5 }, note: 'Signature lumineuse' },
  { point: { x: 0.28, y: 0.7 }, note: 'Jantes alliage' },
  { point: { x: 0.183, y: 0.535 }, note: '4 roues motrices' },
  { point: { x: 0.65, y: 0.6 }, note: 'Hybride e-POWER' },
  {},
]

async function main() {
  const [out, voiceFile, ...formats] = process.argv.slice(2)
  const { lines } = EXAMPLES.fr
  const boxes = JSON.parse(readFileSync(path.join(CAR, 'boxes.json'), 'utf8')) as (Box | null)[]
  const voice = voiceFile === '-' ? undefined : prepareVoice(readFileSync(voiceFile), lines.flat())
  const car = { make: 'Nissan', model: 'X-Trail', year: 2025 }
  for (const format of (formats.length ? formats : ['vertical', 'square', 'landscape']) as VideoFormat[]) {
    const started = Date.now()
    const film = await renderSignatureVideo({
      pictures: PICTURES.map((p, i) => ({ image: readFileSync(path.join(CAR, p.file)), scene: { ...sceneOf(p), kind: p.kind }, box: boxes[i] })),
      lines, format, music: true, voice, car,
      settings: NOTES.map(note => ({ ...NO_SETTINGS, ...note })),
      brand: { logo: readFileSync('scripts/marketing/demo/logo-votre-garage.png'), name: '' },
      sheet: sheetOf({ ...car, engine: 'Hybride essence, 213 ch', mileage: '18 500 km', highlights: 'Première main' },
        { year: 'Année', mileage: 'Kilométrage', engine: 'Motorisation', more: 'Atouts' }, { price: '38 900 €', contact: '01 99 00 12 34' }),
    })
    writeFileSync(path.join(out, `signature-${format}.mp4`), film.video)
    writeFileSync(path.join(out, `signature-${format}.jpg`), film.poster)
    console.log(format, `${film.timeline.seconds.toFixed(1)} s, rendu en ${((Date.now() - started) / 1000).toFixed(0)} s, ${(film.video.length / 1e6).toFixed(1)} Mo`, film.timeline.shots.map(s => s.end.toFixed(1)).join(' '))
  }
}
void main()
