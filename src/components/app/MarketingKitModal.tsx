'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { X, Clapperboard, Loader2, Download, Music, PenLine, Copy, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { downloadUrlAsFile } from '@/lib/download-file'
import { MUSIC_PRESETS } from '@/lib/marketing-video/music-presets'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { useTr } from '@/i18n/tr'
import { useDialog } from '@/lib/use-dialog'

type Format = 'reel' | 'story' | 'landscape' | 'square'

const FORMATS: { id: Format; label: string }[] = [
  { id: 'reel',      label: 'Reel Instagram / Facebook' },
  { id: 'story',     label: 'Story Instagram / Facebook' },
  { id: 'landscape', label: 'Format paysage' },
  { id: 'square',    label: 'Format carré' },
]

const CTA_PRESETS = [
  'Prêt pour la route.',
  'Demandez votre devis.',
  'Contactez-nous.',
  "Venez l'essayer.",
]

interface Props {
  photoId: string
  onClose: () => void
  /** True when this photo has a real generated video ("Vidéo" mode) — enables the option to
   *  use it as the "Après" segment instead of the static thumbnail. */
  hasVideoAfter?: boolean
}

export function MarketingKitModal({ photoId, onClose, hasVideoAfter = false }: Props) {
  const tr = useTr()
  const dialog = useRef<HTMLDivElement>(null)
  useDialog(dialog, onClose)
  const [format, setFormat]     = useState<Format>('reel')
  const [accentColor, setAccentColor] = useState('#1B1E22')
  const [endText, setEndText]   = useState('')
  const [ctaText, setCtaText]   = useState('')
  const [businessName, setBusinessName] = useState('')
  const [logoUrl, setLogoUrl]   = useState<string | null>(null)
  const [useVideoAfter, setUseVideoAfter] = useState(hasVideoAfter)

  const [musicId, setMusicId] = useState<string | null>(null) // null = "Aucune musique"

  const [status, setStatus]     = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [error, setError]       = useState<string | null>(null)
  const [insufficientCredits, setInsufficientCredits] = useState<{ available: number; required: number } | null>(null)
  const [creditCost, setCreditCost] = useState<number | null>(null)
  // false when the video renderer isn't configured on this deployment (see /api/pricing)
  const [videoAvailable, setVideoAvailable] = useState<boolean | null>(null)
  const [showVerifyModal, setShowVerifyModal] = useState(false)

  const [captionStatus, setCaptionStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [caption, setCaption]   = useState<string | null>(null)
  const [captionError, setCaptionError] = useState<string | null>(null)
  const [copied, setCopied]     = useState(false)

  useEffect(() => {
    fetch('/api/brand-kit/default')
      .then(r => r.json())
      .then(d => {
        if (d.primaryColor) setAccentColor(d.primaryColor)
        if (d.businessName) setBusinessName(d.businessName)
        if (d.logoUrl) setLogoUrl(d.logoUrl)
      })
      .catch(() => {})

    fetch('/api/pricing')
      .then(r => r.json())
      .then(d => {
        const feature = (d.features ?? []).find((f: { key: string }) => f.key === 'marketingVideo')
        if (feature) setCreditCost(feature.creditCost)
        setVideoAvailable(!!feature && feature.enabled !== false)
      })
      .catch(() => setVideoAvailable(false))
  }, [])

  const selectedMusic = MUSIC_PRESETS.find(p => p.id === musicId) ?? null

  const generate = async () => {
    setStatus('loading')
    setError(null)
    setInsufficientCredits(null)
    try {
      const res = await fetch(`/api/photos/${photoId}/marketing-video`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format, accentColor, endText, ctaText, businessName, logoUrl,
          audioTrackUrl: selectedMusic?.url ?? undefined,
          useVideoAfter: hasVideoAfter && useVideoAfter,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 402 || data.error === 'insufficient_credits') {
          setStatus('idle')
          setInsufficientCredits({ available: data.available ?? 0, required: data.required ?? 0 })
          return
        }
        if (data.error === 'email_not_verified') {
          setStatus('idle')
          setShowVerifyModal(true)
          return
        }
        throw new Error(tr(data.error ?? 'Erreur inconnue'))
      }
      setVideoUrl(data.videoUrl)
      setStatus('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Erreur inconnue'))
      setStatus('error')
    }
  }

  const download = () => {
    if (!videoUrl) return
    downloadUrlAsFile(videoUrl, `virtuauto-marketing-${format}-${Date.now()}.mp4`)
      // The file can't be read from here: opened in a tab, from where it can be saved.
      .catch(() => window.open(videoUrl, '_blank', 'noopener'))
  }

  const generateCaption = async () => {
    setCaptionStatus('loading')
    setCaptionError(null)
    try {
      const res = await fetch(`/api/photos/${photoId}/marketing-caption`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ctaText }),
      })
      const data = await res.json()
      if (data.error === 'email_not_verified') {
        setCaptionStatus('idle')
        setShowVerifyModal(true)
        return
      }
      if (!res.ok) throw new Error(tr(data.error ?? 'Erreur inconnue'))
      setCaption(data.caption)
      setCaptionStatus('idle')
    } catch (err) {
      setCaptionError(err instanceof Error ? err.message : tr('Erreur inconnue'))
      setCaptionStatus('error')
    }
  }

  const copyCaption = () => {
    if (!caption) return
    navigator.clipboard.writeText(caption).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  // The caption needs neither the video nor a credit: offered with or without the video renderer.
  const captionBlock = (
    <div className="rounded-card border border-as-line p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-semibold text-as-ink">{tr('Texte pour la publication')}</p>
        {caption && (
          <button onClick={copyCaption} className="text-xs text-as-amber hover:text-as-ink font-medium flex items-center gap-1">
            {copied ? <><Check className="w-3.5 h-3.5" />{' '}{tr('Copié')}</> : <><Copy className="w-3.5 h-3.5" />{' '}{tr('Copier')}</>}
          </button>
        )}
      </div>
      {caption ? (
        <p className="text-sm text-as-muted whitespace-pre-wrap leading-relaxed">{caption}</p>
      ) : (
        <button
          onClick={generateCaption}
          disabled={captionStatus === 'loading'}
          className="flex items-center gap-2 text-sm text-as-amber hover:text-as-ink font-medium disabled:opacity-60"
        >
          {captionStatus === 'loading'
            ? <><Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />{' '}{tr('Génération…')}</>
            : <><PenLine className="w-4 h-4" strokeWidth={1.75} />{' '}{tr('Générer un texte pour la publication')}</>
          }
        </button>
      )}
      {captionError && <p role="alert" className="text-sm text-rose-700 mt-1.5">{captionError}</p>}
    </div>
  )

  const ctaField = (
    <div>
      <label htmlFor="kit-cta" className="mb-2 block text-sm font-semibold text-as-ink">{tr('Appel à l\'action')}</label>
      <input
        id="kit-cta"
        type="text"
        value={ctaText}
        maxLength={120}
        onChange={e => setCtaText(e.target.value)}
        placeholder={tr('Demandez votre devis.')}
        className="w-full rounded-card border border-as-line px-3 py-2 text-sm mb-2 focus:outline-none focus:border-accent-400"
      />
      <div className="flex flex-wrap gap-1.5">
        {CTA_PRESETS.map(preset => (
          <button
            key={preset}
            onClick={() => setCtaText(tr(preset))}
            className="text-xs px-2.5 py-1 rounded-full border border-as-line text-as-muted hover:border-accent-300 hover:text-as-ink transition-colors"
          >
            {tr(preset)}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <>
      <div className="fixed inset-0 z-40 bg-charcoal/30 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div ref={dialog} role="dialog" aria-modal="true" aria-label={tr('Kit marketing')} className="bg-white border border-as-line rounded-card w-full max-w-lg max-h-[90vh] overflow-y-auto pointer-events-auto shadow-card relative">
          <div className="sticky top-0 bg-white border-b border-as-line px-6 py-4 flex items-center justify-between z-10">
            <div className="flex items-center gap-2">
              <Clapperboard className="w-5 h-5 text-as-amber" strokeWidth={1.75} />
              <h3 className="font-display font-semibold text-lg text-as-ink">{tr('Kit marketing')}</h3>
            </div>
            <button onClick={onClose} className="-my-2 -mr-2 grid h-11 w-11 place-items-center rounded-card hover:bg-as-cream text-as-muted" aria-label={tr('Fermer')}>
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="p-6 flex flex-col gap-5">
            {status === 'done' && videoUrl ? (
              <>
                <video src={videoUrl} controls autoPlay loop className="w-full rounded-card border border-as-line" />
                <button
                  onClick={download}
                  className="flex items-center justify-center gap-2 rounded-card bg-as-action hover:bg-as-action-hover text-as-ink px-4 py-3 text-sm font-semibold transition-colors"
                >
                  <Download className="w-4 h-4" strokeWidth={2} />{' '}{tr('Télécharger la vidéo')}</button>

                {captionBlock}

                <button
                  onClick={() => { setStatus('idle'); setVideoUrl(null); setCaption(null) }}
                  className="text-sm text-as-muted hover:text-as-ink py-1"
                >{tr('Générer un autre format')}</button>
              </>
            ) : videoAvailable === null ? (
              <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin text-as-amber" aria-label={tr('Chargement…')} />
            ) : !videoAvailable ? (
              <>
                <p className="text-sm leading-relaxed text-as-muted">{tr('Un texte prêt à publier avec votre photo sur Instagram ou Facebook, sans crédit. La vidéo avant/après arrive bientôt.')}</p>
                {ctaField}
                {captionBlock}
              </>
            ) : (
              <>
                <div>
                  <p className="mb-2 block text-sm font-semibold text-as-ink">{tr('Format')}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {FORMATS.map(f => (
                      <button
                        key={f.id}
                        onClick={() => setFormat(f.id)}
                        aria-pressed={format === f.id}
                        className={cn(
                          'rounded-card border px-3 py-2.5 text-sm font-medium text-left transition-all',
                          format === f.id
                            ? 'border-accent-400 bg-as-cream text-as-amber'
                            : 'border-as-line text-as-muted hover:border-accent-300',
                        )}
                      >
                        {tr(f.label)}
                      </button>
                    ))}
                  </div>
                </div>

                {hasVideoAfter && (
                  <label className="flex items-start gap-3 rounded-card border border-as-line px-3.5 py-3 cursor-pointer hover:border-accent-300 transition-colors">
                    <input
                      type="checkbox"
                      checked={useVideoAfter}
                      onChange={e => setUseVideoAfter(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-accent-300 text-as-amber focus:ring-accent-400"
                    />
                    <span>
                      <span className="block text-sm font-medium text-as-ink">{tr('Utiliser ma vidéo générée comme "Après"')}</span>
                      <span className="block text-xs text-as-muted mt-0.5">{tr('Au lieu de la photo statique, la partie « Après » utilisera votre vidéo animée.')}</span>
                    </span>
                  </label>
                )}

                <div>
                  <label htmlFor="kit-color" className="mb-2 block text-sm font-semibold text-as-ink">{tr('Couleur d\'accent')}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={tr('Couleur d\'accent')}
                      value={accentColor}
                      onChange={e => setAccentColor(e.target.value)}
                      className="w-10 h-10 rounded-card border border-as-line cursor-pointer bg-transparent p-0"
                    />
                    <input
                      id="kit-color"
                      type="text"
                      value={accentColor}
                      onChange={e => setAccentColor(e.target.value)}
                      className="flex-1 rounded-card border border-as-line px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-accent-400"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="kit-end" className="mb-2 block text-sm font-semibold text-as-ink">{tr('Texte de fin')}</label>
                  <input
                    id="kit-end"
                    type="text"
                    value={endText}
                    onChange={e => setEndText(e.target.value)}
                    placeholder={tr('Prêt pour la route.')}
                    className="w-full rounded-card border border-as-line px-3 py-2 text-sm focus:outline-none focus:border-accent-400"
                  />
                </div>

                {ctaField}

                <div>
                  <p className="mb-2 block text-sm font-semibold text-as-ink">{tr('Musique de fond')}</p>
                  <div className="flex flex-col gap-1.5">
                    <button
                      onClick={() => setMusicId(null)}
                      aria-pressed={musicId === null}
                      className={cn(
                        'flex items-center gap-2 rounded-card border px-3 py-2 text-sm text-left transition-all',
                        musicId === null
                          ? 'border-accent-400 bg-as-cream text-as-amber font-medium'
                          : 'border-as-line text-as-muted hover:border-accent-300',
                      )}
                    >{tr('Aucune musique')}</button>
                    {MUSIC_PRESETS.map(preset => (
                      <button
                        key={preset.id}
                        onClick={() => setMusicId(preset.id)}
                        aria-pressed={musicId === preset.id}
                        disabled={!preset.url}
                        className={cn(
                          'flex items-center gap-2 rounded-card border px-3 py-2 text-sm text-left transition-all disabled:opacity-40 disabled:cursor-not-allowed',
                          musicId === preset.id
                            ? 'border-accent-400 bg-as-cream text-as-amber font-medium'
                            : 'border-as-line text-as-muted hover:border-accent-300',
                        )}
                      >
                        <Music className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        {tr(preset.label)}
                        {!preset.url && <span className="text-[11px] text-as-muted ml-auto">{tr('bientôt')}</span>}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-card px-3 py-2">{error}</p>
                )}

                {insufficientCredits && (
                  <div className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-card px-3 py-2.5">
                    <p className="mb-1.5">{tr('Il vous faut {0} crédit{1} pour cette action, il vous en reste {2}.', [insufficientCredits.required, insufficientCredits.required === 1 ? '' : 's', insufficientCredits.available])}</p>
                    <Link href="/app/billing?upgrade=1" className="font-semibold underline underline-offset-2 hover:text-rose-800">{tr('Obtenir des crédits →')}</Link>
                  </div>
                )}

                <button
                  onClick={generate}
                  disabled={status === 'loading'}
                  className="flex items-center justify-center gap-2 rounded-card bg-as-action hover:bg-as-action-hover disabled:opacity-60 disabled:cursor-not-allowed text-as-ink px-4 py-3 text-sm font-semibold transition-colors"
                >
                  {status === 'loading'
                    ? <><Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />{' '}{tr('Génération en cours… (~30-60s)')}</>
                    : <>{tr('Générer la vidéo{0}', [creditCost != null && tr(' · {0} crédit{1}', [creditCost, creditCost === 1 ? '' : 's'])])}</>
                  }
                </button>

                {captionBlock}
              </>
            )}
          </div>
        </div>
      </div>
      {showVerifyModal && <VerifyEmailModal onClose={() => setShowVerifyModal(false)} />}
    </>
  )
}
