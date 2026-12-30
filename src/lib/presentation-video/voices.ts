// The voices a dealer can choose for his film: some of the speech model's own (voice.server.ts), told
// apart in plain words. Pure data, shared by the form and the route.
import { trKey } from '@/i18n/tr-core'

export const VOICES = [
  { id: 'Charon', label: trKey('Homme, voix de reportage') },
  { id: 'Orus', label: trKey('Homme, ton ferme') },
  { id: 'Puck', label: trKey('Homme, ton enjoué') },
  { id: 'Kore', label: trKey('Femme, ton assuré') },
  { id: 'Aoede', label: trKey('Femme, ton léger') },
  { id: 'Leda', label: trKey('Femme, voix jeune') },
] as const
export type VoiceId = typeof VOICES[number]['id']
/** The voice of every film made before the choice existed. */
export const DEFAULT_VOICE: VoiceId = 'Charon'
export const isVoiceId = (v: unknown): v is VoiceId => VOICES.some(x => x.id === v)

/** Who is speaking: what the voice-over invites the viewer to do depends on it. */
export const BUSINESSES = [
  { id: 'garage', label: trKey('Garage indépendant') },
  { id: 'concession', label: trKey('Concession') },
  { id: 'mandataire', label: trKey('Mandataire') },
  { id: 'location', label: trKey('Location') },
] as const
export type Business = typeof BUSINESSES[number]['id']
export const DEFAULT_BUSINESS: Business = 'garage'
export const isBusiness = (v: unknown): v is Business => BUSINESSES.some(x => x.id === v)

/** How the sentences are written. */
export const TEXT_STYLES = [
  { id: 'reportage', label: trKey('Reportage'), about: trKey('Vivant, comme une émission auto') },
  { id: 'descriptif', label: trKey('Descriptif'), about: trKey('Sobre, les faits d’abord') },
  { id: 'vendeur', label: trKey('Vendeur'), about: trKey('Ce que l’acheteur y gagne') },
  { id: 'recit', label: trKey('Récit'), about: trKey('Une petite histoire, image après image') },
  { id: 'social', label: trKey('Réseaux'), about: trKey('Très court, direct') },
] as const
export type TextStyle = typeof TEXT_STYLES[number]['id']
export const DEFAULT_STYLE: TextStyle = 'reportage'
export const isTextStyle = (v: unknown): v is TextStyle => TEXT_STYLES.some(x => x.id === v)
