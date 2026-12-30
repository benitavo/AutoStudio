// The pieces a dealer can choose for the video, all original (scripts/marketing/video_music.py and
// video_music_styles.py): nothing to declare nor to pay on any network. Pure data, shared by the
// form, which plays public/music/<id>.m4a, and the server, which reads the whole piece.
import { trKey } from '@/i18n/tr-core'

export const MUSICS = [
  { id: 'calme', label: trKey('Calme'), about: trKey('Piano doux'), file: 'musique.m4a' },
  { id: 'elegante', label: trKey('Élégante'), about: trKey('Piano électrique et balais'), file: 'musique-elegante.m4a' },
  { id: 'energique', label: trKey('Énergique'), about: trKey('Rythme électronique'), file: 'musique-energique.m4a' },
  { id: 'cinema', label: trKey('Cinéma'), about: trKey('Cordes et tambours graves'), file: 'musique-cinema.m4a' },
] as const
export type MusicId = typeof MUSICS[number]['id']
/** The music of every video made before the choice existed. */
export const DEFAULT_MUSIC: MusicId = 'calme'
export const isMusicId = (v: unknown): v is MusicId => MUSICS.some(m => m.id === v)
export const musicPreview = (id: MusicId) => `/music/${id}.m4a`
