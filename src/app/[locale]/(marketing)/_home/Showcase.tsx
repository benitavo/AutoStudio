'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { BeforeAfter } from '@/components/site/BeforeAfter'
import {
  SHOWCASE_CARS, comparePicture, compareThumb, decorsFor, decorName, carName, type CarId, type DecorSlug,
} from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { useTr } from '@/i18n/tr'

// The gallery on the dark showroom band: any of the four cars in any of its backgrounds.
export function Showcase({ note }: { note: string }) {
  const tr = useTr()
  const [car, setCar] = useState<CarId>('suv')
  const [decor, setDecor] = useState<DecorSlug>('showroom-nuit')
  const decors = decorsFor(car)

  // The chosen car's other renders are fetched once the gallery comes near the screen, so a
  // click on a decor shows at once. Not earlier: on a phone they would compete with the hero.
  const gallery = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = gallery.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); io.disconnect() }
    }, { rootMargin: '400px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!near) return
    for (const d of decorsFor(car)) {
      const img = new Image()
      img.sizes = '(min-width: 1024px) 66vw, calc(100vw - 32px)'
      img.srcset = comparePicture(car, d).srcSet
    }
  }, [car, near])

  const pickCar = (next: CarId) => {
    setCar(next)
    if (!decorsFor(next).includes(decor)) setDecor('showroom-nuit')
  }

  return (
    <div ref={gallery} className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-10">
      <div>
      <BeforeAfter
        before={{ ...comparePicture(car, 'before'), alt: tr("Photo d'origine sur un parc de véhicules d'occasion : {0}", [tr(carName(car))]) }}
        after={{ ...comparePicture(car, decor), alt: tr('Rendu VirtuAuto : {0}, décor {1}', [tr(carName(car)), tr(decorName(decor))]) }}
        sizes="(min-width: 1024px) 66vw, calc(100vw - 32px)"
        className="ring-1 ring-as-cream/15"
      />
        <p className="mt-4 text-sm leading-relaxed text-as-cream/70">{fr(note)}</p>
      </div>
      <div className="flex flex-col gap-8">
        <Picker
          label={tr('La voiture')}
          items={SHOWCASE_CARS.map(c => ({ id: c.id, name: tr(c.name), thumb: compareThumb(c.id, 'before'), large: `/compare/${c.id}/before-md.webp 720w` }))}
          value={car}
          onPick={id => pickCar(id as CarId)}
        />
        <Picker
          label={tr('Le décor')}
          items={decors.map(d => ({ id: d, name: tr(decorName(d)), thumb: compareThumb(car, d), large: `/compare/${car}/${d}-md.webp 720w` }))}
          value={decor}
          onPick={id => setDecor(id as DecorSlug)}
        />
      </div>
    </div>
  )
}

// Toggle buttons (aria-pressed) rather than radios: radios promise arrow-key navigation, a row of
// buttons is what this is and works with Tab alone.
function Picker({ label, items, value, onPick }: { label: string; items: { id: string; name: string; thumb: string; large: string }[]; value: string; onPick: (id: string) => void }) {
  const id = `picker-${label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div>
      <h3 id={id} className="text-sm font-semibold text-as-cream">{label}</h3>
      <div role="group" aria-labelledby={id} className="mt-3 grid grid-cols-2 gap-2">
        {items.map(item => {
          const active = item.id === value
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(item.id)}
              className={cn(
                'overflow-hidden rounded-img border text-left transition-colors',
                active ? 'border-as-action ring-1 ring-as-action' : 'border-as-cream/15 hover:border-as-cream/50',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.thumb} srcSet={`${item.thumb} 240w, ${item.large}`} sizes="(min-width: 1024px) 190px, 45vw" alt="" width={240} height={180} loading="lazy" decoding="async" className="block aspect-[4/3] w-full object-cover" />
              <span className={cn('block bg-[#23262B] px-2.5 py-2 text-[0.8125rem] font-medium leading-tight', active ? 'text-as-cream' : 'text-as-cream/70')}>
                {item.name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
