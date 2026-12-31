import sharp from 'sharp'
import type { AngledBackground } from './carBackgrounds'

// The dealer's logo as a sign on the wall behind the car, when he asks for it. The rooms are 3D
// models seen from known places (scripts/marketing/decor_views.py): each pixel of the sign is
// found by casting the camera's ray onto the wall, so the logo has the wall's own perspective. The
// room then goes to the image model with its sign, and the logo itself beside it (carPrompts.ts):
// the car, the light and the shadows fall right around it. Unlike a logo in a corner
// (logo-overlay.server.ts), the model redraws it, so small letters may suffer.

// The camera of decor_views.py: metres, the car at the origin, its front towards +Y, its left -X.
const EYE = 1.3
const DISTANCE = 5.5
const AIM = 0.75
const FOCAL = 26 / 36 // in picture widths
const WALLS = { '-x': -8, '+x': 8, '-y': -9, '+y': 9 }

interface Spot {
  wall: keyof typeof WALLS
  /** Camera's place, in degrees from the car's front towards its left (VIEWS in decor_views.py). */
  azimuth: number
  /** Centre of the sign along the wall, in metres: where the car leaves the wall in sight. */
  along: number
}
const SPOTS: Record<string, Spot> = {
  'avant': { azimuth: 0, wall: '-y', along: 6 },
  'trois-quarts-avant-gauche': { azimuth: 42, wall: '+x', along: -2.6 },
  'profil-gauche': { azimuth: 90, wall: '+x', along: 0 },
  'trois-quarts-arriere-gauche': { azimuth: 138, wall: '+y', along: 0.9 },
  'arriere': { azimuth: 180, wall: '+y', along: 6 },
  'trois-quarts-arriere-droit': { azimuth: 222, wall: '+y', along: -0.4 },
  'profil-droit': { azimuth: 270, wall: '-x', along: 0 },
  'trois-quarts-avant-droit': { azimuth: 318, wall: '-y', along: 0 },
}
/** Height of the sign's centre, and its largest size: clear of the panelling, or of the studio's light. */
const SIGN: Record<AngledBackground['slug'], { z: number; width: number; height: number }> = {
  'showroom-lumiere': { z: 3.28, width: 3.4, height: 0.95 },
  'showroom-nuit': { z: 3.25, width: 3.4, height: 1.1 },
  'studio-blanc': { z: 3.0, width: 3.2, height: 1.1 },
  'studio-noir': { z: 2.8, width: 3.2, height: 1.1 },
}

type Vec = [number, number, number]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec): Vec => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n] }

function camera(azimuth: number) {
  const a = (azimuth * Math.PI) / 180
  const at: Vec = [-DISTANCE * Math.sin(a), DISTANCE * Math.cos(a), EYE]
  const forward = unit([-at[0], -at[1], AIM - EYE])
  const right = unit(cross(forward, [0, 0, 1]))
  return { at, forward, right, up: cross(right, forward) }
}

const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/**
 * A logo saved on a white square, freed of it: the white that touches the edges goes, the white
 * inside the logo stays. On a wall the square showed as a white card (31/12/2026). A coloured ground
 * is part of the logo, and so is a white one its drawing touches on every side.
 */
export async function withoutWhiteGround(logo: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(logo, { density: 300 }).resize({ width: 1024, height: 1024, fit: 'inside' }).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const whiteness = (i: number) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
  const corners = [0, w - 1, (h - 1) * w, h * w - 1]
  if (!corners.every(i => data[i * 4 + 3] > 250 && whiteness(i) > 238)) return sharp(data, { raw: info }).png().toBuffer()
  const seen = new Uint8Array(w * h)
  const queue: number[] = []
  const reach = (i: number) => { if (!seen[i] && whiteness(i) > 200) { seen[i] = 1; queue.push(i) } }
  for (let x = 0; x < w; x++) { reach(x); reach((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { reach(y * w); reach(y * w + w - 1) }
  while (queue.length) {
    const i = queue.pop()!
    // The soft edge of a letter keeps a part of its ink: no white rim, no jagged outline.
    data[i * 4 + 3] = Math.round(Math.min(1, (255 - whiteness(i)) / 55) * 255)
    if (whiteness(i) <= 215) continue
    const x = i % w
    if (x > 0) reach(i - 1)
    if (x < w - 1) reach(i + 1)
    if (i >= w) reach(i - w)
    if (i < (h - 1) * w) reach(i + w)
  }
  return sharp(data, { raw: info }).png().toBuffer()
}

/** The logo as the model receives it beside the room: a PNG, whatever was uploaded (SVG included),
 *  on a plain ground when it is transparent, so that a white logo is not sent on white. */
export async function logoPicture(logo: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(await withoutWhiteGround(logo)).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  return sharp(data, { raw: info }).flatten({ background: inkOf(data).ink > 150 ? '#3A3C40' : '#FFFFFF' }).png().toBuffer()
}

/** Mean luminance of what is drawn, and how much of the picture it covers. */
function inkOf(rgba: Buffer) {
  let ink = 0
  let cover = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255
    ink += luminance(rgba[i], rgba[i + 1], rgba[i + 2]) * a
    cover += a
  }
  if (cover === 0) throw new Error('Logo vide')
  return { ink: ink / cover, cover: cover / (rgba.length / 4) }
}

/** The logo on the wall of a decor seen from one side of the car. Returns a JPEG. */
export async function putLogoOnWall(room: Buffer, logo: Buffer, slug: string, view: string): Promise<Buffer> {
  const spot = SPOTS[view]
  const sign = SIGN[slug as AngledBackground['slug']]
  if (!spot || !sign) throw new Error(`Pas de mur pour le logo : ${slug}/${view}`)

  // Transparent margins off first, so the logo itself fills the sign (a plain colour stays: it is
  // part of the logo).
  const trimmed = await sharp(await withoutWhiteGround(logo)).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer().catch(() => logo)
  const art = await sharp(trimmed, { density: 300 })
    .resize({ width: 480, height: 320, fit: 'inside' }).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const { width: lw, height: lh } = art.info
  const { data: pixels, info } = await sharp(room).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H } = info

  const metres = Math.min(sign.width / lw, sign.height / lh) // per logo pixel
  const halfW = (lw * metres) / 2
  const halfH = (lh * metres) / 2
  const pad = 0.16
  const cam = camera(spot.azimuth)
  const axis = spot.wall[1] === 'x' ? 0 : 1
  const other = 1 - axis
  // Reading direction: the way along the wall that runs to the right of the picture.
  const way = cam.right[other] > 0 ? 1 : -1

  const project = (s: number, z: number) => {
    const p: Vec = [0, 0, z]
    p[axis] = WALLS[spot.wall]
    p[other] = spot.along + way * s
    const d: Vec = [p[0] - cam.at[0], p[1] - cam.at[1], p[2] - cam.at[2]]
    const k = (FOCAL * W) / dot(d, cam.forward)
    return [W / 2 + dot(d, cam.right) * k, H / 2 - dot(d, cam.up) * k]
  }
  const corners = [-1, 1].flatMap(i => [-1, 1].map(j => project(i * (halfW + pad), sign.z + j * (halfH + pad))))
  const [x0, x1] = [Math.max(0, Math.floor(Math.min(...corners.map(c => c[0])))), Math.min(W - 1, Math.ceil(Math.max(...corners.map(c => c[0]))))]
  const [y0, y1] = [Math.max(0, Math.floor(Math.min(...corners.map(c => c[1])))), Math.min(H - 1, Math.ceil(Math.max(...corners.map(c => c[1]))))]

  // A logo as dark or as light as the wall would vanish, and one over a window would be lost in the
  // garden: it then gets a plain board behind it.
  const { ink, cover } = inkOf(art.data)
  let wall = 0
  let squares = 0
  let n = 0
  for (let y = y0; y <= y1; y += 3) for (let x = x0; x <= x1; x += 3) { const i = (y * W + x) * 3; const l = luminance(pixels[i], pixels[i + 1], pixels[i + 2]); wall += l; squares += l * l; n++ }
  wall /= n
  const uneven = Math.sqrt(Math.max(0, squares / n - wall * wall)) > 30
  // A badge, a shield, a disc: solid enough to be a sign by itself.
  const opaque = cover > 0.6
  const board = !opaque && (uneven || Math.abs(ink - wall) < 90) ? (ink < 128 ? [238, 237, 234] : [30, 31, 34]) : null

  // The logo's colour at a point of the wall, premultiplied; the board under it.
  const sample = (s: number, z: number, out: number[]) => {
    out.fill(0)
    if (board && Math.abs(s) <= halfW + pad && Math.abs(z) <= halfH + pad) { out[0] = board[0]; out[1] = board[1]; out[2] = board[2]; out[3] = 1 }
    const u = (s + halfW) / metres
    const v = (halfH - z) / metres
    if (u < 0 || v < 0 || u >= lw || v >= lh) return
    const i = (Math.floor(v) * lw + Math.floor(u)) * 4
    const a = art.data[i + 3] / 255
    for (let c = 0; c < 3; c++) out[c] = art.data[i + c] * a + out[c] * (1 - a)
    out[3] = a + out[3] * (1 - a)
  }

  // Sixteen rays a pixel: the logo is larger than its picture on the wall.
  const RAYS = 4
  const one = [0, 0, 0, 0]
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sum = [0, 0, 0, 0]
      for (let r = 0; r < RAYS * RAYS; r++) {
        const px = (x + ((r % RAYS) + 0.5) / RAYS - W / 2) / (FOCAL * W)
        const py = (H / 2 - y - (Math.floor(r / RAYS) + 0.5) / RAYS) / (FOCAL * W)
        const ray = cam.forward.map((f, i) => f + cam.right[i] * px + cam.up[i] * py)
        const t = (WALLS[spot.wall] - cam.at[axis]) / ray[axis]
        if (t <= 0) continue
        sample(way * (cam.at[other] + t * ray[other] - spot.along), cam.at[2] + t * ray[2] - sign.z, one)
        for (let c = 0; c < 4; c++) sum[c] += one[c] / (RAYS * RAYS)
      }
      if (sum[3] === 0) continue
      const i = (y * W + x) * 3
      for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(Math.min(255, sum[c] + pixels[i + c] * (1 - sum[3])))
    }
  }
  return sharp(pixels, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer()
}
