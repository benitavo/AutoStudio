'use client'

import { useEffect, useRef, useState, type DragEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Camera, Check, ImagePlus, Loader2, RefreshCw, Upload, X } from 'lucide-react'
import { GuidedShoot, type ShootPart } from '@/components/app/GuidedShoot'
import { useTr } from '@/i18n/tr'
import { CAR_BACKGROUNDS } from '@/lib/carBackgrounds'
import { isInteriorFileName } from '@/lib/car-view'
import { PHOTO_ACCEPT, validatePhotoFile } from '@/lib/photo-file'
import { CUSTOM_BG_KEY, DECOR_KEY, LOGO_PREF_KEY, prepareImageForUpload } from '@/lib/upload-image'
import { cn } from '@/lib/utils'
import { PRIMARY, type SourcePhoto } from '../VideoClient'
import { addPhoto, type Decor } from './photos'
import { Switch } from './Switch'

/** A car's whole set of photos in one go; the film takes the ten best of them. */
export const MAX_BATCH = 20
const PARALLEL = 4

interface Waiting { file: File; url: string; state: 'ready' | 'sending' | 'failed'; error?: string }

/**
 * The first screen's photos: dropped or taken with the outlines, then put in one decor, or kept as
 * they are. Each one joins the film as soon as it is ready.
 */
export function AddPhotos({ workspaceId, vehicleId, logoUrl, imageCost, imageEnabled, credits, onAdded, onShort, onVerify, onBusy, onWaiting, onSpent }: {
  workspaceId: string
  vehicleId?: string
  logoUrl: string | null
  imageCost: number
  imageEnabled: boolean
  /** Null: unlimited. */
  credits: number | null
  onAdded: (photo: SourcePhoto, file: File, decor: Decor | null) => void
  onShort: (missing: { available: number; required: number }) => void
  onVerify: () => void
  onBusy: (busy: boolean) => void
  /** How many photos are chosen and not in the film yet. */
  onWaiting: (count: number) => void
  onSpent: () => void
}) {
  const tr = useTr()
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const [change, setChange] = useState(imageEnabled)
  const [slug, setSlug] = useState<string>(CAR_BACKGROUNDS[0].slug)
  const [custom, setCustom] = useState<string | null>(null)
  const [logo, setLogo] = useState(false)
  const [place, setPlace] = useState('wall')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [shoot, setShoot] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const customInput = useRef<HTMLInputElement>(null)
  const urls = useRef(new Set<string>())

  // The decor, the dealer's own background and the logo's place are the editor's: one garage, one look.
  useEffect(() => {
    try {
      const own = localStorage.getItem(CUSTOM_BG_KEY)
      if (own?.startsWith('data:image/')) setCustom(own)
      const last = localStorage.getItem(DECOR_KEY)
      if (last === 'custom' ? own : CAR_BACKGROUNDS.some(b => b.slug === last)) setSlug(last!)
      const pref = JSON.parse(localStorage.getItem(LOGO_PREF_KEY) ?? 'null') as { on?: boolean; corner?: string } | null
      if (pref?.corner) setPlace(pref.corner)
      if (pref?.on) setLogo(true)
    } catch { /* storage unavailable: defaults */ }
    const made = urls.current
    return () => made.forEach(url => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => { onWaiting(waiting.length) }, [waiting.length, onWaiting])

  const choose = (next: string) => {
    setSlug(next)
    try { localStorage.setItem(DECOR_KEY, next) } catch { /* session only */ }
  }
  const take = (files: File[]) => {
    setError(null)
    const room = MAX_BATCH - waiting.length
    const good: Waiting[] = []
    let refused: string | null = null
    for (const file of files) {
      const why = validatePhotoFile(file, tr)
      if (why) { refused = files.length > 1 ? `${file.name} : ${why}` : why; continue }
      if (good.length >= room) { refused = tr('{0} photos au plus à la fois.', [MAX_BATCH]); break }
      const url = URL.createObjectURL(file)
      urls.current.add(url)
      good.push({ file, url, state: 'ready' })
    }
    if (refused) setError(refused)
    if (good.length) setWaiting(prev => [...prev, ...good])
  }
  const takeCustom = async (file: File) => {
    const why = validatePhotoFile(file, tr)
    if (why) { setError(why); return }
    const { base64, mimeType } = await prepareImageForUpload(file)
    const url = `data:${mimeType};base64,${base64}`
    setCustom(url)
    choose('custom')
    try { localStorage.setItem(CUSTOM_BG_KEY, url) } catch { /* too big: this visit only */ }
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (!busy) take([...e.dataTransfer.files]) }

  const paying = change ? waiting.filter(w => !isInteriorFileName(w.file.name)).length : 0
  const cost = paying * imageCost
  const plural = (n: number) => (n === 1 ? '' : 's')

  const send = async () => {
    if (busy || !waiting.length) return
    setError(null)
    if (credits !== null && credits < cost) { onShort({ available: credits, required: cost }); return }
    setBusy(true)
    onBusy(true)
    const decor: Decor | null = change ? { slug, custom: slug === 'custom' ? custom : null, logo: logo && logoUrl ? place : null } : null
    const batch = waiting
    const mark = (file: File, patch: Partial<Waiting>) => setWaiting(prev => prev.map(w => (w.file === file ? { ...w, ...patch } : w)))
    let next = 0
    let stop = false
    const worker = async () => {
      while (next < batch.length && !stop) {
        const { file } = batch[next++]
        mark(file, { state: 'sending', error: undefined })
        const made = await addPhoto(file, decor, workspaceId, vehicleId)
        if (made.photo) {
          onAdded(made.photo, file, decor)
          setWaiting(prev => prev.filter(w => w.file !== file))
          continue
        }
        // Nothing more can go through: the rest waits as it is, unpaid.
        if (made.code === 'insufficient_credits') { stop = true; onShort({ available: made.available ?? 0, required: made.required ?? imageCost }); mark(file, { state: 'ready' }); continue }
        if (made.code === 'email_not_verified') { stop = true; onVerify(); mark(file, { state: 'ready' }); continue }
        mark(file, { state: 'failed', error: tr(made.code === 'connection' ? 'La connexion a été coupée. Relancez : la photo ne sera pas payée deux fois.' : made.error ?? 'Cette photo n’a pas pu être préparée, aucun crédit n’a été consommé.') })
      }
    }
    await Promise.all(Array.from({ length: Math.min(PARALLEL, batch.length) }, worker))
    setBusy(false)
    onBusy(false)
    if (decor) onSpent()
  }

  const parts: ShootPart[] = ['exterior', 'interior']
  const decorTile = (id: string, name: string, image: string | null) => (
    <button key={id} type="button" disabled={busy} aria-pressed={slug === id} onClick={() => (image ? choose(id) : customInput.current?.click())} className={cn('relative block aspect-[16/10] w-full overflow-hidden rounded-xl border-2 bg-as-cream text-left', slug === id ? 'border-as-action' : image ? 'border-transparent hover:border-as-line' : 'border-dashed border-as-line hover:border-accent-300')}>
      {image && (image.startsWith('data:')
        // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
        ? <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        : <Image src={image} alt="" fill sizes="(min-width: 640px) 200px, 45vw" className="object-cover" />)}
      {image
        ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-1.5 pt-6 text-[13px] font-semibold text-white">{name}</span>
        : <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center text-[13px] font-semibold"><ImagePlus className="h-5 w-5 text-as-amber" />{name}</span>}
      {slug === id && <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-as-action text-as-ink"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
    </button>
  )

  return (
    <section aria-label={tr('Ajouter des photos')}>
      <div onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop} className={cn('rounded-xl border-2 border-dashed px-4 py-6 text-center', over ? 'border-as-action bg-as-cream' : 'border-as-line')}>
        <p className="text-[15px] font-semibold">{tr('Déposez les photos de la voiture')}</p>
        <p className="mt-0.5 text-sm text-as-muted">{tr('JPG, PNG, WEBP ou HEIC, jusqu’à {0} à la fois.', [MAX_BATCH])}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={PRIMARY}><Upload className="h-4 w-4" />{tr('Choisir des photos')}</button>
          <button type="button" disabled={busy} onClick={() => setShoot(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-as-line bg-white px-4 text-sm font-semibold hover:border-accent-300 disabled:opacity-50"><Camera className="h-4 w-4" />{tr('Les prendre avec le gabarit')}</button>
        </div>
        <input ref={fileInput} type="file" accept={PHOTO_ACCEPT} multiple hidden aria-label={tr('Choisir des photos')} onChange={e => { take([...e.target.files ?? []]); e.target.value = '' }} />
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium text-rose-700">{error}</p>}

      {waiting.length > 0 && (
        <>
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {waiting.map((w, i) => (
              <li key={w.url}>
                <div className={cn('relative aspect-[4/3] overflow-hidden rounded-lg bg-as-cream', w.state === 'failed' && 'ring-2 ring-rose-400')}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a file of this device */}
                  <img src={w.url} alt={tr('Photo {0}', [i + 1])} className="absolute inset-0 h-full w-full object-cover" />
                  {w.state === 'sending' ? <span className="absolute inset-0 flex items-center justify-center bg-as-ink/50 text-as-cream"><Loader2 className="h-6 w-6 animate-spin" /></span>
                    : !busy && <button type="button" onClick={() => setWaiting(prev => prev.filter(x => x !== w))} aria-label={tr('Retirer la photo {0}', [i + 1])} className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-as-ink/75 text-as-cream"><X className="h-4 w-4" /></span></button>}
                </div>
                {w.error && <p className="mt-1 text-xs leading-tight text-rose-700">{w.error}</p>}
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-as-line">
            <Switch on={change} disabled={busy || !imageEnabled} onChange={setChange} title={tr('Changer le fond')}>{change ? tr('Toutes les photos dans le même décor, chacune sous son angle. La voiture ne change pas.') : tr('Vos photos restent comme elles sont, gratuitement.')}</Switch>
            {change && (
              <>
                <div role="group" aria-label={tr('Décor de l’extérieur')} className="mb-3 mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CAR_BACKGROUNDS.map(b => decorTile(b.slug, tr(b.name), b.image))}
                  {decorTile('custom', tr('Votre propre fond'), custom)}
                </div>
                {custom && slug === 'custom' && <button type="button" disabled={busy} onClick={() => customInput.current?.click()} className="mb-2 min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Remplacer la photo du fond')}</button>}
                <input ref={customInput} type="file" accept={PHOTO_ACCEPT} hidden aria-label={tr('Votre propre fond')} onChange={e => { const file = e.target.files?.[0]; if (file) void takeCustom(file); e.target.value = '' }} />
                {logoUrl
                  ? <Switch on={logo} disabled={busy} onChange={setLogo} title={tr('Mon logo dans le décor')}>{place === 'wall' ? tr('Sur le mur, derrière la voiture.') : tr('Dans un coin de l’image.')}</Switch>
                  : <p className="border-b border-as-line py-3 text-sm text-as-muted">{tr('Votre logo peut apparaître dans le décor : ajoutez-le dans votre')}{' '}<Link href="/app/brand-kit" className="font-semibold text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('kit de marque')}</Link>.</p>}
              </>
            )}
          </div>

          <button type="button" onClick={() => void send()} disabled={busy} className={cn(PRIMARY, 'mt-4 w-full sm:w-auto')}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : waiting.every(w => w.state === 'failed') ? <RefreshCw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            {busy ? tr('Encore {0} photo{1}…', [waiting.length, plural(waiting.length)])
              : cost ? tr('Préparer {0} photo{1} · {2} crédit{3}', [waiting.length, plural(waiting.length), cost, plural(cost)]) : tr('Ajouter {0} photo{1} · gratuit', [waiting.length, plural(waiting.length)])}
          </button>
          <p className="mt-2 text-xs text-as-muted">{busy ? tr('Comptez environ une minute. Gardez cette page ouverte.') : tr('Les photos d’intérieur sont gardées telles quelles, sans crédit. Une photo non réussie n’est pas payée.')}</p>
        </>
      )}
      {shoot && <GuidedShoot initialParts={parts} onDone={files => { setShoot(false); if (files.length) take(files) }} />}
    </section>
  )
}
