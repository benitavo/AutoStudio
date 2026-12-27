// Offline checks of the comparison between a photo of the inside and its render
// (cabin-check.server.ts). Gemini is replaced by a fake fetch: no network, no cost.
//   npm run check:cabin
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { CAR_BACKGROUNDS } from '../src/lib/carBackgrounds'
import { cameraAxes, FOCAL, solvePose, yawOfView, type CabinAxis, type CabinEdge, type CabinPose } from '../src/lib/cabin-pose.server'
import { putLogoOutside } from '../src/lib/logo-wall.server'
import { bandFromBoxes, cutPanorama, decorFromCabin, OWN_HORIZON, frameOutside, horizonOf, outsideCrop } from '../src/lib/outside-view.server'
import { CABIN_CHANGED, changedBelow, framingScore, swapOutsideChecked } from '../src/lib/cabin-check.server'

// A drawn cabin: a window above, a dashboard, a wheel and seats below.
const cabin = (outside: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
  <rect width="1200" height="800" fill="#333"/><path d="M80 40H1120L1000 280H200Z" fill="${outside}"/>
  <rect x="150" y="330" width="900" height="130" fill="#555"/><circle cx="380" cy="470" r="120" fill="none" stroke="#aaa" stroke-width="22"/>
  <rect x="600" y="360" width="140" height="180" fill="#888"/><circle cx="670" cy="600" r="30" fill="#ddd"/>
  <path d="M60 800V600Q200 540 340 800Z" fill="#777"/><path d="M820 800Q960 520 1140 640V800Z" fill="#999"/></svg>`)
const jpeg = (svg: Buffer) => sharp(svg).jpeg().toBuffer()

/** Edges of a cabin seen from a known camera, as a photo would show them. */
function edgesFrom(pose: { yaw: number; pitch: number; roll: number }, size: { width: number; height: number }): CabinEdge[] {
  const cam = cameraAxes(pose)
  const long = Math.max(size.width, size.height)
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const see = (p: number[]) => {
    const z = dot(p, cam.ahead)
    return z < 0.05 ? null : { x: 500 + 1000 * FOCAL * dot(p, cam.right) / z * long / size.width, y: 500 - 1000 * FOCAL * dot(p, cam.up) / z * long / size.height }
  }
  const out: CabinEdge[] = []
  const add = (axis: CabinAxis, a: number[], b: number[]) => {
    const [p, q] = [see(a), see(b)]
    if (p && q && [p, q].every(c => c.x > -300 && c.x < 1300 && c.y > -300 && c.y < 1300)) out.push({ axis, x0: Math.round(p.x), y0: Math.round(p.y), x1: Math.round(q.x), y1: Math.round(q.y) })
  }
  for (const side of [-0.8, 0.8]) for (const z of [-0.2, -0.5]) for (const y of [-1.2, -0.8, -0.4, 0, 0.4]) add('along', [side, y, z], [side, y + 0.5, z])
  for (const ahead of [-0.9, 0.9]) for (const z of [-0.25, -0.5]) for (const x of [-0.8, -0.4, 0, 0.4]) add('across', [x, ahead, z], [x + 0.4, ahead, z])
  return out
}

async function main() {
  // Every decor can be seen all round, 105 degrees high.
  for (const { slug } of CAR_BACKGROUNDS) {
    const { width, height } = await sharp(`public/background/angles/${slug}/cabine.jpg`).metadata()
    assert.ok(width === 4096 && Math.abs(height! - 4096 * 105 / 360) < 4, `${slug}: ${width} x ${height}`)
  }
  // The dealer's logo on a wall seen through the glass: whole beside a pillar, the right way
  // round; none on the windows of the showroom, nor through too small a gap.
  const flag = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="150" height="100" fill="#f00"/><rect x="150" width="150" height="100" fill="#00f"/></svg>')
  const frame = { width: 1200, height: 900 }
  const glass = { left: 0.3, top: 0.05, right: 0.8, bottom: 0.4 }
  // The photo is all magenta; the render keeps of it a slanted pillar across the glass.
  const magenta = await sharp({ create: { ...frame, channels: 3, background: '#f0f' } }).jpeg().toBuffer()
  const pillar = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><polygon points="480,0 540,0 640,500 580,500" fill="#f0f"/></svg>')
  const rendered = async (slug: string, pose: CabinPose) => sharp(await decorFromCabin(slug, pose, frame)).composite([{ input: pillar }]).jpeg({ quality: 95 }).toBuffer()
  for (const [slug, yaw] of [['showroom-lumiere', 80], ['showroom-nuit', 0], ['showroom-nuit', 170], ['studio-blanc', -60], ['studio-noir', 45]] as const) {
    const pose = { yaw, pitch: 15, roll: 0 }
    const signed = await putLogoOutside(await rendered(slug, pose), magenta, flag, slug, pose, [glass])
    assert.ok(signed, `${slug} ${yaw}: a sign`)
    const { data, info } = await sharp(signed).raw().toBuffer({ resolveWithObject: true })
    const [red, blue]: [number[], number[]] = [[], []]
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const [r, g, b] = data.subarray((y * info.width + x) * 3)
      const colour = r > 180 && g < 70 && b < 70 ? red : b > 180 && r < 70 && g < 70 ? blue : null
      if (!colour) continue
      colour.push(x)
      assert.ok(x > glass.left * 1200 - 2 && x < glass.right * 1200 + 2 && y > glass.top * 900 - 2 && y < glass.bottom * 900 + 2, `${slug} ${yaw}: whole in the glass`)
    }
    // On one side of the pillar only, whose left edge runs from 480 to 580 and right from 540 to 640.
    const xs = [...red, ...blue]
    assert.ok(xs.every(x => x < 575) || xs.every(x => x > 540), `${slug} ${yaw}: not across the pillar`)
    const mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length
    assert.ok(red.length > 800 && blue.length > 800 && mean(red) < mean(blue), `${slug} ${yaw}: whole and the right way round`)
  }
  const left = { yaw: -80, pitch: 15, roll: 0 }
  assert.equal(await putLogoOutside(await rendered('showroom-lumiere', left), magenta, flag, 'showroom-lumiere', left, [glass]), null, 'no sign on a window')
  assert.equal(await putLogoOutside(await rendered('studio-noir', left), magenta, flag, 'studio-noir', left, [{ left: 0.4, top: 0.1, right: 0.46, bottom: 0.3 }]), null, 'no sign in a small gap')
  // A post 30 degrees to the right and the horizon, seen from two cameras.
  const [W, H] = [1440, 420]
  const round = { data: Buffer.alloc(W * H * 3, 255), width: W, height: H }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(x - (180 + 30) * 4) < 4 || Math.abs(y - 45 * 4) < 4) round.data.fill(0, (y * W + x) * 3, (y * W + x) * 3 + 3)
  for (const yaw of [30, 10]) {
    const cut = await sharp(await cutPanorama(round, { yaw, pitch: 15, roll: 0 }, { width: 1200, height: 900 })).greyscale().raw().toBuffer({ resolveWithObject: true })
    const dark = (x: number, y: number) => cut.data[(Math.round(y) * cut.info.width + Math.round(x)) * cut.info.channels] < 90
    const rad = Math.PI / 180
    const f = FOCAL * 1200
    assert.ok(dark(100, 450 - f * Math.tan(15 * rad)) && dark(1100, 450 - f * Math.tan(15 * rad)), 'the horizon level, 15 degrees above the middle')
    // Along the horizon, at the post's own direction.
    const depth = Math.cos((30 - yaw) * rad) * Math.cos(15 * rad)
    assert.ok(dark(600 + f * Math.sin((30 - yaw) * rad) / depth, 450 - f * Math.cos((30 - yaw) * rad) * Math.sin(15 * rad) / depth), `the post from ${yaw}`)
  }

  // The camera's angles come back from the cabin's edges, from a first sight 20 degrees off and with
  // one edge wrong.
  for (const size of [{ width: 1600, height: 1200 }, { width: 1200, height: 1600 }]) {
    for (const [yaw, pitch, roll] of [[0, 12, 0], [-52, 20, 0], [38, 15, 3], [90, 10, -2], [-120, 12, 0]]) {
      const edges = edgesFrom({ yaw, pitch, roll }, size)
      assert.ok(edges.length >= 3, `edges in sight at ${yaw}`)
      const horizon = 0.5 - Math.tan(pitch * Math.PI / 180) * FOCAL * Math.max(size.width, size.height) / size.height
      const { pose } = solvePose([...edges, { axis: 'along', x0: 100, y0: 100, x1: 300, y1: 700 }], yaw + 20, horizon + 0.03, size)
      assert.ok(Math.abs(pose.yaw - yaw) <= 6 && Math.abs(pose.roll - roll) <= 3, `yaw ${yaw}: ${JSON.stringify(pose)}`)
    }
  }
  assert.equal(solvePose([], -42, 0.2, { width: 4, height: 3 }).pose.yaw, -42, 'no edge: the first sight')
  assert.deepEqual(['arriere', 'profil-gauche', 'profil-droit', 'avant'].map(yawOfView), [0, 90, -90, 180])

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
      const c = outsideCrop(1200, 900, ratio, OWN_HORIZON, to)
      assert.ok(c.left >= 0 && c.top >= 0 && c.left + c.width <= 1200 && c.top + c.height <= 901, 'inside the picture')
      assert.ok(Math.abs(c.width / c.height - ratio) < 0.01, 'the ratio of the photo')
      assert.ok(Math.abs((OWN_HORIZON * 900 - c.top) / c.height - to) < 0.01, 'the horizon where asked')
    }
  }
  // On pixels: a line drawn at the decor's horizon comes out at the windows' height.
  const lined = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#fff"/><rect y="${OWN_HORIZON * 900 - 3}" width="1200" height="6" fill="#000"/></svg>`)).jpeg().toBuffer()
  const framed = await sharp(await frameOutside(lined, { width: 3000, height: 2000 }, { top: 0.1, bottom: 0.3, lowest: 0.3 }, OWN_HORIZON)).greyscale().raw().toBuffer({ resolveWithObject: true })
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
