import sharp from 'sharp'
import { generateJson, KNOWLEDGE_MODEL } from './gemini'
import type { Opening } from './outside-view.server'

// Which way the camera looks inside the car, for a photo of the inside whose outside becomes the
// decor. The decor was first sent from one of eight sides; a photo taken half across a cabin got a
// wall seen head-on, and the car looked parked askew in the room (Antoine, 2026-12-27). The angle is
// now measured on the photo itself: the edges of the cabin that run along the car and across it
// meet at two vanishing points, which give the camera's angles to a few degrees.
// Angles in degrees. yaw: 0 straight ahead over the bonnet, 90 towards the car's right side, -90 its
// left, 180 the rear. pitch: positive when looking down. roll: positive when the picture leans right.

export interface CabinPose { yaw: number; pitch: number; roll: number }
export type CabinAxis = 'along' | 'across' | 'up'
/** An edge of the cabin on the photo, in thousandths of its width and height. */
export interface CabinEdge { axis: CabinAxis; x0: number; y0: number; x1: number; y1: number }
export interface Size { width: number; height: number }

/** Focal length over the picture's long side: a phone's main camera, 26 mm for 36. */
export const FOCAL = 26 / 36
const RAD = Math.PI / 180

type Vec = [number, number, number]
const AXES: Record<CabinAxis, Vec> = { along: [0, 1, 0], across: [1, 0, 0], up: [0, 0, 1] }
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** The camera's right, up and forward directions in the car's frame (x right, y ahead, z up). */
export function cameraAxes({ yaw, pitch, roll }: CabinPose): { right: Vec; up: Vec; ahead: Vec } {
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw * RAD), Math.cos(yaw * RAD), Math.sin(pitch * RAD), Math.cos(pitch * RAD), Math.sin(roll * RAD), Math.cos(roll * RAD)]
  const r: Vec = [cy, -sy, 0]
  const u: Vec = [sy * sp, cy * sp, cp]
  return {
    ahead: [sy * cp, cy * cp, -sp],
    right: [0, 1, 2].map(i => r[i] * cr - u[i] * sr) as Vec,
    up: [0, 1, 2].map(i => r[i] * sr + u[i] * cr) as Vec,
  }
}

/** The yaw of a view of the decor (car-view.ts), when the photo's own could not be read. */
export function yawOfView(view: string): number {
  return ({ arriere: 0, 'trois-quarts-arriere-gauche': 42, 'profil-gauche': 90, avant: 180, 'profil-droit': -90, 'trois-quarts-arriere-droit': -42 } as Record<string, number>)[view] ?? 0
}

/** Beyond this an edge is a wrong one: it stops pulling. */
const WRONG = Math.sin(12 * RAD)

function misfit(edges: { axis: CabinAxis; mx: number; my: number; dx: number; dy: number; weight: number }[], pose: CabinPose): number {
  const cam = cameraAxes(pose)
  let sum = 0
  for (const e of edges) {
    const axis = AXES[e.axis]
    const z = dot(axis, cam.ahead)
    // From the middle of the edge towards the vanishing point of its direction.
    const vx = FOCAL * dot(axis, cam.right) - e.mx * z
    const vy = -FOCAL * dot(axis, cam.up) - e.my * z
    const length = Math.hypot(vx, vy)
    sum += e.weight * (length < 1e-6 ? 0 : Math.min(WRONG, Math.abs(e.dx * vy - e.dy * vx) / length))
  }
  return sum
}

/** How far the edges may move the camera from what was read at first sight. */
const YAW_REACH = 40
/** What a degree away from the first sight costs, against an edge's sine: only settles ties. */
const PULL = 0.0004

/** The angles that best explain the edges, near the first sight. `horizon`: its height in the photo as
 *  the windows suggest, 0 to 1 from the top. */
export function solvePose(edges: CabinEdge[], yaw: number, horizon: number, { width, height }: Size): { pose: CabinPose; misfit: number } {
  const long = Math.max(width, height)
  const [w, h] = [width / long, height / long]
  const pitch0 = Math.atan((0.5 - horizon) * h / FOCAL) / RAD
  const lines = edges.flatMap(e => {
    const dx = (e.x1 - e.x0) / 1000 * w
    const dy = (e.y1 - e.y0) / 1000 * h
    const length = Math.hypot(dx, dy)
    if (length < 0.05) return []
    return [{ axis: e.axis, mx: ((e.x0 + e.x1) / 2000 - 0.5) * w, my: ((e.y0 + e.y1) / 2000 - 0.5) * h, dx: dx / length, dy: dy / length, weight: Math.min(length, 0.4) }]
  })
  const total = lines.reduce((s, l) => s + l.weight, 0)
  const first = { yaw, pitch: pitch0, roll: 0 }
  if (total === 0) return { pose: first, misfit: 1 }
  const cost = (p: CabinPose) => misfit(lines, p) / total + PULL * (Math.abs(p.yaw - yaw) + 2 * Math.abs(p.pitch - pitch0) + 4 * Math.abs(p.roll))
  let best = first
  let least = cost(first)
  const search = (from: CabinPose, reach: CabinPose, step: number) => {
    for (let y = from.yaw - reach.yaw; y <= from.yaw + reach.yaw; y += step) {
      for (let p = from.pitch - reach.pitch; p <= from.pitch + reach.pitch; p += step) {
        for (let r = from.roll - reach.roll; r <= from.roll + reach.roll; r += step) {
          const pose = { yaw: y, pitch: p, roll: r }
          const c = cost(pose)
          if (c < least) { least = c; best = pose }
        }
      }
    }
  }
  // A phone is held about level: a stronger lean comes from misread edges.
  search(first, { yaw: YAW_REACH, pitch: 16, roll: 4 }, 4)
  search(best, { yaw: 4, pitch: 4, roll: 2 }, 1)
  return { pose: { ...best, yaw: ((best.yaw + 540) % 360) - 180 }, misfit: misfit(lines, best) / total }
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    yaw: { type: 'INTEGER' },
    edges: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          part: { type: 'STRING' },
          axis: { type: 'STRING', enum: ['along', 'across', 'up'] },
          from: { type: 'ARRAY', items: { type: 'INTEGER' } },
          to: { type: 'ARRAY', items: { type: 'INTEGER' } },
        },
        required: ['part', 'axis', 'from', 'to'],
      },
    },
    clear: { type: 'ARRAY', items: { type: 'OBJECT', properties: { box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } } } } },
  },
  required: ['yaw', 'edges', 'clear'],
}

const PROMPT = `This photo was taken inside a vehicle, or into it through an open door or boot. Work out which way
the camera looks relative to the vehicle, whose front is where its windscreen and bonnet are. Left and
right are the vehicle's own, as for someone sitting in it.
Answer in JSON:
- yaw: the horizontal direction the camera looks in, in degrees: 0 straight ahead through the
  windscreen, 45 ahead and to the right, 90 straight across to the right side, 135 back and to the
  right, 180 to the rear, -45 ahead and to the left, -90 straight across to the left side, -135 back
  and to the left. From the right-hand seat towards the steering wheel of a left-hand-drive car, for
  instance, it is about -45. Go by what fills the middle of the picture: the centre of the dashboard,
  seen square on, is near 0; the steering wheel with a front door behind it is 45 to 70 to that side;
  a door seen square on is 90 to its side.
- edges: 6 to 12 long, straight, clearly visible edges of the vehicle, each with the part it belongs to,
  its two ends as [y, x] normalized to 0-1000, and its real direction in the vehicle:
  "along" when it runs from rear to front (door sill, lower edge of a side window, armrest or trim line
  of a door, side of the centre console, side of the roof, edge of the boot floor along the car);
  "across" when it runs from one side to the other (base or top of the windscreen, dashboard top edge or
  trim line, row of vents, top of a bench, edge of the boot floor across the car);
  "up" when it is vertical in the vehicle (side of a centre screen or stack that stands upright).
  Leave out curved or slanted parts, such as windscreen pillars, seat backs and the steering wheel.
- clear: for each large window or opening, the largest upright rectangle through which only the outside
  is seen: no pillar, mirror, headrest, wiper, sticker, steering wheel or dashboard inside it, not even
  in a corner. As box_2d = [ymin, xmin, ymax, xmax], normalized to 0-1000. At most 4, largest first.`

const SIDE = 1024
/** The better reader, left to think at length, had not answered after 45 s: it is asked to think
 *  little. The quick one, asked at the same time, stands in for it. */
const TIMEOUT_MS = 45_000
const QUICK_TIMEOUT_MS = 25_000

const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && n >= 0 && n <= 1000)

/** `clear`: where only the outside shows, 0 to 1 from the left and the top. `careful`: by the better reader. */
export interface PoseReading { yaw: number; edges: CabinEdge[]; clear: Opening[]; careful: boolean }

/** Null when the reading did not answer. */
export async function readCabinPose(apiKey: string, photo: Buffer): Promise<PoseReading | null> {
  let small: Buffer
  try {
    small = await sharp(photo).rotate().resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
  } catch {
    return null
  }
  const parts = [{ text: PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: small.toString('base64') } }]
  const quick = generateJson(apiKey, parts, SCHEMA, { timeoutMs: QUICK_TIMEOUT_MS })
  const careful = parseReading(await generateJson(apiKey, parts, SCHEMA, { timeoutMs: TIMEOUT_MS, model: KNOWLEDGE_MODEL, thinking: 'LOW' }), true)
  return careful ?? parseReading(await quick, false)
}

function parseReading(json: unknown, careful: boolean): PoseReading | null {
  const answer = json as { yaw?: unknown; edges?: unknown; clear?: unknown } | null
  if (typeof answer?.yaw !== 'number' || Math.abs(answer.yaw) > 360) return null
  const edges = (Array.isArray(answer.edges) ? answer.edges : []).flatMap((e: { axis?: unknown; from?: unknown; to?: unknown } | null) =>
    e && (e.axis === 'along' || e.axis === 'across' || e.axis === 'up') && pair(e.from) && pair(e.to)
      ? [{ axis: e.axis as CabinAxis, y0: e.from[0], x0: e.from[1], y1: e.to[0], x1: e.to[1] }]
      : [])
  const clear = (Array.isArray(answer.clear) ? answer.clear : []).flatMap((c: { box_2d?: unknown } | null) => {
    const box = c?.box_2d
    if (!Array.isArray(box) || box.length !== 4 || !box.every(n => typeof n === 'number' && n >= 0 && n <= 1000)) return []
    const [top, left, bottom, right] = box.map(n => n / 1000)
    return right > left && bottom > top ? [{ left, top, right, bottom }] : []
  })
  return { yaw: answer.yaw, edges, clear, careful }
}
