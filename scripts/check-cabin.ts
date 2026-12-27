// Offline checks of the comparison between a photo of the inside and its render
// (cabin-check.server.ts). Gemini is replaced by a fake fetch: no network, no cost.
//   npm run check:cabin
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { bandFromBoxes, DECOR_HORIZON, frameOutside, horizonOf, outsideCrop } from '../src/lib/outside-view.server'
import { CABIN_CHANGED, changedBelow, framingScore, swapOutsideChecked } from '../src/lib/cabin-check.server'

// A drawn cabin: a window above, a dashboard, a wheel and seats below.
const cabin = (outside: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
  <rect width="1200" height="800" fill="#333"/><path d="M80 40H1120L1000 280H200Z" fill="${outside}"/>
  <rect x="150" y="330" width="900" height="130" fill="#555"/><circle cx="380" cy="470" r="120" fill="none" stroke="#aaa" stroke-width="22"/>
  <rect x="600" y="360" width="140" height="180" fill="#888"/><circle cx="670" cy="600" r="30" fill="#ddd"/>
  <path d="M60 800V600Q200 540 340 800Z" fill="#777"/><path d="M820 800Q960 520 1140 640V800Z" fill="#999"/></svg>`)
const jpeg = (svg: Buffer) => sharp(svg).jpeg().toBuffer()

async function main() {
  // The decor's horizon lands at the height of the windows, inside the picture, whatever the photo.
  assert.deepEqual(bandFromBoxes([[100, 200, 300, 800]]), { top: 0.1, bottom: 0.3, lowest: 0.3 })
  // A small low quarter glass hardly moves the band, but counts for what may change.
  const two = bandFromBoxes([[0, 0, 200, 900], [300, 0, 400, 100]])!
  assert.ok(two.top < 0.03 && two.bottom < 0.22 && two.lowest === 0.4)
  // An open boot taken as one opening, boxes out of the picture or upside down: ignored.
  for (const none of [undefined, [], [[0, 0, 950, 1000]], [[300, 0, 100, 500]], [[0, 0, 1200, 500]], ['x'], [[0, 0, 200]]]) assert.equal(bandFromBoxes(none), undefined)
  for (const ratio of [4 / 3, 3 / 2, 16 / 9, 3 / 4]) {
    for (const band of [undefined, { top: 0, bottom: 0.2, lowest: 1 }, { top: 0.1, bottom: 0.4, lowest: 1 }, { top: 0.3, bottom: 0.7, lowest: 1 }]) {
      const to = horizonOf(band)
      const c = outsideCrop(1200, 900, ratio, DECOR_HORIZON, to)
      assert.ok(c.left >= 0 && c.top >= 0 && c.left + c.width <= 1200 && c.top + c.height <= 901, 'inside the picture')
      assert.ok(Math.abs(c.width / c.height - ratio) < 0.01, 'the ratio of the photo')
      assert.ok(Math.abs((DECOR_HORIZON * 900 - c.top) / c.height - to) < 0.01, 'the horizon where asked')
    }
  }
  // On pixels: a line drawn at the decor's horizon comes out at the windows' height.
  const lined = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#fff"/><rect y="${DECOR_HORIZON * 900 - 3}" width="1200" height="6" fill="#000"/></svg>`)).jpeg().toBuffer()
  const framed = await sharp(await frameOutside(lined, { width: 3000, height: 2000 }, { top: 0.1, bottom: 0.3, lowest: 0.3 }, DECOR_HORIZON)).greyscale().raw().toBuffer({ resolveWithObject: true })
  let darkest = 0
  for (let y = 0; y < framed.info.height; y++) if (framed.data[y * framed.info.width + 600] < framed.data[darkest * framed.info.width + 600]) darkest = y
  assert.ok(Math.abs(darkest / framed.info.height - 0.21) < 0.02, `horizon at ${darkest / framed.info.height}`)

  const photo = await jpeg(cabin('#7c4'))
  const good = await jpeg(cabin('#ccd'))
  // Taken from further back: the whole picture smaller, new edges around it.
  const back = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#333' } })
    .composite([{ input: await sharp(good).resize(960, 640).toBuffer(), left: 120, top: 150 }]).jpeg().toBuffer()
  assert.ok(await framingScore(photo, good) > 0.9, 'another outside, same cabin')
  assert.ok(await framingScore(photo, await sharp(good).resize(1264, 848, { fit: 'fill' }).toBuffer()) > 0.9, 'another size')
  assert.ok(await framingScore(photo, back) < 0.72, 'framed again')

  // The decor through the dashboard, same framing: seen without any reading.
  const through = await sharp(good).composite([{ input: { create: { width: 420, height: 100, channels: 3, background: '#eef' } }, left: 600, top: 350 }]).jpeg().toBuffer()
  assert.equal(await changedBelow(photo, good, 0.35), 0)
  assert.ok(await changedBelow(photo, through, 0.35) > 15)

  // Renders, then readings, in the order they are asked for.
  let images = 0
  const run = async (renders: Buffer[], readings: (object | null)[], timeoutMs = 200_000, lowest?: number) => {
    images = 0
    let read = 0
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const asksJson = !!JSON.parse(String(init.body)).generationConfig?.responseSchema
      if (asksJson && readings[read] === null) { read++; return new Response('overloaded', { status: 503 }) }
      const part = asksJson ? { text: JSON.stringify(readings[read++]) } : { inlineData: { mimeType: 'image/jpeg', data: renders[images++].toString('base64') } }
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [part] }, finishReason: 'STOP' }] }), { status: 200 })
    }) as typeof fetch
    const image = { data: photo.toString('base64'), mimeType: 'image/jpeg' }
    return swapOutsideChecked(lowest, 'key', image, image, undefined, { timeoutMs })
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
  await run([through, good], [clean], 200_000, 0.35)
  assert.equal(images, 2, 'the cabin changed under the windows: drawn once more')
  console.log('OK : habitacle comparé à la photo (cadrage, décor sur la voiture, un seul nouvel essai) ; horizon du décor à hauteur des vitres')
}
main().catch(err => { console.error(err); process.exit(1) })
