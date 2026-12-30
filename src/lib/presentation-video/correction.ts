// Correcting a video without paying for it again: a word, the order, the format, the music. The same
// car, so only pictures of the first video; a bounded number of times and days, since each one is a
// full render. The video corrected keeps the name of the first one (`correctionOf`), which is what
// the corrections are counted on. Pure: shared by the form and the route, checked by
// scripts/check-vehicles.ts.

export const MAX_CORRECTIONS = 5
export const CORRECTION_DAYS = 14

export interface VideoInput {
  photoIds?: string[]
  lines?: { photoId: string; view: string | null; kind: 'exterior' | 'interior'; sentences?: string[]; settings?: unknown }[]
  format?: string
  music?: boolean
  voice?: boolean
  camera?: string
  vehicle?: Record<string, unknown> | null
  /** The signature film (signature.ts), and the choices only it has. */
  template?: string
  captions?: boolean
  showMileage?: boolean
  sheet?: boolean
  price?: number | null
  length?: string
  voiceId?: string
  musicLevel?: string
  musicId?: string
  /** The dealer's logo and phone number are shown. */
  brand?: boolean
  cover?: { photoId: string; title: string } | null
  /** The first video, when this one corrects it. */
  correctionOf?: string
  /** The text was paid for with the first video, or added since. */
  textPaid?: boolean
}

export const videoInput = (raw: unknown): VideoInput => (raw && typeof raw === 'object' ? raw as VideoInput : {})
export const hadText = (input: VideoInput) => !!input.textPaid || !!input.lines?.some(l => l.sentences?.length)

/** How many corrections are left on a first video. */
export const correctionsLeft = (createdAt: Date, made: number, now = Date.now()) =>
  now - createdAt.getTime() > CORRECTION_DAYS * 86_400_000 ? 0 : Math.max(0, MAX_CORRECTIONS - made)

/** Only pictures of the first video: other ones are another video. */
export const samePictures = (first: VideoInput, asked: readonly string[]) => !!first.photoIds?.length && asked.every(id => first.photoIds!.includes(id))
