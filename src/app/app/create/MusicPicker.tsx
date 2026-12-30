'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { musicPreview, MUSICS, type MusicId } from '@/lib/presentation-video/music'
import { cn } from '@/lib/utils'

/** The pieces of music, each heard before it is chosen. */
export function MusicPicker({ value, onChange }: { value: MusicId; onChange: (id: MusicId) => void }) {
  const tr = useTr()
  const [playing, setPlaying] = useState<MusicId | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => audio.current?.pause(), [])
  const listen = (id: MusicId) => {
    audio.current?.pause()
    if (playing === id) { setPlaying(null); return }
    const piece = new Audio(musicPreview(id))
    audio.current = piece
    piece.onended = () => setPlaying(null)
    setPlaying(id)
    void piece.play().catch(() => setPlaying(p => (p === id ? null : p)))
  }
  return (
    <div role="radiogroup" aria-label={tr('Choix de la musique')} className="grid gap-2 sm:grid-cols-2">
      {MUSICS.map(m => (
        <div key={m.id} className={cn('flex items-center gap-1 rounded-xl border pr-3', value === m.id ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')}>
          <button type="button" onClick={() => listen(m.id)} aria-label={playing === m.id ? tr('Arrêter {0}', [tr(m.label)]) : tr('Écouter {0}', [tr(m.label)])} className="flex h-14 w-14 shrink-0 items-center justify-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-as-ink text-as-cream">{playing === m.id ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}</span>
          </button>
          <label className="flex min-h-14 flex-1 cursor-pointer flex-col justify-center rounded-lg focus-within:outline focus-within:outline-2 focus-within:outline-as-ink">
            <input type="radio" name="music" checked={value === m.id} onChange={() => onChange(m.id)} className="sr-only" />
            <span className="text-sm font-semibold leading-tight">{tr(m.label)}</span>
            <span className="text-xs leading-tight text-as-muted">{tr(m.about)}</span>
          </label>
        </div>
      ))}
    </div>
  )
}
