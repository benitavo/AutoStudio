'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'

interface Picture { id: string; url: string; thumb: string }

function Shot({ url, alt, priority, sizes }: { url: string; alt: string; priority?: boolean; sizes: string }) {
  return url.startsWith('data:')
    // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
    ? <img src={url} alt={alt} className="absolute inset-0 h-full w-full object-cover" />
    : <Image src={url} alt={alt} fill priority={priority} sizes={sizes} className="object-cover" />
}

/** The pictures of a car: swiped on a phone, picked under the main one on a computer. */
export function Gallery({ pictures, title }: { pictures: Picture[]; title: string }) {
  const tr = useTr()
  const strip = useRef<HTMLUListElement>(null)
  const [at, setAt] = useState(0)
  const go = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: 'smooth' })
  if (!pictures.length) return null
  return (
    <div>
      <div className="relative">
        <ul
          ref={strip}
          onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl bg-as-ink [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {pictures.map((p, i) => <li key={p.id} className="relative aspect-[4/3] w-full shrink-0 snap-center"><Shot url={p.url} alt={tr('{0}, photo {1}', [title, i + 1])} priority={i === 0} sizes="(min-width: 1024px) 640px, 100vw" /></li>)}
        </ul>
        {pictures.length > 1 && <span aria-live="polite" className="absolute bottom-3 right-3 rounded-full bg-as-ink/80 px-2.5 py-1 text-sm font-medium tabular-nums text-as-cream">{at + 1} / {pictures.length}</span>}
      </div>
      {pictures.length > 1 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {pictures.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button type="button" onClick={() => go(i)} aria-label={tr('Voir la photo {0}', [i + 1])} aria-current={at === i} className={cn('relative block h-14 w-[4.7rem] overflow-hidden rounded-lg border-2', at === i ? 'border-as-action' : 'border-transparent opacity-80')}><Shot url={p.thumb} alt="" sizes="80px" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
