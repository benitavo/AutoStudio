// Offline checks of the black-band crop (letterbox.server.ts): a phone screenshot loses its bands,
// an ordinary photo, even a dark one, is sent untouched. No network. Usage: npm run check:letterbox
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { cropLetterbox, keptSpan } from '../src/lib/letterbox.server'

let failed = 0
async function check(name: string, fn: () => void | Promise<void>) {
  try { await fn(); console.log(`✓ ${name}`) } catch (err) { failed++; console.log(`✗ ${name}\n  ${err instanceof Error ? err.stack : err}`) }
}

/** A grey photo of w×h between black bands of `band` pixels above and below, with a little white text in the top band. */
async function screenshot(w: number, h: number, band: number) {
  const photo = await sharp({ create: { width: w, height: h - 2 * band, channels: 3, background: '#7a8a99' } }).png().toBuffer()
  const label = await sharp({ create: { width: 20, height: 6, channels: 3, background: '#ffffff' } }).png().toBuffer()
  return (await sharp({ create: { width: w, height: h, channels: 3, background: '#000000' } })
    .composite([{ input: photo, top: band, left: 0 }, { input: label, top: 10, left: w / 2 - 10 }])
    .jpeg({ quality: 95 }).toBuffer()).toString('base64')
}

async function main() {
  await check('the longest run of content is kept', () => {
    const b = (s: string) => [...s].map(c => c === '#')
    assert.deepEqual(keptSpan(b('###..........###')), [3, 13])
    assert.deepEqual(keptSpan(b('##.##........###')), [5, 13]) // a text line inside a band is not the photo
  })
  await check('nothing to cut: no band, or bands too thin', () => {
    assert.equal(keptSpan(Array(100).fill(false)), null)
    assert.equal(keptSpan([true, ...Array(98).fill(false), true]), null)
  })
  await check('a phone screenshot (360×800, photo 360×270) loses its bands', async () => {
    const out = await cropLetterbox(await screenshot(360, 800, 265))
    assert.ok(out)
    const { width, height } = await sharp(Buffer.from(out.base64, 'base64')).metadata()
    assert.equal(width, 360)
    assert.ok(Math.abs((height ?? 0) - 270) <= 6, `height ${height}`)
  })
  await check('an ordinary photo is sent as it is', async () => {
    const plain = (await sharp({ create: { width: 800, height: 600, channels: 3, background: '#556677' } }).jpeg().toBuffer()).toString('base64')
    assert.equal(await cropLetterbox(plain), null)
  })
  await check('a dark photo that is not pure black keeps its top', async () => {
    const dark = (await sharp({ create: { width: 800, height: 600, channels: 3, background: '#1a1a1a' } }).jpeg().toBuffer()).toString('base64')
    assert.equal(await cropLetterbox(dark), null)
  })
  await check('an unreadable image is sent as it is', async () => {
    assert.equal(await cropLetterbox(Buffer.from('not an image').toString('base64')), null)
  })
  if (failed) { console.error(`\n${failed} check(s) failed`); process.exit(1) }
  console.log('\nletterbox: all checks passed')
}
main()
