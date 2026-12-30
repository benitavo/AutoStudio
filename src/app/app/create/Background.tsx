'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Check, ImagePlus } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { CAR_BACKGROUNDS } from '@/lib/carBackgrounds'
import { PHOTO_ACCEPT, validatePhotoFile } from '@/lib/photo-file'
import { CUSTOM_BG_KEY, DECOR_KEY, LOGO_PREF_KEY, prepareImageForUpload } from '@/lib/upload-image'
import { cn } from '@/lib/utils'

/** The decor, the dealer's own background and the logo's place are the editor's: one garage, one look. */
export function useBackground() {
  const [slug, setSlug] = useState<string>(CAR_BACKGROUNDS[0].slug)
  const [custom, setCustom] = useState<string | null>(null)
  const [logo, showLogo] = useState(false)
  const [place, putLogo] = useState('wall')
  useEffect(() => {
    try {
      const own = localStorage.getItem(CUSTOM_BG_KEY)
      if (own?.startsWith('data:image/')) setCustom(own)
      const last = localStorage.getItem(DECOR_KEY)
      if (last === 'custom' ? own : CAR_BACKGROUNDS.some(b => b.slug === last)) setSlug(last!)
      const pref = JSON.parse(localStorage.getItem(LOGO_PREF_KEY) ?? 'null') as { on?: boolean; corner?: string } | null
      if (pref?.corner) putLogo(pref.corner)
      if (pref?.on) showLogo(true)
    } catch { /* storage unavailable: defaults */ }
  }, [])
  const choose = (next: string) => {
    setSlug(next)
    try { localStorage.setItem(DECOR_KEY, next) } catch { /* session only */ }
  }
  const own = (url: string) => {
    setCustom(url)
    choose('custom')
    try { localStorage.setItem(CUSTOM_BG_KEY, url) } catch { /* too big: this visit only */ }
  }
  const setLogo = (on: boolean, corner = place) => {
    showLogo(on)
    putLogo(corner)
    try { localStorage.setItem(LOGO_PREF_KEY, JSON.stringify({ on, corner })) } catch { /* session only */ }
  }
  return { slug, custom, logo, place, choose, own, setLogo }
}
export type Background = ReturnType<typeof useBackground>

/** The twelve decors and the dealer's own background, to choose one for the whole car. */
export function BackgroundPicker({ background, disabled }: { background: Background; disabled?: boolean }) {
  const tr = useTr()
  const { slug, custom, choose, own } = background
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const take = async (file: File) => {
    const why = validatePhotoFile(file, tr)
    setError(why)
    if (why) return
    const { base64, mimeType } = await prepareImageForUpload(file)
    own(`data:${mimeType};base64,${base64}`)
  }
  const tile = (id: string, name: string, image: string | null) => (
    <button key={id} type="button" disabled={disabled} aria-pressed={slug === id} onClick={() => (image ? choose(id) : input.current?.click())} className={cn('relative block aspect-[16/10] w-full overflow-hidden rounded-xl border-2 bg-as-cream text-left max-sm:w-40 max-sm:shrink-0', slug === id ? 'border-as-action' : image ? 'border-transparent hover:border-as-line' : 'border-dashed border-as-line hover:border-accent-300')}>
      {image && (image.startsWith('data:')
        // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
        ? <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        : <Image src={image} alt="" fill sizes="200px" className="object-cover" />)}
      {image
        ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-1.5 pt-6 text-[13px] font-semibold text-white">{name}</span>
        : <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center text-[13px] font-semibold"><ImagePlus className="h-5 w-5 text-as-amber" />{name}</span>}
      {slug === id && <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-as-action text-as-ink"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
    </button>
  )
  return (
    <>
      <div role="group" aria-label={tr('Décor de l’extérieur')} className="flex gap-2 overflow-x-auto pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible">
        {CAR_BACKGROUNDS.map(b => tile(b.slug, tr(b.name), b.image))}
        {tile('custom', tr('Votre propre fond'), custom)}
      </div>
      {error && <p role="alert" className="text-sm font-medium text-rose-700">{error}</p>}
      {custom && slug === 'custom' && <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Remplacer la photo du fond')}</button>}
      <input ref={input} type="file" accept={PHOTO_ACCEPT} hidden aria-label={tr('Votre propre fond')} onChange={e => { const file = e.target.files?.[0]; if (file) void take(file); e.target.value = '' }} />
    </>
  )
}
