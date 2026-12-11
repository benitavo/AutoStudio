'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { Download, ImageIcon, ArrowRight, X, ChevronLeft, ChevronRight, Play, Clock, Clapperboard, CheckCircle2, Circle, Loader2 } from 'lucide-react'
import { bulkDownload, slugForFile } from '@/lib/bulk-download'
import { cn } from '@/lib/utils'
import { MarketingKitModal } from '@/components/app/MarketingKitModal'
import { useTr } from '@/i18n/tr'
import type { Tr } from '@/i18n/tr-core'

interface Photo {
  id:           string
  thumbnailUrl: string | null
  fullUrl:      string | null
  vehicleName:  string | null
  styleUsed:    string | null
  status:       string
  createdAt:    string
  processingMs: number | null
  isVideo:      boolean
  isRetouch:    boolean
}

const STATUS_CLS: Record<string, string> = {
  ENHANCED:   'bg-accent-500 text-white border-accent-500',
  PROCESSING: 'bg-accent-500 text-white border-accent-500',
  QUEUED:     'bg-white/90 text-charcoal border-white/90',
  FAILED:     'bg-rose-500 text-white border-rose-500',
  UPLOADED:   'bg-charcoal-900/60 text-white border-white/15',
  EXPIRED:    'bg-charcoal-900/60 text-white border-white/15',
}

const STATUS_LABEL: Record<string, string> = {
  ENHANCED:   'Rendu',
  PROCESSING: 'En cours',
  QUEUED:     'En attente',
  FAILED:     'Échec',
  UPLOADED:   'Importé',
  EXPIRED:    'Expiré',
}

function timeAgo(iso: string, tr: Tr) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60)    return tr('à l\'instant')
  if (s < 3600)  return tr('il y a {0} min', [Math.floor(s / 60)])
  if (s < 86400) return tr('il y a {0} h', [Math.floor(s / 3600)])
  const d = Math.floor(s / 86400)
  return d === 1 ? tr('hier') : tr('il y a {0} j', [d])
}

function daysUntilExpiry(createdAt: string) {
  const ageMs = Date.now() - new Date(createdAt).getTime()
  const remaining = 30 - Math.floor(ageMs / 86_400_000)
  return Math.max(0, remaining)
}

function markDownloaded(id: string) {
  fetch(`/api/photos/${id}/mark-downloaded`, { method: 'POST', keepalive: true }).catch(() => {})
}

export default function PhotoGrid({ photos }: { photos: Photo[] }) {
  const tr = useTr()
  const [previewIdx, setPreviewIdx] = useState<number | null>(null)
  const [showMarketingKit, setShowMarketingKit] = useState(false)

  // Selection mode: several renders downloaded as one zip (bulk-download.ts).
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null)
  const [zipMessage, setZipMessage] = useState<string | null>(null)
  const downloadable = photos.filter(p => p.status === 'ENHANCED' && p.fullUrl)

  const toggleSelected = useCallback((id: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const stopSelecting = useCallback(() => {
    setSelecting(false)
    setSelected(new Set())
  }, [])

  const downloadSelection = useCallback(async () => {
    const chosen = downloadable.filter(p => selected.has(p.id))
    if (chosen.length === 0 || zipProgress) return
    setZipMessage(null)
    setZipProgress({ done: 0, total: chosen.length })
    try {
      const { ok, failed } = await bulkDownload(
        chosen.map(p => ({
          id: p.id,
          url: p.fullUrl!,
          filename: `${slugForFile(p.vehicleName ?? p.styleUsed ?? 'rendu')}.${p.isVideo ? 'mp4' : 'png'}`,
        })),
        (done, total) => setZipProgress({ done, total }),
      )
      // A downloaded render is kept past the 30-day purge, as with a single download.
      chosen.filter(p => !failed.includes(p.id)).forEach(p => markDownloaded(p.id))
      setZipMessage(failed.length
        ? tr('{0} fichier{1} téléchargé{2}, {3} n’{4} pas pu être récupéré{5}.', [ok, ok > 1 ? 's' : '', ok > 1 ? 's' : '', failed.length, failed.length > 1 ? 'ont' : 'a', failed.length > 1 ? 's' : ''])
        : null)
      if (!failed.length) stopSelecting()
    } catch {
      setZipMessage(tr('Le téléchargement a échoué. Réessayez.'))
    } finally {
      setZipProgress(null)
    }
  }, [downloadable, selected, zipProgress, stopSelecting, tr])

  const preview   = previewIdx !== null ? photos[previewIdx] : null
  const hasPrev   = previewIdx !== null && previewIdx > 0
  const hasNext   = previewIdx !== null && previewIdx < photos.length - 1

  const goPrev = useCallback(() => {
    setShowMarketingKit(false)
    setPreviewIdx(i => (i !== null && i > 0 ? i - 1 : i))
  }, [])

  const goNext = useCallback(() => {
    setShowMarketingKit(false)
    setPreviewIdx(i => (i !== null && i < photos.length - 1 ? i + 1 : i))
  }, [photos.length])

  const close = useCallback(() => {
    setShowMarketingKit(false)
    setPreviewIdx(null)
  }, [])

  useEffect(() => {
    if (previewIdx === null) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft')  goPrev()
      if (e.key === 'ArrowRight') goNext()
      if (e.key === 'Escape')     close()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [previewIdx, goPrev, goNext, close])

  if (photos.length === 0) {
    return (
      <div className="px-6 lg:px-10 py-20 flex flex-col items-center justify-center text-center max-w-sm mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-accent-50 border border-accent-100 flex items-center justify-center mb-5">
          <ImageIcon className="w-7 h-7 text-accent-500" strokeWidth={1.5} />
        </div>
        <h2 className="font-display font-semibold text-lg text-charcoal mb-2">{tr('Aucun rendu encore')}</h2>
        <p className="text-charcoal/50 text-sm mb-6">{tr('Téléchargez une photo de votre véhicule et AutoStudio génère un rendu photoréaliste en 60 secondes.')}</p>
        <Link
          href="/app/editor"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent-500 hover:bg-accent-600 text-white font-semibold text-sm transition-all shadow-sm shadow-accent-500/20"
        >{tr('Générer mon premier rendu')}{' '}<ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    )
  }

  return (
    <>
      {/* Grid */}
      <div className="px-4 sm:px-6 lg:px-10 py-8 max-w-[1480px]">
        {downloadable.length > 1 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            {!selecting ? (
              <button
                onClick={() => setSelecting(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-accent-200 bg-white px-3 py-1.5 font-medium text-charcoal/80 hover:border-accent-300"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={2} />{' '}{tr('Télécharger plusieurs rendus')}</button>
            ) : (
              <>
                <span className="text-charcoal/60">{tr('{0} sélectionné{1}', [selected.size, selected.size > 1 ? 's' : ''])}</span>
                <button
                  onClick={() => setSelected(new Set(downloadable.map(p => p.id)))}
                  className="rounded-lg px-2 py-1.5 font-medium text-accent-600 hover:text-accent-700"
                >{tr('Tout sélectionner')}</button>
                <button
                  onClick={downloadSelection}
                  disabled={selected.size === 0 || !!zipProgress}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent-500 px-3 py-1.5 font-semibold text-white hover:bg-accent-600 disabled:opacity-50"
                >
                  {zipProgress
                    ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> {zipProgress.done}/{zipProgress.total}</>
                    : <><Download className="w-3.5 h-3.5" strokeWidth={2} />{' '}{tr('Télécharger (zip)')}</>}
                </button>
                <button onClick={stopSelecting} disabled={!!zipProgress} className="rounded-lg px-2 py-1.5 text-charcoal/50 hover:text-charcoal/80">{tr('Annuler')}</button>
              </>
            )}
            {zipMessage && <span className="w-full text-amber-700">{zipMessage}</span>}
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
          {photos.map((p, idx) => {
            const expiryDays = p.status === 'ENHANCED' ? daysUntilExpiry(p.createdAt) : null
            const selectable = selecting && p.status === 'ENHANCED' && !!p.fullUrl
            const isSelected = selected.has(p.id)
            return (
            <button
              key={p.id}
              onClick={() => (selecting ? selectable && toggleSelected(p.id) : setPreviewIdx(idx))}
              aria-pressed={selecting ? isSelected : undefined}
              className={cn(
                'group relative aspect-[4/3] rounded-xl overflow-hidden bg-white border border-accent-100 ring-2 hover:border-accent-300 shadow-sm hover:shadow-md hover:shadow-accent-500/10 transition-all text-left',
                isSelected ? 'ring-accent-500' : 'ring-transparent hover:ring-accent-300',
                selecting && !selectable && 'opacity-40 cursor-not-allowed',
              )}
            >
              {selectable && (
                <span className="absolute z-10 bottom-2 right-2 rounded-full bg-white/90 p-0.5 shadow">
                  {isSelected
                    ? <CheckCircle2 className="w-5 h-5 text-accent-600" strokeWidth={2.25} />
                    : <Circle className="w-5 h-5 text-charcoal/40" strokeWidth={2} />}
                </span>
              )}
              {p.thumbnailUrl ? (
                // Older photos still have a base64 data: URI (pre-fal.ai-storage migration) —
                // next/image can't optimize those, so they fall back to a plain <img>.
                p.thumbnailUrl.startsWith('data:') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.thumbnailUrl}
                    alt={p.vehicleName ?? tr('Rendu véhicule')}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <Image
                    src={p.thumbnailUrl}
                    alt={p.vehicleName ?? tr('Rendu véhicule')}
                    fill
                    sizes="(min-width: 1536px) 20vw, (min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                )
              ) : (
                <div className="absolute inset-0 bg-accent-50 flex items-center justify-center">
                  <ImageIcon className="w-8 h-8 text-accent-300" strokeWidth={1.5} />
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-charcoal-900/90 via-charcoal-900/10 to-charcoal-900/30" />

              {p.isVideo && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-charcoal-900/60 backdrop-blur-md flex items-center justify-center">
                    <Play className="w-4 h-4 text-white fill-white" strokeWidth={0} />
                  </div>
                </div>
              )}

              <div className={cn(
                'absolute top-2 right-2 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border backdrop-blur-md',
                STATUS_CLS[p.status] ?? STATUS_CLS.UPLOADED
              )}>
                {tr(STATUS_LABEL[p.status] ?? p.status)}
              </div>

              {expiryDays !== null && expiryDays <= 7 && (
                <div className="absolute top-2 left-2 flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border border-white/20 bg-rose-500/90 text-white backdrop-blur-md">
                  <Clock className="w-2.5 h-2.5" strokeWidth={2.5} />
                  {expiryDays === 0 ? tr('Expire aujourd\'hui') : tr('{0} j restants', [expiryDays])}
                </div>
              )}

              <div className="absolute bottom-0 left-0 right-0 p-3">
                {p.vehicleName && (
                  <div className="text-[13px] font-medium text-charcoal truncate">{p.vehicleName}</div>
                )}
                <div className="text-[11px] text-charcoal/50 mt-0.5 flex items-center gap-1.5">
                  <span>{p.styleUsed ?? tr('Personnalisé')}</span>
                  <span>·</span>
                  <span suppressHydrationWarning>{timeAgo(p.createdAt, tr)}</span>
                </div>
              </div>
            </button>
          )})}
        </div>
      </div>

      {/* Preview modal */}
      {preview && previewIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-charcoal-900/85 backdrop-blur-sm"
          onClick={close}
        >
          <div
            className="relative max-w-5xl w-full max-h-full flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {/* Toolbar */}
            <div className="flex items-center justify-between mb-3">
              <div className="min-w-0">
                {preview.vehicleName && (
                  <div className="text-sm font-medium text-charcoal truncate">{preview.vehicleName}</div>
                )}
                <div className="text-[12px] text-charcoal/50 flex items-center gap-1.5">
                  <span>{preview.styleUsed ?? tr('Personnalisé')}</span>
                  <span>·</span>
                  <span suppressHydrationWarning>{timeAgo(preview.createdAt, tr)}</span>
                  <span>·</span>
                  <span className="tabular-nums">{previewIdx + 1} / {photos.length}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {preview.status === 'ENHANCED' && !preview.isRetouch && (
                  <button
                    onClick={() => setShowMarketingKit(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/[0.12] hover:bg-white/[0.06] text-charcoal font-semibold text-sm transition-all"
                  >
                    <Clapperboard className="w-4 h-4" strokeWidth={2} />{' '}{tr('Kit marketing')}</button>
                )}
                {preview.fullUrl && (
                  <a
                    href={preview.fullUrl}
                    download={`autostudio-${preview.vehicleName ?? preview.id}.${preview.isVideo ? 'mp4' : 'png'}`}
                    onClick={() => markDownloaded(preview.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 text-white font-semibold text-sm transition-all"
                  >
                    <Download className="w-4 h-4" strokeWidth={2} />{' '}{tr('Télécharger')}</a>
                )}
                <button
                  onClick={close}
                  className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-charcoal/70 hover:text-charcoal transition-colors"
                  aria-label={tr('Fermer')}
                >
                  <X className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* Image + side arrows */}
            <div className="relative flex items-center">
              {/* Left arrow */}
              <button
                onClick={goPrev}
                disabled={!hasPrev}
                className={cn(
                  'absolute left-1 sm:left-0 sm:-translate-x-1/2 z-10 w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-all',
                  'bg-charcoal-800/90 border border-white/[0.12] backdrop-blur',
                  hasPrev
                    ? 'text-charcoal hover:bg-white/[0.12] hover:border-white/[0.25] cursor-pointer'
                    : 'text-charcoal/20 cursor-not-allowed'
                )}
                aria-label={tr('Rendu précédent')}
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2} />
              </button>

              {/* Image */}
              <div className="rounded-2xl overflow-hidden border border-white/[0.08] bg-offwhite-300 flex items-center justify-center w-full">
                {preview.fullUrl ? (
                  preview.isVideo ? (
                    <video
                      key={preview.id}
                      src={preview.fullUrl}
                      controls
                      autoPlay
                      loop
                      className="max-h-[75vh] w-auto object-contain"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={preview.id}
                      src={preview.fullUrl}
                      alt={preview.vehicleName ?? tr('Rendu véhicule')}
                      className="max-h-[75vh] w-auto object-contain"
                    />
                  )
                ) : (
                  <div className="h-64 flex flex-col items-center justify-center gap-2 py-16">
                    <ImageIcon className="w-10 h-10 text-charcoal/20" strokeWidth={1.5} />
                    {preview.status === 'EXPIRED' && (
                      <p className="text-xs text-charcoal/40 max-w-[220px] text-center leading-relaxed">{tr('Ce rendu n\'a pas été téléchargé dans les 30 jours et a été supprimé.')}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Right arrow */}
              <button
                onClick={goNext}
                disabled={!hasNext}
                className={cn(
                  'absolute right-1 sm:right-0 sm:translate-x-1/2 z-10 w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-all',
                  'bg-charcoal-800/90 border border-white/[0.12] backdrop-blur',
                  hasNext
                    ? 'text-charcoal hover:bg-white/[0.12] hover:border-white/[0.25] cursor-pointer'
                    : 'text-charcoal/20 cursor-not-allowed'
                )}
                aria-label={tr('Rendu suivant')}
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      )}

      {showMarketingKit && preview && (
        <MarketingKitModal photoId={preview.id} onClose={() => setShowMarketingKit(false)} hasVideoAfter={preview.isVideo} />
      )}
    </>
  )
}
