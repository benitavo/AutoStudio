import { interiorShotOfFileName, isInteriorFileName, outsideOfFileName, viewOfFileName } from '@/lib/car-view'
import { decorName } from '@/lib/carBackgrounds'
import type { SourcePhoto } from '../video/VideoClient'
import type { VideoFormat } from '@/lib/presentation-video/plan'
import { isVideoView } from '@/lib/presentation-video/scenario'
import { newRenderId, requestRender } from '@/lib/render-request'
import { prepareImageForUpload, splitDataUrl } from '@/lib/upload-image'

// A photo of the dealer's phone made into a picture of the film: put in the chosen decor by the
// editor's own route (a credit), or kept as it was taken (free). Browser only.

/** The place of a photo kept with its own background (api/photos/interior, OUTSIDE_LABEL). */
export const OWN_PLACE = 'Photo d’origine'

export interface Decor { slug: string; custom: string | null; logo: string | null; /** The decor behind the glass of the photos of the inside, a credit each. */ inside?: boolean; /** The film's shape, when there is one: the car is rendered in it. */ frame?: VideoFormat }

/** Whether a photo is put in the decor, and paid for, or kept as it is. */
export const rendered = (file: File, decor: Decor) => !isInteriorFileName(file.name) || (!!decor.inside && !!outsideOfFileName(file.name))
export interface Added { photo?: SourcePhoto; error?: string; code?: string; reason?: string; available?: number; required?: number }

/** Renders whose answer was lost: asked for again under the same name, they are found, not paid twice. */
const lost = new WeakMap<File, { id: string; settings: string }>()

async function keep(file: File, workspaceId: string, vehicleId: string | undefined, inside: boolean): Promise<Added> {
  const settings = 'kept'
  const known = lost.get(file)
  const renderId = known?.settings === settings ? known.id : newRenderId()
  lost.set(file, { id: renderId, settings })
  const res = await fetch('/api/photos/interior', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId, image: await prepareImageForUpload(file), outside: !inside, shot: inside ? interiorShotOfFileName(file.name) : viewOfFileName(file.name), renderId, vehicleId }),
  })
  const data = await res.json().catch(() => null) as { photoId?: string; url?: string; interior?: boolean; view?: string | null; error?: string } | null
  if (!data?.photoId || !data.url) return { error: data?.error, ...(res.status < 500 ? { code: 'refused' } : {}) }
  const kind = data.interior ? 'interior' : 'exterior'
  return { photo: { id: data.photoId, url: data.url, kind, view: isVideoView(data.view, kind) ? data.view : null, decor: kind === 'exterior' ? OWN_PLACE : null } }
}

interface SwapResult { photoId?: string; enhancedUrl?: string; view?: string; error?: string; code?: string; reason?: string; available?: number; required?: number }

async function render(file: File, decor: Decor, workspaceId: string, vehicleId: string | undefined): Promise<Added> {
  const settings = JSON.stringify([decor.slug, decor.custom?.length, decor.logo, decor.inside, decor.frame])
  const known = lost.get(file)
  const renderId = known?.settings === settings ? known.id : newRenderId()
  lost.set(file, { id: renderId, settings })
  const { base64, mimeType } = await prepareImageForUpload(file)
  const answer = await requestRender<SwapResult>(
    () => fetch('/api/background-swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        images: [{ base64, mimeType, view: viewOfFileName(file.name), renderId, outside: outsideOfFileName(file.name), shot: interiorShotOfFileName(file.name) }],
        decorInside: !!decor.inside, frame: decor.frame,
        backgroundSlug: decor.slug, workspaceId, vehicleId,
        ...(decor.slug === 'custom' && decor.custom ? { customBackground: splitDataUrl(decor.custom) } : {}),
        ...(decor.logo ? { logo: { corner: decor.logo } } : {}),
      }),
    }),
    () => fetch(`/api/photos/${renderId}/status`, { cache: 'no-store' }),
  )
  if (answer.kind === 'lost') return { code: 'connection' }
  lost.delete(file)
  const data = answer.kind === 'response' ? answer.data as (SwapResult & { message?: string; results?: SwapResult[] }) | null : null
  const result = answer.kind === 'recovered' ? answer.result : data?.results?.[0]
  if (result?.photoId && result.enhancedUrl) {
    // The route says the side of a car seen from outside, and nothing for its inside.
    if (isInteriorFileName(file.name) || (decor.inside && answer.kind === 'response' && !result.view)) {
      const shot = interiorShotOfFileName(file.name) ?? null
      return { photo: { id: result.photoId, url: result.enhancedUrl, kind: 'interior', view: isVideoView(shot, 'interior') ? shot : null, decor: null } }
    }
    const view = result.view ?? viewOfFileName(file.name) ?? null
    return { photo: { id: result.photoId, url: result.enhancedUrl, kind: 'exterior', view: isVideoView(view, 'exterior') ? view : null, decor: decorName(decor.slug) } }
  }
  if (data?.error === 'insufficient_credits') return { code: data.error, available: data.available, required: data.required }
  if (data?.error === 'email_not_verified') return { code: data.error }
  if (data?.error === 'no_logo') return { code: data.error, error: data.message }
  return { error: result?.error ?? data?.error, code: result?.code ?? (answer.kind === 'response' && answer.status < 500 && !result ? 'refused' : undefined), reason: result?.reason, available: result?.available, required: result?.required }
}

/**
 * One photo in the film. A photo of the inside has no background to change: it is kept, free. Sent
 * once more on its own when the failure is ours (busy model, network: already refunded).
 */
export async function addPhoto(file: File, decor: Decor | null, workspaceId: string, vehicleId?: string): Promise<Added> {
  const inside = isInteriorFileName(file.name)
  const once = async (): Promise<Added> => {
    try {
      if (!decor || !rendered(file, decor)) return await keep(file, workspaceId, vehicleId, inside)
      const made = await render(file, decor, workspaceId, vehicleId)
      return made.code === 'unsuitable_photo' && made.reason === 'interior' ? await keep(file, workspaceId, vehicleId, true) : made
    } catch {
      return {}
    }
  }
  const first = await once()
  return first.photo || first.code ? first : once()
}
