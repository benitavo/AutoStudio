import { trKey } from '@/i18n/tr-core'
import type { Locale } from '@/i18n/routing-config'
import { DEFAULT_MUSIC, type MusicId } from '@/lib/presentation-video/music'
import type { Destination, FilmLength, MusicLevel } from '@/lib/presentation-video/signature'
import { DEFAULT_BUSINESS, DEFAULT_STYLE, DEFAULT_VOICE, type Business, type TextStyle, type VoiceId } from '@/lib/presentation-video/voices'

// What the dealer decides, apart from the photos and the car. One journey makes photos, a video, or
// both: `background` and `video` say which, and the screens shown follow (stepsOf).

export type Goal = 'reseaux' | 'annonce' | 'page' | 'photos'
export interface Choices {
  goal: Goal; business: Business; language: Locale | null; length: FilmLength
  background: boolean; inside: boolean; video: boolean; brand: boolean
  voice: boolean; voiceId: VoiceId; captions: boolean
  music: boolean; musicId: MusicId; musicLevel: MusicLevel
  /** The cover's scene drawn by the image model, a credit; otherwise it is one of the film's pictures. */
  coverAi: boolean
  destination: Destination; style: TextStyle
  sheet: boolean; showMileage: boolean; showPrice: boolean
}
export const FIRST: Choices = {
  goal: 'reseaux', business: DEFAULT_BUSINESS, language: null, length: 'auto',
  background: true, inside: false, video: true, brand: true,
  voice: true, voiceId: DEFAULT_VOICE, captions: true,
  music: true, musicId: DEFAULT_MUSIC, musicLevel: 'normale',
  coverAi: false,
  destination: 'reel', style: DEFAULT_STYLE,
  sheet: true, showMileage: true, showPrice: true,
}

/** What each goal settles at once; every choice can still be changed on the next screens. */
export const GOALS: { id: Goal; label: string; about: string; sets: Partial<Choices> }[] = [
  { id: 'reseaux', label: trKey('Publier sur les réseaux'), about: trKey('Vidéo verticale, ton vivant'), sets: { video: true, destination: 'reel', style: 'reportage' } },
  { id: 'annonce', label: trKey('Illustrer une annonce'), about: trKey('Vidéo horizontale, les faits d’abord'), sets: { video: true, destination: 'annonce', style: 'descriptif' } },
  { id: 'page', label: trKey('Convaincre un acheteur'), about: trKey('Vidéo pour la page de la voiture, à lui envoyer'), sets: { video: true, destination: 'page', style: 'vendeur' } },
  { id: 'photos', label: trKey('Refaire mes photos'), about: trKey('Les photos seules, sans vidéo'), sets: { video: false, background: true } },
]

export type StepId = 'goal' | 'options' | 'photos' | 'car' | 'words' | 'pictures' | 'finish'
export const STEP_NAMES: Record<StepId, string> = {
  goal: trKey('Projet'), options: trKey('Options'), photos: trKey('Photos'), car: trKey('Voiture'), words: trKey('Textes'), pictures: trKey('Images'), finish: trKey('Résumé'),
}
/** The screens of this project: without a video, none of its questions is asked. */
export const stepsOf = (film: boolean, words: boolean): StepId[] =>
  film ? ['goal', 'options', 'photos', 'car', ...(words ? ['words' as const] : []), 'pictures', 'finish'] : ['goal', 'options', 'photos', 'finish']
