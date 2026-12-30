'use client'

import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react'
import { Camera, Check, Loader2, RefreshCw, Upload, X } from 'lucide-react'
import { GuidedShoot, type ShootPart } from '@/components/app/GuidedShoot'
import { useTr } from '@/i18n/tr'
import { takePendingUpload } from '@/lib/pending-upload'
import { PHOTO_ACCEPT, validatePhotoFile } from '@/lib/photo-file'
import { cn } from '@/lib/utils'
import { PRIMARY, type SourcePhoto } from '../video/VideoClient'
import { addPhoto, rendered, type Decor } from './photos'

/** A car's whole set of photos in one go; the film takes the ten best of them. */
export const MAX_BATCH = 20
const PARALLEL = 4

interface Waiting { file: File; url: string; state: 'ready' | 'sending' | 'failed'; error?: string }

/**
 * The photos of the car: dropped or taken with the outlines, then put in one decor, or kept as
 * they are. Each one joins the film as soon as it is ready.
 */
export function AddPhotos({ workspaceId, vehicleId, decor, imageCost, credits, sender, alone, onAdded, onShort, onVerify, onBusy, onWaiting, onSpent }: {
  workspaceId: string
  vehicleId?: string
  /** The decor chosen for the whole car; null: the photos keep their own background, free. */
  decor: Decor | null
  imageCost: number
  /** Null: unlimited. */
  credits: number | null
  /** Where the page finds how to prepare them all; it answers true when every one is ready. */
  sender: RefObject<(() => Promise<boolean>) | null>
  /** Offer to prepare them on their own, to see them before the film. */
  alone: boolean
  onAdded: (photo: SourcePhoto, file: File, decor: Decor | null) => void
  /** `here`: stopped by this page, before anything was asked of the server. */
  onShort: (missing: { available: number; required: number }, here?: boolean) => void
  onVerify: () => void
  onBusy: (busy: boolean) => void
  /** The photos chosen and not ready yet, and what they will cost. */
  onWaiting: (waiting: { count: number; cost: number }) => void
  onSpent: () => void
}) {
  const tr = useTr()
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [shoot, setShoot] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const urls = useRef(new Set<string>())

  useEffect(() => {
    const made = urls.current
    return () => made.forEach(url => URL.revokeObjectURL(url))
  }, [])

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
  // The photo dropped on the home page before signing in (pending-upload.ts), read once.
  const pendingTaken = useRef(false)
  useEffect(() => {
    if (pendingTaken.current) return
    pendingTaken.current = true
    void takePendingUpload().then(file => { if (file) take([file]) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (!busy) take([...e.dataTransfer.files]) }

  const paying = decor ? waiting.filter(w => rendered(w.file, decor)).length : 0
  const cost = paying * imageCost
  useEffect(() => { onWaiting({ count: waiting.length, cost }) }, [waiting.length, cost, onWaiting])
  const plural = (n: number) => (n === 1 ? '' : 's')

  const send = async (): Promise<boolean> => {
    if (busy) return false
    if (!waiting.length) return true
    setError(null)
    if (credits !== null && credits < cost) { onShort({ available: credits, required: cost }, true); return false }
    setBusy(true)
    onBusy(true)
    const batch = waiting
    const mark = (file: File, patch: Partial<Waiting>) => setWaiting(prev => prev.map(w => (w.file === file ? { ...w, ...patch } : w)))
    let next = 0
    let stop = false
    let ready = 0
    const worker = async () => {
      while (next < batch.length && !stop) {
        const { file } = batch[next++]
        mark(file, { state: 'sending', error: undefined })
        const made = await addPhoto(file, decor, workspaceId, vehicleId)
        if (made.photo) {
          ready++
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
    return ready === batch.length
  }
  useEffect(() => { sender.current = send })

  const parts: ShootPart[] = ['exterior', 'interior']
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

          {(alone || busy) && <button type="button" onClick={() => void send()} disabled={busy} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-as-amber hover:text-as-ink disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : waiting.every(w => w.state === 'failed') ? <RefreshCw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            {busy ? tr('Encore {0} photo{1}…', [waiting.length, plural(waiting.length)])
              : cost ? tr('Voir d’abord les photos · {0} crédit{1}', [cost, plural(cost)]) : tr('Voir d’abord les photos · gratuit')}
          </button>}
          <p className="mt-2 text-xs text-as-muted">{busy ? tr('Comptez environ une minute. Gardez cette page ouverte.') : !decor ? tr('Vos photos restent comme elles sont, gratuitement.') : decor.inside ? tr('Une photo non réussie n’est pas payée.') : tr('Les photos d’intérieur sont gardées telles quelles, sans crédit. Une photo non réussie n’est pas payée.')}</p>
        </>
      )}
      {shoot && <GuidedShoot initialParts={parts} onDone={files => { setShoot(false); if (files.length) take(files) }} />}
    </section>
  )
}
