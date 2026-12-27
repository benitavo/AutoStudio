import sharp from 'sharp'
import { cameraAxes, FOCAL as CABIN_FOCAL, type CabinPose, type Size } from './cabin-pose.server'
import type { CarBackground } from './carBackgrounds'
import type { Opening } from './outside-view.server'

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
const SIGN: Record<CarBackground['slug'], { z: number; width: number; height: number }> = {
  'showroom-lumiere': { z: 3.28, width: 3.4, height: 0.95 },
  'showroom-nuit': { z: 3.25, width: 3.4, height: 1.1 },
  'studio-blanc': { z: 3.0, width: 3.2, height: 1.1 },
  'studio-noir': { z: 2.8, width: 3.2, height: 1.1 },
}

// Seen from inside the car (outside-view.server.ts), the camera is in the middle of the room and may
// look at any wall, so the sign goes where it shows through the glass. The walls that can carry one,
// from and to in metres along the wall: no window nor glazed office, nor the rounded corners of the
// studios. `low`: the lowest a sign may reach, above the studios' curved foot.
const CABIN_EYE = 1.2
const CABIN_WALLS: Record<CarBackground['slug'], { low: number; walls: [keyof typeof WALLS, number, number][] }> = {
  'showroom-lumiere': { low: 0.9, walls: [['+x', -7.5, 7.5], ['-y', -4, 7.5], ['+y', -3.8, 0.4]] },
  'showroom-nuit': { low: 0.9, walls: [['+x', -7.5, 7.5], ['-y', -4, 7.5], ['+y', -4, 7.5]] },
  'studio-blanc': { low: 1.4, walls: [['+x', -6.4, 6.4], ['-x', -6.4, 6.4], ['-y', -5.4, 5.4], ['+y', -5.4, 5.4]] },
  'studio-noir': { low: 1.1, walls: [['+x', -7.4, 7.4], ['-x', -7.4, 7.4], ['-y', -6.4, 6.4], ['+y', -6.4, 6.4]] },
}
/** Below this share of the photo's long side, a sign could not be read. */
const READABLE = 0.1
const PAD = 0.16

type Vec = [number, number, number]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec): Vec => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n] }

interface Camera { at: Vec; forward: Vec; right: Vec; up: Vec }
/** Centre and largest size of a sign, in metres. */
interface Sign { wall: keyof typeof WALLS; along: number; z: number; width: number; height: number }

/** A point of a wall as the camera sees it, from the middle of the picture, or null behind it. */
function sight(cam: Camera, focal: number, wall: keyof typeof WALLS, along: number, z: number): [number, number] | null {
  const p: Vec = wall[1] === 'x' ? [WALLS[wall], along, z] : [along, WALLS[wall], z]
  const d: Vec = [p[0] - cam.at[0], p[1] - cam.at[1], p[2] - cam.at[2]]
  const depth = dot(d, cam.forward)
  return depth < 0.5 ? null : [(focal * dot(d, cam.right)) / depth, (-focal * dot(d, cam.up)) / depth]
}

function camera(azimuth: number): Camera {
  const a = (azimuth * Math.PI) / 180
  const at: Vec = [-DISTANCE * Math.sin(a), DISTANCE * Math.cos(a), EYE]
  const forward = unit([-at[0], -at[1], AIM - EYE])
  const right = unit(cross(forward, [0, 0, 1]))
  return { at, forward, right, up: cross(right, forward) }
}

const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** The logo as the model receives it beside the room: a PNG, whatever was uploaded (SVG included),
 *  on a plain ground when it is transparent, so that a white logo is not sent on white. */
export async function logoPicture(logo: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(logo, { density: 300 }).resize({ width: 1024, height: 1024, fit: 'inside' }).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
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

type Art = Awaited<ReturnType<typeof artOf>>
async function artOf(logo: Buffer) {
  // Transparent margins off first, so the logo itself fills the sign (a plain colour stays: it is
  // part of the logo).
  const trimmed = await sharp(logo, { density: 300 }).ensureAlpha().trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer().catch(() => logo)
  return sharp(trimmed, { density: 300 })
    .resize({ width: 480, height: 320, fit: 'inside' }).ensureAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
}

/** The logo on the wall of a decor seen from one side of the car. Returns a JPEG. */
export async function putLogoOnWall(room: Buffer, logo: Buffer, slug: string, view: string): Promise<Buffer> {
  const spot = SPOTS[view]
  const sign = SIGN[slug as CarBackground['slug']]
  if (!spot || !sign) throw new Error(`Pas de mur pour le logo : ${slug}/${view}`)
  return hang(room, await artOf(logo), camera(spot.azimuth), { ...sign, wall: spot.wall, along: spot.along })
}

/** The same on a wall seen through the glass of a photo of the inside, once the render is made: what
 *  the model left of the photo hides the sign, so it is drawn exactly, whole or not at all. Asked to
 *  copy it, the model let the pillars cut the name (2026-12-27). `clear`: the windows, as read on the
 *  photo. Null when no wall that can carry a sign shows well enough through them. */
export async function putLogoOutside(render: Buffer, photo: Buffer, logo: Buffer, slug: string, pose: CabinPose, clear: Opening[]): Promise<Buffer | null> {
  const art = await artOf(logo)
  const { ahead, right, up } = cameraAxes(pose)
  const cam: Camera = { at: [0, 0, CABIN_EYE], forward: ahead, right, up }
  const outside = await outsideOf(render, photo)
  const sign = signOutside(cam, slug, outside, clear, art.info.width / art.info.height)
  return sign && hang(render, art, cam, sign, CABIN_FOCAL * Math.max(1, outside.height / outside.width))
}

const MASK_SIDE = 480
/** Difference with the photo, out of 255, from which a spot of the render is the decor. */
const REPLACED = 24
/** Share of the sign's place that must be decor: a pillar or a mirror takes more than the rest. */
const WHOLE = 0.985

/** Where the render no longer shows the photo. `share`: how much of a rectangle, in pixels, that is. */
interface Outside extends Size { share: (x0: number, y0: number, x1: number, y1: number) => number }

async function outsideOf(render: Buffer, photo: Buffer): Promise<Outside> {
  const { data: after, info: { width, height } } = await sharp(render).resize({ width: MASK_SIDE, height: MASK_SIDE, fit: 'inside' }).removeAlpha().toColourspace('srgb').blur(0.8).raw().toBuffer({ resolveWithObject: true })
  const before = await sharp(await sharp(photo).rotate().toBuffer()).resize({ width, height, fit: 'fill' }).removeAlpha().toColourspace('srgb').blur(0.8).raw().toBuffer()
  // Summed over the rectangles from the top left corner.
  const sums = new Uint32Array((width + 1) * (height + 1))
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3
    const replaced = Math.max(Math.abs(after[i] - before[i]), Math.abs(after[i + 1] - before[i + 1]), Math.abs(after[i + 2] - before[i + 2])) > REPLACED
    const at = (y + 1) * (width + 1) + x + 1
    sums[at] = (replaced ? 1 : 0) + sums[at - 1] + sums[at - width - 1] - sums[at - width - 2]
  }
  return {
    width, height,
    share: (x0, y0, x1, y1) => {
      const [a, b] = [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0))]
      const [c, d] = [Math.min(width, Math.ceil(x1)), Math.min(height, Math.ceil(y1))]
      if (c <= a || d <= b) return 0
      const at = (x: number, y: number) => sums[y * (width + 1) + x]
      return (at(c, d) - at(a, d) - at(c, b) + at(a, b)) / ((c - a) * (d - b))
    },
  }
}

/** The place where the sign shows largest, hidden by nothing of the car. */
function signOutside(cam: Camera, slug: string, photo: Outside, clear: Opening[], ratio: number): Sign | null {
  const room = CABIN_WALLS[slug as CarBackground['slug']]
  if (!room) return null
  const long = Math.max(photo.width, photo.height)
  const [w, h] = [photo.width / long, photo.height / long]
  const isWhole = (quad: [number, number][]) => {
    const xs = quad.map(c => c[0] * long + photo.width / 2)
    const ys = quad.map(c => c[1] * long + photo.height / 2)
    return photo.share(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)) >= WHOLE
  }
  let best: Sign | null = null
  let most = 0
  for (const o of clear) {
    // A little air around the sign.
    const [mx, my] = [(o.right - o.left) * 0.04, (o.bottom - o.top) * 0.06]
    const [x0, x1, y0, y1] = [(o.left + mx - 0.5) * w, (o.right - mx - 0.5) * w, (o.top + my - 0.5) * h, (o.bottom - my - 0.5) * h]
    for (const [wall, from, to] of room.walls) {
      for (let width = Math.min(3.4, 1.3 * ratio); width >= 0.6; width *= 0.9) {
        const height = width / ratio
        const [a, b] = [width / 2 + PAD, height / 2 + PAD]
        for (let along = from + a; along <= to - a; along += 0.2) {
          for (let z = room.low + b; z + b <= 3.8; z += 0.1) {
            const corners = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([i, j]) => sight(cam, CABIN_FOCAL, wall, along + i, z + j))
            if (!corners.every(c => c && c[0] >= x0 && c[0] <= x1 && c[1] >= y0 && c[1] <= y1)) continue
            const [p, q, r, s] = corners as [number, number][]
            const area = Math.abs((r[0] - p[0]) * (s[1] - q[1]) - (s[0] - q[0]) * (r[1] - p[1])) / 2
            if (area > most && Math.hypot(q[0] - p[0], q[1] - p[1]) >= READABLE && isWhole([p, q, r, s])) { most = area; best = { wall, along, z, width, height } }
          }
        }
      }
    }
  }
  return best
}

/** Draws the logo on a wall of the picture. `focal`: in picture widths. */
async function hang(room: Buffer, art: Art, cam: Camera, sign: Sign, focal = FOCAL): Promise<Buffer> {
  const { width: lw, height: lh } = art.info
  const { data: pixels, info } = await sharp(room).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H } = info

  const metres = Math.min(sign.width / lw, sign.height / lh) // per logo pixel
  const halfW = (lw * metres) / 2
  const halfH = (lh * metres) / 2
  const pad = PAD
  const axis = sign.wall[1] === 'x' ? 0 : 1
  const other = 1 - axis
  // Reading direction: the way along the wall that runs to the right of the picture.
  const way = cam.right[other] > 0 ? 1 : -1

  const project = (s: number, z: number) => {
    const [x, y] = sight(cam, focal * W, sign.wall, sign.along + way * s, z)!
    return [W / 2 + x, H / 2 + y]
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
  const opaque = cover > 0.97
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
        const px = (x + ((r % RAYS) + 0.5) / RAYS - W / 2) / (focal * W)
        const py = (H / 2 - y - (Math.floor(r / RAYS) + 0.5) / RAYS) / (focal * W)
        const ray = cam.forward.map((f, i) => f + cam.right[i] * px + cam.up[i] * py)
        const t = (WALLS[sign.wall] - cam.at[axis]) / ray[axis]
        if (t <= 0) continue
        sample(way * (cam.at[other] + t * ray[other] - sign.along), cam.at[2] + t * ray[2] - sign.z, one)
        for (let c = 0; c < 4; c++) sum[c] += one[c] / (RAYS * RAYS)
      }
      if (sum[3] === 0) continue
      const i = (y * W + x) * 3
      for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(Math.min(255, sum[c] + pixels[i + c] * (1 - sum[3])))
    }
  }
  return sharp(pixels, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer()
}
