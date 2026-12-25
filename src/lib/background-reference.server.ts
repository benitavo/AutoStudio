import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { CAR_BACKGROUNDS } from './carBackgrounds'
import { isCarView } from './car-view'

export interface BackgroundReference {
  base64: string
  mimeType: 'image/jpeg'
  view: string
}

// The room sent with the car. The model keeps the viewpoint of the room it gets (trials of
// 2026-12-14), so each decor is photographed from every side a car is (car-view.ts), at the height
// and distance of the guided shoot: the photo gets the picture taken from its own side. Read once
// per cold start and kept in memory.
const cache = new Map<string, Promise<BackgroundReference>>()

export function loadBackgroundReference(slug: string, view: string): Promise<BackgroundReference> {
  if (!CAR_BACKGROUNDS.some(b => b.slug === slug)) return Promise.reject(new Error(`Fond inconnu : ${slug}`))
  if (!isCarView(view)) return Promise.reject(new Error(`Angle inconnu : ${view}`))
  const key = `${slug}/${view}`
  const cached = cache.get(key)
  if (cached) return cached

  const promise = readFile(path.join(process.cwd(), 'public', 'background', 'angles', slug, `${view}.jpg`))
    .then(jpeg => ({ base64: jpeg.toString('base64'), mimeType: 'image/jpeg' as const, view }))
  // A failed read is not kept: the next render tries again.
  promise.catch(() => cache.delete(key))
  cache.set(key, promise)
  return promise
}
