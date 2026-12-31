// Offline check of what a render must not change in the dealer's photo: the colour of the car
// (paint-color.server.ts), the photo itself when its place is made larger (film-frame.server.ts),
// and the shape of a logo saved on white (logo-wall.server.ts). No network, no cost.
//   npm run check:car-kept
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { keepPhoto, toFilmFrame } from '../src/lib/film-frame.server'
import { withoutWhiteGround } from '../src/lib/logo-wall.server'
import { keepPaint } from '../src/lib/paint-color.server'

const box = { x0: 0.2, y0: 0.3, x1: 0.8, y1: 0.75 }
/** A car as a block of paint, in front of a wall. */
const scene = (paint: string, wall: string) => sharp({ create: { width: 800, height: 600, channels: 3, background: wall } })
  .composite([{ input: { create: { width: 480, height: 270, channels: 3, background: paint } }, left: 160, top: 180 }]).png().toBuffer()
const pixel = async (image: Buffer, x: number, y: number) => [...await sharp(image).extract({ left: x, top: y, width: 1, height: 1 }).removeAlpha().raw().toBuffer()]
const spread = (p: number[]) => Math.max(...p) - Math.min(...p)

async function main() {
  // A grey car that came back brown in front of wood is grey again; the wood stays wood.
  const photo = await scene('#6a6d70', '#90a0b0')
  const brown = await keepPaint(photo, box, { data: await scene('#76685a', '#b98a55'), mimeType: 'image/png' }, async () => box)
  assert.ok(brown.corrected && brown.drift! > 5)
  assert.ok(spread(await pixel(brown.image, 400, 300)) < 14, 'grey again')
  assert.deepEqual(await pixel(brown.image, 40, 40), [0xb9, 0x8a, 0x55], 'the wall is untouched')
  // A car drawn smaller than its box, or one its wall hides, colours nothing around it.
  const wide = { x0: 0.05, y0: 0.05, x1: 0.95, y1: 0.95 }
  const loose = await keepPaint(photo, box, { data: await scene('#76685a', '#b98a55'), mimeType: 'image/png' }, async () => wide)
  assert.deepEqual(await pixel(loose.image, 90, 90), [0xb9, 0x8a, 0x55], 'no coloured rectangle')
  assert.equal((await keepPaint(photo, box, { data: await scene('#76685a', '#77695b'), mimeType: 'image/png' }, async () => box)).corrected, false, 'a wall of its own hue')
  // The light of the room alone changes nothing, and a red car stays as red as it was.
  assert.equal((await keepPaint(photo, box, { data: await scene('#55585a', '#b98a55'), mimeType: 'image/png' }, async () => box)).corrected, false)
  assert.equal((await keepPaint(await scene('#a01818', '#90a0b0'), box, { data: await scene('#a01818', '#fff'), mimeType: 'image/png' }, async () => box)).corrected, false)
  assert.equal((await keepPaint(photo, null, { data: photo, mimeType: 'image/png' }, async () => null)).drift, null)

  // A photo made taller keeps its own pixels, unless the model moved them.
  const canvas = await toFilmFrame(photo, box, 'vertical')
  assert.equal(canvas.width / canvas.height, 9 / 16)
  assert.ok(canvas.car && canvas.car.x1 - canvas.car.x0 > 0.8 && canvas.car.x1 <= 0.96, 'the whole car across the film')
  const drawn = await sharp({ create: { width: 900, height: 1600, channels: 3, background: '#94a2b0' } })
    .composite([{ input: { create: { width: 780, height: 440, channels: 3, background: '#6e7072' } }, left: 60, top: 450 }]).png().toBuffer()
  const laid = await keepPhoto(drawn, canvas)
  assert.ok(laid.kept)
  const middle = await pixel(laid.image, canvas.width >> 1, Math.round(((canvas.car!.y0 + canvas.car!.y1) / 2) * canvas.height))
  assert.ok(middle.every((v, i) => Math.abs(v - [0x6a, 0x6d, 0x70][i]) < 5), 'the photo is laid back')
  assert.ok((await pixel(laid.image, 20, 20)).every((v, i) => Math.abs(v - [0x90, 0xa0, 0xb0][i]) < 8), 'the rest takes its tone')
  assert.equal((await keepPhoto(await scene('#101010', '#202020'), canvas)).kept, false)

  // A green disc saved on a white square loses the square, not the white inside it.
  const disc = (ground: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${ground}"/><circle cx="200" cy="200" r="190" fill="#1f5b35"/><circle cx="200" cy="200" r="60" fill="#fff"/></svg>`)).png().toBuffer()
  const alpha = async (logo: Buffer, x: number, y: number) => { const { width = 0, height = 0 } = await sharp(logo).metadata(); return (await sharp(logo).extract({ left: Math.round(x * width), top: Math.round(y * height), width: 1, height: 1 }).raw().toBuffer())[3] }
  const freed = await withoutWhiteGround(await disc('#fff'))
  assert.equal(await alpha(freed, 0.02, 0.02), 0)
  assert.equal(await alpha(freed, 0.5, 0.5), 255)
  assert.equal(await alpha(freed, 0.2, 0.5), 255)
  assert.equal(await alpha(await withoutWhiteGround(await disc('#c02020')), 0.02, 0.02), 255, 'a coloured ground is the logo')
  console.log('car kept: OK')
}
main()
