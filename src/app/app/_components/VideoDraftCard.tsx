'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Clapperboard } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { draftKeyOf, dropDraft, readDraft } from '@/lib/studio-draft'
import { chosen, NO_CHOICE, type CarChoice } from '@/components/app/CarFields'

/** The film left unfinished on this device, one tap from where it was left. */
export function VideoDraftCard({ userId }: { userId: string }) {
  const tr = useTr()
  const [draft, setDraft] = useState<{ name: string; count: number } | null>(null)
  useEffect(() => {
    const kept = readDraft<{ userId: string; car?: Partial<CarChoice>; lines?: unknown[] }>(draftKeyOf(), userId)
    if (!kept) return
    const car = chosen({ ...NO_CHOICE, ...kept.car })
    const count = kept.lines?.length ?? 0
    if (count || car.model) setDraft({ name: [car.make, car.model].filter(Boolean).join(' '), count })
  }, [userId])
  if (!draft) return null
  return (
    <section aria-label={tr('Vidéo commencée')} className="mb-6 flex flex-col gap-x-4 gap-y-3 rounded-2xl sm:flex-row sm:items-center border border-as-line bg-white px-5 py-4">
      <Clapperboard aria-hidden className="h-5 w-5 shrink-0 text-as-amber max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-[15px] font-semibold text-as-ink">{draft.name ? tr('Vidéo commencée : {0}', [draft.name]) : tr('Vidéo commencée')}</p>
        <p className="text-sm text-as-muted">{draft.count === 1 ? tr('1 image, vos réglages sont gardés.') : tr('{0} images, vos réglages sont gardés.', [draft.count])}</p>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => { dropDraft(draftKeyOf()); setDraft(null) }} className="min-h-11 px-2 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Supprimer')}</button>
        <Link href="/app/video/studio" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-as-line px-4 text-sm font-semibold text-as-ink hover:border-accent-300">{tr('Reprendre')}<ArrowRight className="h-4 w-4" /></Link>
      </div>
    </section>
  )
}
