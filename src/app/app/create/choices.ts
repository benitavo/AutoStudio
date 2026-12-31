import { trKey } from '@/i18n/tr-core'
import type { Locale } from '@/i18n/routing-config'
import { DEFAULT_MUSIC, type MusicId } from '@/lib/presentation-video/music'
import type { Destination, FilmLength, MusicLevel } from '@/lib/presentation-video/signature'
import { DEFAULT_BUSINESS, DEFAULT_STYLE, DEFAULT_VOICE, type Business, type TextStyle, type VoiceId } from '@/lib/presentation-video/voices'

// What the dealer decides, apart from the photos and the car. One page makes photos, a video, or
// both: `background` and `video` say which, and what is turned off is not asked about.

export type Goal = 'reseaux' | 'annonce' | 'photos'
export interface Choices {
  goal: Goal; business: Business; language: Locale | null; length: FilmLength
  /** `whole`: the photos keep their place, made larger to fill the film with the whole car, a credit each. */
  background: boolean; whole: boolean; inside: boolean; video: boolean; brand: boolean
  voice: boolean; voiceId: VoiceId; captions: boolean
  music: boolean; musicId: MusicId; musicLevel: MusicLevel
  /** The cover's scene drawn by the image model, a credit; otherwise it is one of the film's pictures. */
  coverAi: boolean
  destination: Destination; style: TextStyle
  sheet: boolean; showMileage: boolean; showPrice: boolean
}
export const FIRST: Choices = {
  goal: 'reseaux', business: DEFAULT_BUSINESS, language: null, length: 'auto',
  background: true, whole: false, inside: false, video: true, brand: true,
  voice: true, voiceId: DEFAULT_VOICE, captions: true,
  music: true, musicId: DEFAULT_MUSIC, musicLevel: 'normale',
  coverAi: false,
  destination: 'reel', style: DEFAULT_STYLE,
  sheet: true, showMileage: true, showPrice: true,
}

/** What each goal settles at once; every choice can still be changed below. */
export const GOALS: { id: Goal; label: string; about: string; sets: Partial<Choices> }[] = [
  { id: 'reseaux', label: trKey('Publier sur les réseaux'), about: trKey('Vidéo verticale, ton vivant'), sets: { video: true, destination: 'reel', style: 'reportage' } },
  { id: 'annonce', label: trKey('Illustrer une annonce'), about: trKey('Vidéo horizontale, les faits d’abord'), sets: { video: true, destination: 'annonce', style: 'descriptif' } },
  { id: 'photos', label: trKey('Refaire mes photos'), about: trKey('Les photos seules, sans vidéo'), sets: { video: false, background: true } },
]

/**
 * What the page opens on, unless a project already begun says otherwise. A new account has fewer free
 * credits than a film costs: it starts on the photos alone, which it can really make, the film one
 * touch away. Null: the page's own default, a film.
 */
export function firstGoal(asked: unknown, account: { askedFilm: boolean; free: boolean; credits: number | null; filmCost: number }): Goal | null {
  const explicit = GOALS.find(g => g.id === asked)
  if (explicit) return explicit.id
  return !account.askedFilm && account.free && account.credits !== null && account.credits < account.filmCost ? 'photos' : null
}

/** The parts of the page, to lead the dealer to the one that is missing something. */
export type SectionId = 'photos' | 'background' | 'video' | 'car' | 'words' | 'pictures' | 'cover'
