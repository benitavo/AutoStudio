// `originalUrl` is written as one of these internal sentinels while a Photo row is being
// processed (see /api/retouch, /api/background-swap) and
// only replaced with a real hosted URL once the upload finishes. A row that fails or gets stuck
// mid-flight can keep the sentinel indefinitely — anything falling back to `originalUrl` for
// display must filter these out first, or a single stuck photo crashes the whole page (next/image
// throws synchronously on a src that isn't a URL/path).
// A presentation video keeps its marker: it is made from several renders, not from one photo.
export const PRESENTATION_ORIGINAL = 'presentation-video'
// A photo of the inside kept as it is: the photo itself is its render (enhancedUrl), so that the
// 30-day purge erases it like any render; the cron keeps originals, which it must not be.
export const INTERIOR_PHOTO_ORIGINAL = 'interior-photo'
// The same for a photo of the outside whose background is kept.
export const KEPT_PHOTO_ORIGINAL = 'kept-photo'
const PLACEHOLDERS = [PRESENTATION_ORIGINAL, INTERIOR_PHOTO_ORIGINAL, KEPT_PHOTO_ORIGINAL, 'jardin-direct-upload', 'jardin-retouche', 'car-direct-upload', 'car-retouche']

export function isRealHostedUrl(url: string | null | undefined): url is string {
  return !!url && !url.startsWith('data:') && !PLACEHOLDERS.includes(url)
}

// Images the server fetches on a user's behalf (retouch source, marketing-kit logo) must come
// from Vercel Blob, where every render, original and logo is stored. Fetching an arbitrary URL
// from the request body would let anyone make the server call internal or third-party hosts.
const BLOB_HOST_SUFFIX = '.public.blob.vercel-storage.com'

export function isOwnBlobUrl(url: string | null | undefined): url is string {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname.endsWith(BLOB_HOST_SUFFIX)
  } catch {
    return false
  }
}
