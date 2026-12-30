'use client'

import { useRef, useState, type DragEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ImagePlus, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { validatePhotoFile, PHOTO_ACCEPT, MAX_PHOTO_MB } from '@/lib/photo-file'
import { putPendingUpload } from '@/lib/pending-upload'
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics/client'
import { useTr } from '@/i18n/tr'

// The home's drop zone, ported from Florelis (14/12/2026), in the last call since 30/12/2026: the visitor drops the photo of a car
// here instead of clicking a generic button. The photo waits in the browser (pending-upload.ts)
// while the account is created, and the editor opens it, ready to render. Signed in, the zone
// goes straight to the editor. Same formats, size limit and messages as the editor's dropzone.
// Set on a dark band: cream strokes and text.
export function HeroPhotoDrop({ className }: { className?: string }) {
  const tr = useTr()
  const LABELS = {
    drop: tr("Déposez la photo d'une voiture"),
    browse: tr('ou choisissez-la sur votre appareil'),
    formats: tr('JPG, PNG ou HEIC, {0} Mo au plus', [MAX_PHOTO_MB]),
    saving: tr('Un instant…'),
  }
  const router = useRouter()
  const { status } = useSession()
  const input = useRef<HTMLInputElement>(null)
  const depth = useRef(0)
  const [dragging, setDragging] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const take = async (file: File | undefined) => {
    if (!file || saving) return
    const problem = validatePhotoFile(file, tr)
    if (problem) { setError(problem); return }
    setError(null)
    setSaving(true)
    trackEvent(ANALYTICS_EVENTS.CTA_CLICKED, { ctaId: 'hero_drop', label: "Déposez la photo d'une voiture", location: 'home_final' })
    // Stored or not (private browsing may refuse it), the visitor goes on: without the photo, the
    // editor simply asks for it again.
    await putPendingUpload(file)
    router.push(status === 'authenticated' ? '/app/create' : '/signup')
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    depth.current = 0
    setDragging(false)
    void take(e.dataTransfer.files[0])
  }

  return (
    <div className={className}>
      <div
        onDragEnter={e => { e.preventDefault(); depth.current += 1; setDragging(true) }}
        onDragOver={e => e.preventDefault()}
        onDragLeave={e => { e.preventDefault(); depth.current -= 1; if (depth.current <= 0) { depth.current = 0; setDragging(false) } }}
        onDrop={onDrop}
        className={cn(
          'rounded-card border-2 border-dashed transition-colors',
          dragging ? 'border-as-sand bg-as-cream/15' : 'border-as-cream/45 bg-as-cream/[0.06] hover:border-as-cream hover:bg-as-cream/10',
        )}
      >
        <button type="button" onClick={() => input.current?.click()} disabled={saving} aria-describedby={error ? 'hero-drop-error' : undefined}
          className="flex w-full items-center gap-3 rounded-card px-3.5 py-3 text-left disabled:cursor-wait sm:gap-4 sm:px-5 sm:py-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-as-action text-as-ink sm:h-12 sm:w-12" aria-hidden>
            {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          </span>
          <span className="min-w-0">
            <span className="block text-base font-semibold leading-snug text-as-cream sm:text-xl">{saving ? LABELS.saving : LABELS.drop}</span>
            <span className="mt-0.5 block text-sm text-as-cream/75">
              {/* On a phone the formats alone: the whole zone is the button, and nothing is dragged there. */}
              <span className="hidden sm:inline">{LABELS.browse} · </span>{LABELS.formats}
            </span>
          </span>
        </button>
        <input ref={input} type="file" accept={PHOTO_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden
          onChange={e => { void take(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <p id="hero-drop-error" role="alert" className="mt-2 text-sm text-as-cream">{error}</p>}
    </div>
  )
}
