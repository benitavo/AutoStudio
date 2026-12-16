// The photo rules shared by the editor and the home page's drop zone: what a visitor may drop on
// the home is exactly what the editor will take, with the same messages (French, or translated by
// the caller's `tr`, src/i18n/tr-core.ts).
import { makeTr, type Tr } from '@/i18n/tr-core'

const FRENCH = makeTr('fr', {})

export const MAX_PHOTO_MB = 20
const MAX_PHOTO_BYTES = MAX_PHOTO_MB * 1024 * 1024
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'
const ACCEPTED_TYPES = PHOTO_ACCEPT.split(',')
const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif']

// `file.type` for .heic/.heif is empty on many Windows/Chromium setups (no registered MIME
// mapping): trusting it alone rejected valid HEIC photos, the format iPhones capture in by
// default. The extension is the fallback when the browser reports no type.
export function validatePhotoFile(f: { name: string; type: string; size: number }, tr: Tr = FRENCH): string | null {
  const hasAcceptedType = ACCEPTED_TYPES.includes(f.type) || f.type.startsWith('image/')
  const hasAcceptedExtension = ACCEPTED_EXTENSIONS.some(ext => f.name.toLowerCase().endsWith(ext))
  if (!hasAcceptedType && !hasAcceptedExtension) {
    return tr('Ce fichier n\'est pas une image. Formats acceptés : JPG, PNG, HEIC.')
  }
  if (f.size > MAX_PHOTO_BYTES) {
    return tr('Cette photo pèse {0} Mo, la limite est de {1} Mo.', [(f.size / (1024 * 1024)).toFixed(1), MAX_PHOTO_MB])
  }
  return null
}
