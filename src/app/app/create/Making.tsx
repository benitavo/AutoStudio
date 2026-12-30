'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'
import { Thumb } from '../video/VideoClient'
import { TITLE } from './Sections'

export type Step = 'photos' | 'words' | 'cover' | 'film'
/** What one press set going, fixed at the start: the list does not change while it is worked through. */
export interface Job { steps: Step[]; photos: number; from: number }

/** Seconds each part takes, measured on the site on 30/12/2026. A photo or two more changes little: they go together. */
const LASTS: Record<Step, number> = { photos: 40, words: 15, cover: 20, film: 75 }

/** The wait, where the result will come: what is done, what is being made, how far along it is. */
export function Making({ job, now, left, pictures }: { job: Job; now: Step; left: number; pictures: string[] }) {
  const tr = useTr()
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds(Math.round((Date.now() - job.from) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [job.from])
  const at = Math.max(0, job.steps.indexOf(now))
  const whole = job.steps.reduce((sum, s) => sum + LASTS[s], 0)
  const before = job.steps.slice(0, at).reduce((sum, s) => sum + LASTS[s], 0)
  // The clock moves it, within the part being made: it never says done before the work is.
  const share = Math.min(0.97, Math.max(before, Math.min(seconds, before + LASTS[now] * 0.95)) / whole)
  const minutes = Math.max(1, Math.ceil(whole / 60))
  const label: Record<Step, string> = {
    photos: now === 'photos' ? tr('Photos dans leur décor : {0} sur {1}', [Math.max(0, job.photos - left), job.photos]) : tr('Photos dans leur décor'),
    words: tr('Textes de la vidéo'), cover: tr('Couverture'), film: tr('Montage de la vidéo'),
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className={TITLE}>{tr('Création en cours')}</h2>
        <p className="text-sm text-as-muted">{minutes > 1 ? tr('Environ {0} minutes. Gardez cette page ouverte.', [minutes]) : tr('Environ une minute. Gardez cette page ouverte.')}</p>
      </div>
      <div role="progressbar" aria-label={tr('Création en cours')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-4 h-2 overflow-hidden rounded-full bg-as-cream">
        <div className="h-full rounded-full bg-as-action transition-[width] duration-1000 ease-linear" style={{ width: `${share * 100}%` }} />
      </div>
      <ol className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
        {job.steps.map((s, i) => (
          <li key={s} aria-current={i === at ? 'step' : undefined} className={cn('flex min-h-7 items-center gap-2 text-sm', i === at ? 'font-semibold' : 'text-as-muted')}>
            {i < at ? <Check aria-hidden className="h-4 w-4 text-as-amber" strokeWidth={2.5} /> : i === at ? <Loader2 aria-hidden className="h-4 w-4 animate-spin text-as-amber" /> : <span aria-hidden className="mx-[3px] h-2.5 w-2.5 rounded-full border border-as-muted/50" />}
            {label[s]}
          </li>
        ))}
      </ol>
      {pictures.length > 0 && <div className="mt-4 flex gap-2 overflow-x-auto">{pictures.map((url, i) => <Thumb key={i} url={url} className="aspect-[4/3] w-32 shrink-0 rounded-lg sm:w-44" />)}</div>}
    </>
  )
}
