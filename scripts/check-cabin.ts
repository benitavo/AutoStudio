// Offline checks of the comparison between a photo of the inside and its render
// (cabin-check.server.ts). Gemini is replaced by a fake fetch: no network, no cost.
//   npm run check:cabin
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { CABIN_CHANGED, framingScore, swapOutsideChecked } from '../src/lib/cabin-check.server'

// A drawn cabin: a window above, a dashboard, a wheel and seats below.
const cabin = (outside: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
  <rect width="1200" height="800" fill="#333"/><path d="M80 40H1120L1000 280H200Z" fill="${outside}"/>
  <rect x="150" y="330" width="900" height="130" fill="#555"/><circle cx="380" cy="470" r="120" fill="none" stroke="#aaa" stroke-width="22"/>
  <rect x="600" y="360" width="140" height="180" fill="#888"/><circle cx="670" cy="600" r="30" fill="#ddd"/>
  <path d="M60 800V600Q200 540 340 800Z" fill="#777"/><path d="M820 800Q960 520 1140 640V800Z" fill="#999"/></svg>`)
const jpeg = (svg: Buffer) => sharp(svg).jpeg().toBuffer()

async function main() {
  const photo = await jpeg(cabin('#7c4'))
  const good = await jpeg(cabin('#ccd'))
  // Taken from further back: the whole picture smaller, new edges around it.
  const back = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#333' } })
    .composite([{ input: await sharp(good).resize(960, 640).toBuffer(), left: 120, top: 150 }]).jpeg().toBuffer()
  assert.ok(await framingScore(photo, good) > 0.9, 'another outside, same cabin')
  assert.ok(await framingScore(photo, await sharp(good).resize(1264, 848, { fit: 'fill' }).toBuffer()) > 0.9, 'another size')
  assert.ok(await framingScore(photo, back) < 0.72, 'framed again')

  // Renders, then readings, in the order they are asked for.
  let images = 0
  const run = async (renders: Buffer[], readings: (object | null)[], timeoutMs = 200_000) => {
    images = 0
    let read = 0
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const asksJson = !!JSON.parse(String(init.body)).generationConfig?.responseSchema
      if (asksJson && readings[read] === null) { read++; return new Response('overloaded', { status: 503 }) }
      const part = asksJson ? { text: JSON.stringify(readings[read++]) } : { inlineData: { mimeType: 'image/jpeg', data: renders[images++].toString('base64') } }
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [part] }, finishReason: 'STOP' }] }), { status: 200 })
    }) as typeof fetch
    const image = { data: photo.toString('base64'), mimeType: 'image/jpeg' }
    return swapOutsideChecked('key', image, image, undefined, { timeoutMs })
  }
  const clean = { place_on_cabin: false, cabin_changed: false }
  const refused = (err: { reason?: string }) => err.reason === CABIN_CHANGED

  assert.equal((await run([good], [clean])).base64, good.toString('base64'))
  assert.equal(images, 1)
  await run([good], [null])
  assert.equal(images, 1, 'an unanswered reading lets the render through')
  await run([back, good], [clean])
  assert.equal(images, 2, 'framed again: drawn once more, without a reading')
  await run([good, good], [{ place_on_cabin: true, cabin_changed: false }, clean])
  assert.equal(images, 2, 'the decor on the dashboard: drawn once more')
  await assert.rejects(run([good, good], [{ place_on_cabin: false, cabin_changed: true }, { place_on_cabin: true, cabin_changed: true }]), refused)
  assert.equal(images, 2, 'never a third image')
  await assert.rejects(run([back], [], 30_000), refused, 'no time left for a second image')
  console.log('OK : habitacle comparé à la photo (cadrage, décor sur la voiture, un seul nouvel essai)')
}
main().catch(err => { console.error(err); process.exit(1) })
