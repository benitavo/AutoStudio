// What the browser does to a photo before sending it: shared by the editor and the video's photos.

function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// Real bug (a user's upload failed with a raw "Request Entity Too Large" — Vercel hard-caps
// serverless function request bodies at 4.5 Mo, and a phone photo sent at full resolution
// blows well past that once base64-encoded, which inflates size by ~33%). Downscaling here
// means the 20 Mo the dropzone advertises is honest — the actual upload the AI receives stays
// small regardless of the source photo's resolution, since a background swap doesn't benefit
// from more than ~2000px on the long edge anyway.
const MAX_UPLOAD_DIMENSION = 2000
const UPLOAD_JPEG_QUALITY = 0.85

export async function prepareImageForUpload(file: File): Promise<{ base64: string; mimeType: string }> {
  try {
    const dataUrl = await readFileAsDataUrl(file)
    const img = new window.Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('decode failed'))
      img.src = dataUrl
    })

    const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight))
    const width  = Math.round(img.naturalWidth * scale)
    const height = Math.round(img.naturalHeight * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas context')
    ctx.drawImage(img, 0, 0, width, height)

    const resizedDataUrl = canvas.toDataURL('image/jpeg', UPLOAD_JPEG_QUALITY)
    return { base64: resizedDataUrl.split(',')[1], mimeType: 'image/jpeg' }
  } catch {
    // HEIC in particular can't be decoded into a canvas by every browser (Safari can, Chrome
    // generally can't) — fall back to sending the original file untouched rather than fail the
    // whole generation over a resize step that's a nice-to-have, not a requirement.
    const dataUrl = await readFileAsDataUrl(file)
    return { base64: dataUrl.split(',')[1], mimeType: file.type || 'image/jpeg' }
  }
}

export function splitDataUrl(dataUrl: string): { base64: string; mimeType: string } {
  const match = dataUrl.match(/^data:(.+);base64,(.+)$/)
  if (!match) throw new Error('Format image invalide')
  return { mimeType: match[1], base64: match[2] }
}

// The dealer's own background (showroom, workshop) is kept on this device so it is there at the
// next visit. A downscaled JPEG data URI fits easily in localStorage; if the browser refuses
// (private window, full storage) the background simply lasts for the session.
export const CUSTOM_BG_KEY = 'virtuauto-custom-background'
/** The logo on the renders, and where: { on, corner }. */
export const LOGO_PREF_KEY = 'virtuauto-logo-on-renders'
/** The last decor chosen. */
export const DECOR_KEY = 'virtuauto-decor'
