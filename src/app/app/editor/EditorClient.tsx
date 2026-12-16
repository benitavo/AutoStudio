'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  Upload, Loader2, Download, ArrowLeft, Sparkles,
  PenLine, Wand2, RefreshCw, Palette, Send, X, Clapperboard, Check, Plus,
  ImagePlus, BadgeCheck, HelpCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { CAR_BACKGROUNDS } from '@/lib/carBackgrounds'
import { downloadUrlAsFile } from '@/lib/download-file'
import { MarketingKitModal } from '@/components/app/MarketingKitModal'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { DictationButton, appendDictation } from '@/components/app/Dictation'
import { EditorTour } from '@/components/app/EditorTour'
import { WaitingTips } from '@/components/app/WaitingTips'
import { PaywallModal, type PaywallCheckout } from '@/components/app/PaywallModal'
import { saveDraft, takeDraft, type PendingAction } from '@/lib/editor-draft'
import { reconcileCheckout, trackPurchase } from '@/lib/checkout-return'
import { announceCredits } from '@/lib/credits-events'
import { validatePhotoFile, PHOTO_ACCEPT, MAX_PHOTO_MB } from '@/lib/photo-file'
import { takePendingUpload } from '@/lib/pending-upload'
import { Logo } from '@/components/Logo'
import { useTr } from '@/i18n/tr'

const MAX_PHOTOS = 5

interface GenState {
  status: 'idle' | 'loading' | 'done' | 'error'
  error?: string
}

interface CreditError {
  /** What the credits ran out on: run again after the payment. */
  action: PendingAction
  available: number
  required: number
}

interface Version {
  id: string
  url: string
  kind: 'generate' | 'retouch'
  processingMs?: number
}

function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// Real bug (a user's upload failed with a raw "Request Entity Too Large" — Vercel hard-caps
// serverless function request bodies at 4.5 Mo, and a phone photo sent at full resolution
// blows well past that once base64-encoded, which inflates size by ~33%). Downscaling here
// means the 20 Mo the dropzone advertises is honest — the actual upload the AI receives stays
// small regardless of the source photo's resolution, since a background swap doesn't benefit
// from more than ~2000px on the long edge anyway.
const MAX_UPLOAD_DIMENSION = 2000
const UPLOAD_JPEG_QUALITY = 0.85

async function prepareImageForUpload(file: File): Promise<{ base64: string; mimeType: string }> {
  try {
    const dataUrl = await readFileAsDataUrl(file)
    const img = new window.Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('decode failed'))
      img.src = dataUrl
    })

    const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight))
    const width  = Math.round(img.naturalWidth * scale)
    const height = Math.round(img.naturalHeight * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas context')
    ctx.drawImage(img, 0, 0, width, height)

    const resizedDataUrl = canvas.toDataURL('image/jpeg', UPLOAD_JPEG_QUALITY)
    return { base64: resizedDataUrl.split(',')[1], mimeType: 'image/jpeg' }
  } catch {
    // HEIC in particular can't be decoded into a canvas by every browser (Safari can, Chrome
    // generally can't) — fall back to sending the original file untouched rather than fail the
    // whole generation over a resize step that's a nice-to-have, not a requirement.
    const dataUrl = await readFileAsDataUrl(file)
    return { base64: dataUrl.split(',')[1], mimeType: file.type || 'image/jpeg' }
  }
}

function splitDataUrl(dataUrl: string): { base64: string; mimeType: string } {
  const match = dataUrl.match(/^data:(.+);base64,(.+)$/)
  if (!match) throw new Error('Format image invalide')
  return { mimeType: match[1], base64: match[2] }
}

// The dealer's own background (showroom, workshop) is kept on this device so it is there at the
// next visit. A downscaled JPEG data URI fits easily in localStorage; if the browser refuses
// (private window, full storage) the background simply lasts for the session.
const CUSTOM_BG_KEY = 'autostudio-custom-background'
const LOGO_PREF_KEY = 'autostudio-logo-on-renders'
const TOUR_KEY = 'autostudio-tour-seen'
// The tour opens by itself only if a first visit is still waiting for its photo after this long:
// someone who starts at once needs no showing around.
const TOUR_DELAY_MS = 20_000
// A car photo of the home page, for a visitor with none at hand.
const EXAMPLE_PHOTO = '/compare/coupe/before.webp'
type BackgroundChoice = typeof CAR_BACKGROUNDS[number]['slug'] | 'custom'
type LogoCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
const LOGO_CORNERS: { id: LogoCorner; label: string }[] = [
  { id: 'top-left', label: 'En haut à gauche' },
  { id: 'top-right', label: 'En haut à droite' },
  { id: 'bottom-left', label: 'En bas à gauche' },
  { id: 'bottom-right', label: 'En bas à droite' },
]

function focusAndScroll(ref: React.RefObject<HTMLElement | null>) {
  ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  if (ref.current instanceof HTMLInputElement || ref.current instanceof HTMLTextAreaElement) {
    window.setTimeout(() => ref.current?.focus(), 300)
  }
}

export default function EditorClient({ userId, hasRendered }: { userId: string; hasRendered: boolean }) {
  const tr = useTr()
  const [files, setFiles]                    = useState<File[]>([])
  const [previews, setPreviews]              = useState<string[]>([])
  const [backgroundSlug, setBackgroundSlug]  = useState<BackgroundChoice>(CAR_BACKGROUNDS[0].slug)
  const [customBg, setCustomBg]              = useState<string | null>(null)
  const [customBgError, setCustomBgError]    = useState<string | null>(null)
  const customBgInputRef                     = useRef<HTMLInputElement>(null)
  const [brandLogo, setBrandLogo]            = useState<string | null | undefined>(undefined)
  const [logoOn, setLogoOn]                  = useState(false)
  const [logoCorner, setLogoCorner]          = useState<LogoCorner>('bottom-right')
  const [characteristics, setCharacteristics] = useState('')
  const [gen, setGen]                        = useState<GenState>({ status: 'idle' })
  const [partialError, setPartialError]      = useState<string | null>(null)
  const [uploadError, setUploadError]        = useState<string | null>(null)
  const [isDragging, setIsDragging]          = useState(false)
  const dragCounter                          = useRef(0)
  const fileInputRef                         = useRef<HTMLInputElement>(null)

  const [versions, setVersions]     = useState<Version[]>([])
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [retouchText, setRetouchText]     = useState('')
  const [retouchStatus, setRetouchStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [retouchError, setRetouchError]   = useState<string | undefined>()
  const [creditError, setCreditError]     = useState<CreditError | null>(null)
  const [showVerifyModal, setShowVerifyModal] = useState(false)
  const [showMarketingKit, setShowMarketingKit] = useState(false)
  // Starts true (badge hidden) to avoid a server/client mismatch flash — localStorage doesn't
  // exist during SSR, so we can only know the real answer after mount.
  const [marketingKitSeen, setMarketingKitSeen] = useState(true)
  const uploadSectionRef  = useRef<HTMLDivElement>(null)
  const styleSectionRef   = useRef<HTMLDivElement>(null)
  const characteristicsRef = useRef<HTMLTextAreaElement>(null)
  const retouchInputRef    = useRef<HTMLInputElement>(null)
  // Set synchronously on the first click, before any await: the button's disabled state only
  // follows on the next render.
  const generating = useRef(false)
  const retouching = useRef(false)

  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [credits, setCredits]         = useState<number | null>(null)
  const [feedbackCreditGranted, setFeedbackCreditGranted] = useState(false)
  const [featureCosts, setFeatureCosts] = useState<Record<string, number>>({})

  useEffect(() => {
    fetch('/api/pricing')
      .then(r => r.json())
      .then(d => {
        const costs: Record<string, number> = {}
        for (const f of d.features ?? []) costs[f.key] = f.creditCost
        setFeatureCosts(costs)
      })
      .catch(() => {})
  }, [])

  const refreshCredits = useCallback(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(d => {
        setCredits((d.monthlyCredits ?? 0) + (d.bonusCredits ?? 0))
        if (typeof d.creditsRemaining === 'number') announceCredits(d.creditsRemaining)
        setFeedbackCreditGranted(!!d.feedbackCreditGranted)
        if (d.workspaceId) setWorkspaceId(d.workspaceId)
      })
      .catch(() => {})
  }, [])

  useEffect(() => { refreshCredits() }, [refreshCredits])

  // The workspace comes from /api/me, which can still be on its way when a dealer clicks right
  // after the page opens (slow network, or a test). Asked again here rather than telling them
  // to reload the page.
  const ensureWorkspaceId = useCallback(async (): Promise<string | null> => {
    if (workspaceId) return workspaceId
    const id: string | null = await fetch('/api/me')
      .then(r => (r.ok ? r.json() : null))
      .then(d => d?.workspaceId ?? null)
      .catch(() => null)
    if (id) setWorkspaceId(id)
    return id
  }, [workspaceId])

  // The dealer's saved background and logo preferences, and the brand kit's logo.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_BG_KEY)
      if (saved?.startsWith('data:image/')) setCustomBg(saved)
      const pref = JSON.parse(localStorage.getItem(LOGO_PREF_KEY) ?? 'null') as { on?: boolean; corner?: LogoCorner } | null
      if (pref?.corner && LOGO_CORNERS.some(c => c.id === pref.corner)) setLogoCorner(pref.corner)
      if (pref?.on) setLogoOn(true)
    } catch { /* storage unavailable: defaults */ }
    fetch('/api/brand-kit/default')
      .then(r => (r.ok ? r.json() : null))
      .then(d => setBrandLogo(d?.logoUrl ?? null))
      .catch(() => setBrandLogo(null))
  }, [])

  const saveLogoPref = useCallback((on: boolean, corner: LogoCorner) => {
    setLogoOn(on)
    setLogoCorner(corner)
    try { localStorage.setItem(LOGO_PREF_KEY, JSON.stringify({ on, corner })) } catch { /* session only */ }
  }, [])

  const pickCustomBackground = useCallback(async (file: File) => {
    const error = validatePhotoFile(file, tr)
    if (error) { setCustomBgError(error); return }
    setCustomBgError(null)
    const prepared = await prepareImageForUpload(file)
    const dataUrl = `data:${prepared.mimeType};base64,${prepared.base64}`
    setCustomBg(dataUrl)
    setBackgroundSlug('custom')
    try { localStorage.setItem(CUSTOM_BG_KEY, dataUrl) } catch { /* too big or blocked: session only */ }
  }, [tr])
  useEffect(() => { setMarketingKitSeen(localStorage.getItem('autostudio-marketing-kit-seen') === '1') }, [])

  const selected = selectedIdx !== null ? versions[selectedIdx] : null

  // ── Guided tour, example photo, dictation ────────────────────────────────
  const [tourOpen, setTourOpen]               = useState(false)
  const [loadingExample, setLoadingExample]   = useState(false)
  const [dictation, setDictation]             = useState<{ field: 'characteristics' | 'retouch'; text: string } | null>(null)
  const endTour = useCallback(() => {
    setTourOpen(false)
    try { localStorage.setItem(TOUR_KEY, '1') } catch { /* shown again next time */ }
  }, [])
  const idle = files.length === 0 && versions.length === 0 && gen.status === 'idle'
  useEffect(() => {
    if (hasRendered || !idle) return
    try { if (localStorage.getItem(TOUR_KEY)) return } catch { return }
    const timer = window.setTimeout(() => setTourOpen(true), TOUR_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [hasRendered, idle])

  // The choice of files is made here, outside any state updater: an updater must stay pure (React
  // runs it twice in development, which used to add every preview twice).
  const addFiles = useCallback((incoming: File[]) => {
    const room = MAX_PHOTOS - files.length
    if (room <= 0) {
      setUploadError(tr('Vous pouvez importer jusqu\'à {0} photos.', [MAX_PHOTOS]))
      return
    }
    const accepted: File[] = []
    for (const f of incoming) {
      if (accepted.length >= room) break
      const error = validatePhotoFile(f, tr)
      if (error) { setUploadError(error); continue }
      accepted.push(f)
    }
    if (accepted.length === 0) return
    setUploadError(null)
    const urls = accepted.map(f => URL.createObjectURL(f))
    setFiles(prev => [...prev, ...accepted])
    setPreviews(prev => [...prev, ...urls])
    setGen({ status: 'idle' })
  }, [files.length, tr])

  const tryExample = async () => {
    setLoadingExample(true)
    try {
      const blob = await (await fetch(EXAMPLE_PHOTO)).blob()
      addFiles([new File([blob], 'exemple.webp', { type: 'image/webp' })])
    } catch {
      setUploadError(tr('Connexion au serveur impossible. Réessayez.'))
    }
    setLoadingExample(false)
  }

  // A photo dropped on the home page before the account (pending-upload.ts) opens here once,
  // ready to render. The ref keeps React's development double-run from taking it twice.
  const pendingTaken = useRef(false)
  useEffect(() => {
    if (pendingTaken.current) return
    pendingTaken.current = true
    void takePendingUpload().then(file => { if (file) addFiles([file]) })
  }, [addFiles])

  const removeFile = useCallback((idx: number) => {
    setFiles(prev => prev.filter((_, i) => i !== idx))
    setPreviews(prev => {
      URL.revokeObjectURL(prev[idx])
      return prev.filter((_, i) => i !== idx)
    })
  }, [])

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    dragCounter.current = 0
    setIsDragging(false)
    const dropped = Array.from(e.dataTransfer.files)
    if (dropped.length) addFiles(dropped)
  }, [addFiles])

  // Counter-based (not a single boolean) because dragging over a child element fires
  // dragleave on the parent before dragenter on the child — a naive enter/leave toggle would
  // flicker the highlight off while the pointer is still inside the dropzone.
  const onDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    dragCounter.current += 1
    setIsDragging(true)
  }, [])

  const onDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    dragCounter.current -= 1
    if (dragCounter.current <= 0) {
      dragCounter.current = 0
      setIsDragging(false)
    }
  }, [])

  const handleGenerate = useCallback(async () => {
    // One batch at a time: each request is a debited render, so a double click must not send
    // the photos twice, even while the workspace is still being fetched below.
    if (generating.current) return
    if (files.length === 0) {
      setGen({ status: 'error', error: tr('Ajoutez au moins une photo de votre véhicule avant de générer.') })
      focusAndScroll(uploadSectionRef)
      return
    }
    if (backgroundSlug === 'custom' && !customBg) {
      setGen({ status: 'error', error: tr('Importez la photo de votre fond, ou choisissez un des décors proposés.') })
      focusAndScroll(styleSectionRef)
      return
    }
    generating.current = true
    const withLogo = logoOn && !!brandLogo
    setGen({ status: 'loading' })
    setPartialError(null)
    try {
      const wsId = await ensureWorkspaceId()
      if (!wsId) throw new Error(tr('Votre session a expiré : rechargez la page, puis reconnectez-vous si besoin.'))
      const prepared = await Promise.all(files.map(prepareImageForUpload))
      type SwapResult = { photoId?: string; enhancedUrl?: string; processingMs?: number; error?: string; code?: string; available?: number; required?: number }

      // One request per photo, in parallel: several photos in a single body blow past Vercel's
      // 4.5 Mo request limit. Each request's outcome is folded into one result per photo, in
      // upload order, so a single failure doesn't discard the renders that did succeed.
      const results = await Promise.all(prepared.map(async (p): Promise<SwapResult> => {
        try {
          const res = await fetch('/api/background-swap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              images: [{ base64: p.base64, mimeType: p.mimeType }],
              backgroundSlug,
              characteristics: characteristics.trim() || undefined,
              workspaceId: wsId,
              ...(backgroundSlug === 'custom' && customBg ? { customBackground: splitDataUrl(customBg) } : {}),
              ...(withLogo ? { logo: { corner: logoCorner } } : {}),
            }),
          })
          // A non-JSON body means the request never reached our route handler at all (e.g. the
          // platform itself rejecting an oversized payload with a plain-text "Request Entity Too
          // Large") — surface something a user can act on instead of the raw parse exception.
          const data = await res.json().catch(() => null)
          if (!data) {
            return { error: res.status === 413
              ? tr('Cette photo est trop volumineuse. Essayez une version compressée.')
              : tr('Le serveur a renvoyé une réponse inattendue. Réessayez.') }
          }
          if (res.status === 402 || data.error === 'insufficient_credits') {
            return { error: tr('Crédits insuffisants'), code: 'insufficient_credits', available: data.available, required: data.required }
          }
          if (data.error === 'email_not_verified') return { error: tr(data.message), code: 'email_not_verified' }
          if (data.error === 'no_logo') return { error: tr(data.message) }
          if (!res.ok) return { error: tr(data.error ?? 'Erreur inconnue') }
          const result = (data.results as SwapResult[])[0] ?? { error: 'La génération a échoué.' }
          return result.error ? { ...result, error: tr(result.error) } : result
        } catch {
          return { error: tr('Connexion au serveur impossible. Réessayez.') }
        }
      }))

      const successes = results.filter(r => r.enhancedUrl)
      const failures = results.filter(r => r.error)
      const outOfCredits = results.find(r => r.code === 'insufficient_credits')
      const needsVerification = results.some(r => r.code === 'email_not_verified')

      if (successes.length === 0) {
        if (outOfCredits) {
          setGen({ status: 'idle' })
          setCreditError({ action: 'generate', available: outOfCredits.available ?? 0, required: outOfCredits.required ?? 0 })
          refreshCredits()
          return
        }
        if (needsVerification) {
          setGen({ status: 'idle' })
          setShowVerifyModal(true)
          return
        }
        throw new Error(failures[0]?.error ?? tr('La génération a échoué.'))
      }

      setVersions(prev => {
        const startIdx = prev.length
        setSelectedIdx(startIdx)
        return [...prev, ...successes.map(r => ({ id: r.photoId!, url: r.enhancedUrl!, kind: 'generate' as const, processingMs: r.processingMs }))]
      })
      setGen({ status: 'done' })
      if (failures.length > 0) {
        const reason = outOfCredits ? tr(' : crédits insuffisants') : needsVerification ? tr(' : vérifiez votre adresse e-mail') : ''
        setPartialError(tr('{0} photo{1} sur {2} n\'{3} pas pu être traitée{4}{5}.', [failures.length, failures.length > 1 ? 's' : '', files.length, failures.length > 1 ? 'ont' : 'a', failures.length > 1 ? 's' : '', reason]))
      }
      refreshCredits()
    } catch (err) {
      setGen({ status: 'error', error: err instanceof Error ? err.message : tr('Erreur inconnue') })
    } finally {
      generating.current = false
    }
  }, [files, ensureWorkspaceId, backgroundSlug, characteristics, refreshCredits, customBg, logoOn, brandLogo, logoCorner, tr])

  const handleRetouch = useCallback(async () => {
    if (!retouchText.trim() || !selected || retouching.current) return
    retouching.current = true
    setRetouchStatus('loading')
    setRetouchError(undefined)
    try {
      const wsId = await ensureWorkspaceId()
      if (!wsId) throw new Error(tr('Votre session a expiré : rechargez la page, puis reconnectez-vous si besoin.'))
      // selected.url is a real hosted Blob URL in the normal case (that's the whole point of
      // the Blob migration) — only genuinely-old data: URIs (from before that migration, or a
      // storage-outage fallback) need the base64 split. Sending the URL and letting the server
      // fetch it keeps this request tiny regardless of the image's size, same reasoning as the
      // upload-side fix.
      const payload = selected.url.startsWith('data:')
        ? (() => { const { base64, mimeType } = splitDataUrl(selected.url); return { imageData: base64, mimeType } })()
        : { imageUrl: selected.url }
      const res = await fetch('/api/retouch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          instruction: retouchText.trim(),
          workspaceId: wsId,
          styleSlug: backgroundSlug,
        }),
      })
      const data = await res.json().catch(() => {
        throw new Error(res.status === 413
          ? tr('Ce rendu est trop volumineux pour être retouché.')
          : tr('Le serveur a renvoyé une réponse inattendue. Réessayez.'))
      })
      if (!res.ok) {
        if (res.status === 402 || data.error === 'insufficient_credits') {
          setRetouchStatus('idle')
          setCreditError({ action: 'retouch', available: data.available ?? 0, required: data.required ?? 0 })
          return
        }
        if (data.error === 'email_not_verified') {
          setRetouchStatus('idle')
          setShowVerifyModal(true)
          return
        }
        throw new Error(tr(data.error ?? 'Erreur inconnue'))
      }
      setVersions(prev => {
        const next = [...prev, { id: data.photoId, url: data.enhancedUrl, kind: 'retouch' as const, processingMs: data.processingMs }]
        setSelectedIdx(next.length - 1)
        return next
      })
      setRetouchText('')
      setRetouchStatus('idle')
      refreshCredits()
    } catch (err) {
      setRetouchError(err instanceof Error ? err.message : tr('Erreur inconnue'))
      setRetouchStatus('error')
    } finally {
      retouching.current = false
    }
  }, [retouchText, selected, ensureWorkspaceId, backgroundSlug, refreshCredits, tr])

  // ── Payment window ────────────────────────────────────────────────────────
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null)
  const [checkoutError, setCheckoutError]     = useState<string | null>(null)
  const [paymentNotice, setPaymentNotice]     = useState<{ ok: boolean; text: string } | null>(null)
  const [resume, setResume]                   = useState<PendingAction | null>(null)

  const startCheckout = async (body: PaywallCheckout) => {
    if (!workspaceId || !creditError) return
    setCheckoutLoading('pack' in body ? body.pack : body.plan)
    setCheckoutError(null)
    try {
      // The work is stored before the page leaves for Stripe.
      await saveDraft(userId, { files, backgroundSlug, characteristics, retouchText, versions, selectedIdx, action: creditError.action })
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, workspaceId, returnTo: 'editor' }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) throw new Error(tr(data?.message ?? data?.error ?? 'Le paiement est temporairement indisponible. Réessayez dans un instant.'))
      window.location.href = data.url
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : tr('Le paiement a échoué. Réessayez.'))
      setCheckoutLoading(null)
    }
  }

  // Back from Stripe: the work comes back, and once the payment is confirmed the stopped action
  // runs again. Once per page load: React mounts twice in development.
  const returnHandled = useRef(false)
  useEffect(() => {
    if (returnHandled.current) return
    const params = new URLSearchParams(window.location.search)
    const outcome = params.get('checkout')
    if (!outcome) return
    returnHandled.current = true
    const sessionId = params.get('session_id')
    window.history.replaceState(null, '', window.location.pathname)
    void (async () => {
      const draft = await takeDraft(userId)
      if (draft) {
        setFiles(draft.files)
        setPreviews(draft.files.map(f => URL.createObjectURL(f)))
        setBackgroundSlug(draft.backgroundSlug as BackgroundChoice)
        setCharacteristics(draft.characteristics)
        setRetouchText(draft.retouchText)
        setVersions(draft.versions)
        setSelectedIdx(draft.selectedIdx)
      }
      if (outcome !== 'success' || !sessionId) return
      const [paid] = await Promise.all([reconcileCheckout(sessionId), trackPurchase(sessionId)])
      refreshCredits()
      if (!paid || paid.status === 'skipped') {
        setPaymentNotice({ ok: false, text: tr('Votre paiement est en cours de confirmation. Vos crédits arrivent dans un instant : rechargez la page si besoin.') })
        return
      }
      setPaymentNotice({ ok: true, text: tr('Paiement reçu, merci ! Vous avez {0} crédits.', [(paid.monthlyCredits + paid.bonusCredits).toLocaleString(tr.intl)]) })
      if (draft) setResume(draft.action)
    })()
  }, [userId, refreshCredits, tr])

  useEffect(() => {
    if (!resume || !workspaceId) return
    // The custom background is read back from localStorage on its own.
    if (resume === 'generate' && (files.length === 0 || (backgroundSlug === 'custom' && !customBg))) return
    if (resume === 'retouch' && (!selected || !retouchText.trim())) return
    setResume(null)
    void (resume === 'generate' ? handleGenerate() : handleRetouch())
  }, [resume, workspaceId, files, backgroundSlug, customBg, selected, retouchText, handleGenerate, handleRetouch])

  const handleDownload = async () => {
    const url = selected?.url
    if (!url) return
    await downloadUrlAsFile(url, `autostudio-${backgroundSlug}-${Date.now()}.png`)
  }

  // Deliberately does NOT require `files` — the button always stays clickable so a click with
  // no photo yet still reaches handleGenerate(), which shows a clear "add a photo" message and
  // scrolls to the upload zone, instead of silently doing nothing (a real bug report: a user
  // clicked a disabled-looking button repeatedly and assumed the site was broken).
  const canGenerate = gen.status !== 'loading'
  const canRetouch  = !!selected && retouchStatus !== 'loading'

  return (
    <div className="min-h-screen bg-as-cream text-as-ink">
      {/* Topbar */}
      {/* Phone: the header scrolls away (max-lg:static) to leave room for the photo, the
          backgrounds and the sticky Generate button above the tab bar. */}
      <header className="max-lg:static sticky top-0 z-10 flex items-center justify-between h-16 px-3 sm:px-5 border-b border-as-line bg-white/95 backdrop-blur-xl">
        <Link href="/app" className="flex items-center gap-2 text-as-muted hover:text-as-ink text-sm transition-colors shrink-0">
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{tr('Tableau de bord')}</span>
        </Link>
        {/* The sidebar carries the logo on a computer; the phone, without sidebar, shows it here. */}
        <Link href="/" aria-label={tr('AutoStudio, site public')} className="shrink-0 lg:hidden">
          <Logo className="h-4 sm:h-5" />
        </Link>
        {/* Turns into a standing "recharge" prompt at 0 rather than a passive "0 crédits" —
            this is a permanent, always-visible reminder regardless of where the zero-credit
            moment was actually triggered (generate, video, retouch, kit marketing). */}
        <Link
          href={credits === 0 ? '/app/billing?upgrade=1' : '/app/billing'}
          className={cn(
            'shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors',
            credits === 0
              ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 animate-pulse'
              : 'bg-as-cream border-as-line text-as-amber hover:bg-accent-100',
          )}
        >
          {credits === null ? '…' : credits === 0 ? tr('S\'abonner') : tr('{0} crédit{1}', [credits.toLocaleString(tr.intl), credits === 1 ? '' : 's'])}
        </Link>
      </header>

      {paymentNotice && (
        <div role="status" className="mx-auto max-w-[1200px] mt-4 px-4 sm:px-5">
          <div className={cn('flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium', paymentNotice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800')}>
            <span>{paymentNotice.text}</span>
            <button onClick={() => setPaymentNotice(null)} aria-label={tr('Fermer')} className="hit-area relative shrink-0"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {/* Step tracker — the layout below already follows this exact order (see the order-*
          comment further down); this just makes that implicit sequence visible so a first-time
          user knows what's coming before they start, and where they are once they have. */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-5 pt-5 sm:pt-6">
        <ol className="flex items-center justify-center gap-2 sm:gap-3">
          {([
            { n: 1, label: tr('Photos'), done: files.length > 0 },
            { n: 2, label: tr('Fond'), done: files.length > 0 },
            { n: 3, label: tr('Résultat'), done: versions.length > 0 },
          ] as const).map((step, i) => (
            <li key={step.n} className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-colors',
                  step.done ? 'bg-as-action text-as-ink' : 'bg-accent-100 text-as-amber border border-as-line',
                )}>
                  {step.done ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : step.n}
                </span>
                <span className={cn('text-xs font-medium transition-colors', step.done ? 'text-as-muted' : 'text-as-muted')}>
                  {step.label}
                </span>
              </div>
              {i < 2 && <div className={cn('w-6 sm:w-12 h-px transition-colors', step.done ? 'bg-accent-400' : 'bg-accent-200')} />}
            </li>
          ))}
        </ol>
      </div>

      <div className="max-w-[1200px] mx-auto px-4 sm:px-5 py-6 sm:py-8 grid lg:grid-cols-[1fr_380px] gap-6 lg:gap-8 items-start">

        {/* Left: upload + result — `contents` on mobile lets children join the outer grid's
            order flow; becomes a real flex column again from lg+ (see order-* on each child) */}
        <div className="contents lg:flex lg:flex-col lg:gap-6">

          {/* Upload zone — up to MAX_PHOTOS photos of the same vehicle */}
          <div
            ref={uploadSectionRef}
            data-tour="photos"
            className={cn(
              'order-1 lg:order-none relative rounded-3xl border-2 border-dashed transition-all',
              isDragging
                ? 'border-accent-500 bg-accent-100 scale-[1.01]'
                : files.length > 0
                  ? 'border-as-line'
                  : 'border-as-line bg-accent-50/40 hover:border-accent-400 hover:bg-as-cream cursor-pointer',
            )}
            onDrop={onDrop}
            onDragOver={e => e.preventDefault()}
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
            onClick={() => files.length === 0 && fileInputRef.current?.click()}
          >
            {files.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 py-20 px-8">
                <div className="w-16 h-16 rounded-2xl bg-accent-100 border border-as-line flex items-center justify-center">
                  <Upload className="w-7 h-7 text-as-amber" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-as-muted mb-1">
                    {isDragging ? tr('Lâchez vos photos ici') : tr('Déposez vos photos de véhicule')}
                  </p>
                  <p className="text-sm text-as-muted">{tr('Jusqu\'à {0} photos · JPG, PNG, HEIC · jusqu\'à {1} Mo chacune', [MAX_PHOTOS, MAX_PHOTO_MB])}</p>
                </div>
                <button
                  className="px-5 py-2.5 rounded-xl bg-white border border-as-line text-sm font-medium text-as-muted hover:text-as-ink hover:border-accent-400 transition-all"
                  onClick={e => { e.stopPropagation(); fileInputRef.current?.click() }}
                >{tr('Choisir des fichiers')}</button>
                <button
                  data-try-example
                  disabled={loadingExample}
                  className="min-h-11 -my-2 px-2 text-sm text-as-muted hover:text-as-ink underline underline-offset-4 disabled:opacity-50"
                  onClick={e => { e.stopPropagation(); void tryExample() }}
                >{tr('Pas de photo sous la main ? Essayez avec la nôtre')}</button>
              </div>
            ) : (
              <div className="p-4 grid grid-cols-3 sm:grid-cols-5 gap-2">
                {previews.map((src, i) => (
                  <div key={src} className="relative aspect-square rounded-xl overflow-hidden border border-as-line bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      onClick={e => { e.stopPropagation(); removeFile(i) }}
                      aria-label={tr('Retirer cette photo')}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-charcoal/70 hover:bg-charcoal/90 text-white flex items-center justify-center transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {files.length < MAX_PHOTOS && (
                  <button
                    onClick={e => { e.stopPropagation(); fileInputRef.current?.click() }}
                    className="aspect-square rounded-xl border-2 border-dashed border-as-line hover:border-accent-400 hover:bg-as-cream flex flex-col items-center justify-center gap-1 text-as-amber hover:text-as-ink transition-all"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[11px] font-medium">{tr('Ajouter')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Shown right where the scroll-to-upload-zone behaviour above actually lands the
              user, instead of only in the generic error box further down the page which they'd
              have to keep scrolling to find. */}
          {(uploadError || (files.length === 0 && gen.status === 'error')) && (
            <p className="order-1 lg:order-none -mt-3 text-sm text-rose-600 text-center">
              {uploadError ?? gen.error}
            </p>
          )}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={PHOTO_ACCEPT}
            className="hidden"
            onChange={e => {
              const picked = Array.from(e.target.files ?? [])
              if (picked.length) addFiles(picked)
              e.target.value = ''
            }}
          />

          {/* Result */}
          {selected && (
            <div className="order-2 lg:order-none rounded-3xl border border-as-line bg-white overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-as-line">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-as-amber" />
                  <span className="font-semibold text-sm text-as-amber">
                    {selected.kind === 'retouch' ? tr('Retouche appliquée') : tr('Rendu généré')}
                  </span>
                  {selected.processingMs && (
                    <span className="text-xs text-as-muted ml-1">
                      {(selected.processingMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {selected.kind === 'generate' && (
                    <button
                      onClick={() => {
                        setShowMarketingKit(true)
                        localStorage.setItem('autostudio-marketing-kit-seen', '1')
                        setMarketingKitSeen(true)
                      }}
                      className="relative flex items-center gap-1.5 px-4 py-2 rounded-xl border border-as-line text-as-amber hover:bg-as-cream text-xs font-semibold transition-all"
                    >
                      {/* Fades away for good once clicked once — a badge that never goes away
                          stops meaning "new" and just becomes decoration nobody trusts. */}
                      {!marketingKitSeen && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                      )}
                      <Clapperboard className="w-3.5 h-3.5" />{tr('Kit marketing')}</button>
                  )}
                  <button
                    onClick={handleDownload}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-as-action hover:bg-as-action-hover text-as-ink text-xs font-semibold transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />{tr('Télécharger')}</button>
                </div>
              </div>

              {/* Quick actions — horizontal scroll strip on mobile, vertical rail from sm+ */}
              <div className="flex sm:hidden gap-2 overflow-x-auto px-3 py-2.5 border-b border-as-line">
                {[
                  { label: tr('Fond'),      icon: Palette,    onClick: () => focusAndScroll(styleSectionRef),        disabled: false },
                  { label: tr('Prompt'),    icon: PenLine,    onClick: () => focusAndScroll(characteristicsRef),     disabled: false },
                  { label: tr('Régénérer'), icon: RefreshCw,  onClick: () => { if (canGenerate) handleGenerate() },  disabled: !canGenerate },
                  { label: tr('Retoucher'), icon: Wand2,      onClick: () => focusAndScroll(retouchInputRef),        disabled: false },
                ].map(action => (
                  <button
                    key={action.label}
                    onClick={action.onClick}
                    disabled={action.disabled}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium whitespace-nowrap shrink-0 border transition-colors',
                      action.disabled
                        ? 'text-charcoal/20 border-as-line cursor-not-allowed'
                        : 'text-as-muted border-as-line hover:text-as-amber hover:bg-as-cream',
                    )}
                  >
                    <action.icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    {action.label}
                  </button>
                ))}
              </div>

              <div className="flex">
                {/* Quick actions rail (desktop) */}
                <div className="hidden sm:flex flex-col shrink-0 w-36 border-r border-as-line py-2">
                  {[
                    { label: tr('Changer le fond'),    icon: Palette,    onClick: () => focusAndScroll(styleSectionRef),        disabled: false },
                    { label: tr('Modifier le prompt'), icon: PenLine,   onClick: () => focusAndScroll(characteristicsRef),     disabled: false },
                    { label: tr('Régénérer'),          icon: RefreshCw, onClick: () => { if (canGenerate) handleGenerate() },  disabled: !canGenerate },
                    { label: tr('Retoucher'),          icon: Wand2,     onClick: () => focusAndScroll(retouchInputRef),        disabled: false },
                  ].map(action => (
                    <button
                      key={action.label}
                      onClick={action.onClick}
                      disabled={action.disabled}
                      className={cn(
                        'flex items-center gap-2 px-4 py-3 text-left text-[13px] font-medium border-b border-as-line last:border-b-0 transition-colors',
                        action.disabled ? 'text-charcoal/20 cursor-not-allowed' : 'text-as-muted hover:text-as-amber hover:bg-as-cream',
                      )}
                    >
                      <action.icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      {action.label}
                    </button>
                  ))}
                </div>

                {/* Main result + version thumbnails */}
                <div className="flex-1 flex flex-col sm:flex-row min-w-0">
                  <div className="flex-1 min-w-0 bg-as-cream flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      key={selected.id}
                      src={selected.url}
                      alt={tr('Véhicule généré')}
                      className="w-full object-contain"
                      style={{ maxHeight: 520 }}
                    />
                  </div>

                  {versions.length > 1 && (
                    <div className="w-full sm:w-24 shrink-0 border-t sm:border-t-0 sm:border-l border-as-line overflow-x-auto sm:overflow-x-visible sm:overflow-y-auto py-2 sm:py-3 px-2 flex flex-row sm:flex-col gap-2" style={{ maxHeight: 520 }}>
                      {versions.map((v, i) => (
                        <button
                          key={v.id}
                          onClick={() => setSelectedIdx(i)}
                          className={cn(
                            'w-20 sm:w-auto shrink-0 rounded-xl overflow-hidden border-2 transition-all text-left',
                            i === selectedIdx ? 'border-accent-500 ring-2 ring-accent-200' : 'border-transparent hover:border-as-line',
                          )}
                        >
                          {v.url.startsWith('data:') ? (
                            // Older versions still have a base64 data: URI (pre-fal.ai-storage
                            // migration) — next/image can't optimize those.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={v.url} alt="" className="w-full aspect-[4/3] object-cover" />
                          ) : (
                            <div className="relative w-full aspect-[4/3]">
                              <Image src={v.url} alt="" fill sizes="96px" className="object-cover" />
                            </div>
                          )}
                          <p className="text-[10px] text-center text-as-muted py-1 truncate px-1">{tr('Version {0}', [i + 1])}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Retouch bar */}
              <div className="border-t border-as-line px-4 pt-3 pb-0 flex items-center justify-between">
                <span className="text-[11px] text-as-muted">{tr('Retouche — Coûte {0} crédit{1}', [featureCosts.imageRetouch ?? 1, (featureCosts.imageRetouch ?? 1) === 1 ? '' : 's'])}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center gap-2 bg-charcoal/60">
                <DictationButton className="bg-white" onText={t => setRetouchText(prev => appendDictation(prev, t))} onStatus={text => setDictation({ field: 'retouch', text })} />
                <input
                  ref={retouchInputRef}
                  type="text"
                  value={retouchText}
                  onChange={e => setRetouchText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && canRetouch && retouchText.trim()) handleRetouch() }}
                  placeholder={tr('Ex : atténuer les reflets sur le pare-brise, éclaircir légèrement la carrosserie…')}
                  className="flex-1 min-w-0 bg-white border border-as-line rounded-xl px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:ring-2 focus:ring-accent-100 transition-all"
                />
                <button
                  onClick={handleRetouch}
                  disabled={!canRetouch || !retouchText.trim()}
                  className={cn(
                    'flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shrink-0',
                    canRetouch && retouchText.trim()
                      ? 'bg-as-action hover:bg-as-action-hover text-as-ink cursor-pointer'
                      : 'bg-as-line text-as-muted cursor-not-allowed',
                  )}
                >
                  {retouchStatus === 'loading' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{tr('Appliquer')}</button>
              </div>
              {dictation?.field === 'retouch' && dictation.text && <p aria-live="polite" className="px-4 py-2 text-xs text-charcoal/60 italic">{dictation.text}</p>}
              {retouchStatus === 'error' && retouchError && (
                <div className="px-4 pb-3 -mt-1">
                  <p className="text-xs text-rose-600">{retouchError}</p>
                </div>
              )}
            </div>
          )}

          {/* Characteristics */}
          <div className="order-6 lg:order-none rounded-2xl border border-as-line bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-as-line flex items-center gap-2">
              <PenLine className="w-4 h-4 text-as-amber" strokeWidth={1.75} />
              <div className="flex-1">
                <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Caractéristiques')}</h2>
                <p className="text-xs text-as-muted mt-0.5">{tr('Précisez votre projet — optionnel')}</p>
              </div>
              <DictationButton onText={t => setCharacteristics(prev => appendDictation(prev, t))} onStatus={text => setDictation({ field: 'characteristics', text })} />
            </div>
            <div className="p-4">
              <textarea
                ref={characteristicsRef}
                value={characteristics}
                onChange={e => setCharacteristics(e.target.value)}
                placeholder={tr('Ex : garder un léger reflet sur la carrosserie, cadrage serré sur l\'avant du véhicule…')}
                rows={4}
                className="w-full bg-as-cream border border-as-line rounded-xl px-4 py-3 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:ring-2 focus:ring-accent-100 resize-none transition-all"
              />
              {dictation?.field === 'characteristics' && dictation.text && <p aria-live="polite" className="text-xs text-charcoal/60 italic mt-2">{dictation.text}</p>}
              <p className="text-xs text-as-muted mt-2">{tr('Ces précisions seront transmises à l\'IA pour personnaliser le rendu.')}</p>
            </div>
          </div>

          {/* Tips */}
          <div className="order-9 lg:order-none rounded-2xl border border-as-line bg-as-cream p-5">
            <p className="text-[11px] font-semibold text-as-muted uppercase tracking-widest mb-3">{tr('Conseils photo')}</p>
            <ul className="flex flex-col gap-2.5 text-xs text-as-muted leading-relaxed">
              <li className="flex items-start gap-2">
                <span>📸</span>
                <span>{tr('Photographiez le véhicule de 3/4 avant, avec la carrosserie entière visible')}</span>
              </li>
              <li className="flex items-start gap-2">
                <span>☀️</span>
                <span>{tr('La lumière naturelle du jour donne les meilleurs résultats')}</span>
              </li>
              <li className="flex items-start gap-2">
                <span>🚗</span>
                <span>{tr('Évitez les reflets et ombres portées trop marquées sur la carrosserie')}</span>
              </li>
            </ul>
            <button onClick={() => setTourOpen(true)} className="mt-3 min-h-11 inline-flex items-center gap-1.5 text-xs font-medium text-as-muted hover:text-as-ink underline underline-offset-4">
              <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden />{tr('Revoir le guide')}</button>
          </div>

          {/* The "no photo yet" case is already shown right next to the upload zone above
              (that's where handleGenerate scrolls to) — only render this one for errors that
              happen once files exist, e.g. an API failure, so the message isn't duplicated. */}
          {gen.status === 'error' && files.length > 0 && (
            <div role="alert" className="order-10 lg:order-none rounded-2xl bg-rose-50 border border-rose-200 px-5 py-4 text-sm text-rose-700">
              {gen.error}
            </div>
          )}
          {partialError && (
            <div role="alert" className="order-10 lg:order-none rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-700">
              {partialError}
            </div>
          )}
        </div>

        {/* Right: background + generate */}
        <div className="contents lg:flex lg:flex-col lg:gap-4">

          {/* Background picker */}
          <div ref={styleSectionRef} data-tour="background" className="order-5 lg:order-none rounded-2xl border border-as-line bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-as-line">
              <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Fond sélectionné')}</h2>
              <p className="text-xs text-as-muted mt-0.5">{tr('Choisissez le décor pour vos photos')}</p>
            </div>
            <div className="p-3 flex flex-col gap-1">
              {CAR_BACKGROUNDS.map(bg => (
                <button
                  key={bg.slug}
                  onClick={() => setBackgroundSlug(bg.slug)}
                  aria-pressed={backgroundSlug === bg.slug}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
                    backgroundSlug === bg.slug
                      ? 'bg-as-cream border border-accent-300'
                      : 'border border-transparent hover:bg-charcoal/[0.06] hover:border-as-line',
                  )}
                >
                  <Image src={bg.image} alt="" width={44} height={44} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                  <div>
                    <p className={cn(
                      'text-sm font-semibold',
                      backgroundSlug === bg.slug ? 'text-as-amber' : 'text-as-muted',
                    )}>
                      {tr(bg.name)}
                    </p>
                    <p className="text-xs text-as-muted">{tr(bg.desc)}</p>
                  </div>
                </button>
              ))}

              {/* The dealer's own background: a photo of the showroom, the workshop, the forecourt. */}
              <button
                onClick={() => (customBg ? setBackgroundSlug('custom') : customBgInputRef.current?.click())}
                aria-pressed={backgroundSlug === 'custom'}
                className={cn(
                  'flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
                  backgroundSlug === 'custom'
                    ? 'bg-as-cream border border-accent-300'
                    : 'border border-dashed border-as-line hover:bg-charcoal/[0.06] hover:border-accent-300',
                )}
              >
                {customBg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={customBg} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" />
                ) : (
                  <span className="w-11 h-11 rounded-lg bg-as-cream border border-as-line flex items-center justify-center shrink-0">
                    <ImagePlus className="w-5 h-5 text-as-amber" strokeWidth={1.75} />
                  </span>
                )}
                <div>
                  <p className={cn('text-sm font-semibold', backgroundSlug === 'custom' ? 'text-as-amber' : 'text-as-muted')}>{tr('Votre propre fond')}</p>
                  <p className="text-xs text-as-muted">
                    {customBg ? tr('Votre photo, mémorisée sur cet appareil') : tr('Importez une photo de votre showroom ou de votre atelier')}
                  </p>
                </div>
              </button>
              {customBg && (
                <button
                  onClick={() => customBgInputRef.current?.click()}
                  className="self-start ml-4 mt-0.5 text-xs font-medium text-as-amber hover:text-as-ink underline underline-offset-2"
                >{tr('Remplacer la photo du fond')}</button>
              )}
              {customBgError && <p className="ml-4 text-xs text-rose-600">{customBgError}</p>}
              <input
                ref={customBgInputRef}
                type="file"
                accept={PHOTO_ACCEPT}
                className="hidden"
                onChange={e => {
                  const picked = e.target.files?.[0]
                  if (picked) void pickCustomBackground(picked)
                  e.target.value = ''
                }}
              />
            </div>
            {backgroundSlug === 'custom' && (
              <p className="px-5 pb-4 -mt-1 text-xs leading-relaxed text-as-muted">
                {/* Custom backgrounds are sent as they are (no angled copy as for the showrooms): the
                    car parks square only if the room was shot from the same angle as the cars. */}
                {tr('Conseil : photographiez votre showroom vide sous le même angle que vos voitures, de trois quarts, avec un sol bien visible, pour que la voiture s\'y gare droite. L\'IA y place votre véhicule avec la lumière et les ombres du lieu.')}
              </p>
            )}
          </div>

          {/* The dealer's logo, placed on the render by the server exactly as uploaded. */}
          <div data-tour="logo" className="order-5 lg:order-none rounded-2xl border border-as-line bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-as-line flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Votre logo')}</h2>
                <p className="text-xs text-as-muted mt-0.5">{tr('Apposé sur chaque rendu, sans être redessiné')}</p>
              </div>
              {brandLogo && (
                <button
                  role="switch"
                  aria-checked={logoOn}
                  aria-label={tr('Ajouter mon logo sur les rendus')}
                  onClick={() => saveLogoPref(!logoOn, logoCorner)}
                  className={cn(
                    'hit-area relative w-11 h-6 rounded-full transition-colors shrink-0',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
                    logoOn ? 'bg-as-ink' : 'bg-as-muted/70',
                  )}
                >
                  <span className={cn('absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform', logoOn && 'translate-x-5')} />
                </button>
              )}
            </div>
            <div className="p-4">
              {brandLogo === undefined ? (
                <p className="text-xs text-as-muted">{tr('Chargement…')}</p>
              ) : brandLogo === null ? (
                <div className="flex items-start gap-3">
                  <BadgeCheck className="w-5 h-5 text-as-amber shrink-0 mt-0.5" strokeWidth={1.75} />
                  <p className="text-xs leading-relaxed text-as-muted">{tr('Ajoutez votre logo une fois dans le')}{' '}
                    <Link href="/app/brand-kit" className="font-semibold text-as-amber hover:text-as-ink underline underline-offset-2">{tr('kit de marque')}</Link>
                    {' '}{tr(': il pourra ensuite figurer sur tous vos rendus.')}</p>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  {/* A miniature of the render frame: pick the corner where the logo goes. */}
                  <div className={cn('relative w-36 aspect-[4/3] rounded-lg border bg-as-cream shrink-0 transition-opacity', logoOn ? 'border-as-line' : 'border-as-line opacity-50')}>
                    {LOGO_CORNERS.map(c => {
                      const active = logoOn && logoCorner === c.id
                      return (
                        <button
                          key={c.id}
                          aria-label={tr(c.label)}
                          aria-pressed={logoCorner === c.id}
                          onClick={() => saveLogoPref(true, c.id)}
                          className={cn(
                            'absolute w-11 h-8 rounded-md flex items-center justify-center transition-all',
                            c.id.startsWith('top') ? 'top-1.5' : 'bottom-1.5',
                            c.id.endsWith('left') ? 'left-1.5' : 'right-1.5',
                            active ? 'bg-white ring-2 ring-accent-500 shadow-sm' : 'hover:bg-white/80',
                          )}
                        >
                          {active ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={brandLogo} alt="" className="max-w-[36px] max-h-[22px] object-contain" />
                          ) : (
                            <span className="w-4 h-1.5 rounded-full bg-charcoal/15" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-xs leading-relaxed text-as-muted">
                    {logoOn
                      ? tr('Logo {0}. Cliquez un autre coin pour le déplacer.', [tr(LOGO_CORNERS.find(c => c.id === logoCorner)!.label).toLowerCase()])
                      : tr('Activez pour placer votre logo sur les prochains rendus.')}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Generate */}
          <button
            data-tour="generate"
            onClick={handleGenerate}
            disabled={!canGenerate}
            className={cn(
              'order-7 lg:order-none w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-semibold text-sm transition-all',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
              // On a phone the button sits below the five backgrounds and the logo card, about
              // one and a half screens down: once a photo is chosen it sticks just above the
              // bottom tab bar (h-16) so it stays in reach while the dealer picks a background.
              files.length > 0 && 'max-lg:sticky max-lg:bottom-[calc(4rem+0.75rem)] max-lg:z-10 max-lg:shadow-lg',
              canGenerate
                ? 'bg-as-action hover:bg-as-action-hover text-as-ink shadow-sm hover:shadow-md cursor-pointer'
                : 'bg-as-line text-as-muted cursor-not-allowed border border-as-line',
            )}
          >
            {gen.status === 'loading' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />{tr('Génération en cours…')}</>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {files.length > 1 ? tr('Générer mes {0} rendus', [files.length]) : tr('Générer mon rendu')}
                {featureCosts.imageGeneration != null ? tr(' · {0} crédit{1}/photo', [featureCosts.imageGeneration, featureCosts.imageGeneration === 1 ? '' : 's']) : ''}
              </>
            )}
          </button>

          {gen.status === 'loading' && (
            <p className="order-8 lg:order-none text-xs text-center text-as-muted leading-relaxed">{tr('L\'IA remplace l\'arrière-plan de vos photos, la voiture reste inchangée.')}<br />{tr('Comptez 30 à 90 secondes selon le nombre de photos.')}</p>
          )}

          {files.length === 0 && gen.status !== 'loading' && (
            <p className="order-8 lg:order-none text-xs text-center text-as-muted">{tr('Téléchargez d\'abord une ou plusieurs photos de votre véhicule')}</p>
          )}
        </div>
      </div>

      {/* Blocking popup — the guaranteed-visible warning that a render is in progress and the
          user needs to wait, regardless of whether a previous result already fills the main
          content area (a first-ever generation has nothing else on screen to signal this). */}
      {gen.status === 'loading' && <GeneratingModal />}

      {creditError && (
        <PaywallModal
          action={creditError.action}
          available={creditError.available}
          required={creditError.required}
          workspaceId={workspaceId ?? undefined}
          feedbackCreditGranted={feedbackCreditGranted}
          loading={checkoutLoading}
          error={checkoutError}
          onClose={() => { setCreditError(null); setCheckoutError(null) }}
          onCheckout={startCheckout}
          onCreditGranted={refreshCredits}
        />
      )}

      {tourOpen && gen.status !== 'loading' && <EditorTour onEnd={endTour} />}

      {showVerifyModal && <VerifyEmailModal onClose={() => setShowVerifyModal(false)} />}

      {showMarketingKit && selected && (
        <MarketingKitModal photoId={selected.id} onClose={() => setShowMarketingKit(false)} />
      )}
    </div>
  )
}

// No close button and the backdrop doesn't dismiss it — unlike the payment window,
// there is nothing to cancel here: the fetch keeps running either way, so offering a "close"
// affordance would just let the user believe they stopped something they didn't. It disappears
// on its own the moment gen.status leaves 'loading', which is the real signal, not a timer.
function GeneratingModal() {
  const tr = useTr()
  return (
    <>
      <div className="fixed inset-0 z-40 bg-charcoal/40 backdrop-blur-sm" />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-white rounded-2xl w-full max-w-sm p-7 pointer-events-auto shadow-card text-center">
          <Loader2 className="w-9 h-9 mx-auto text-as-amber animate-spin mb-4" />
          <h3 className="font-display font-semibold text-lg text-as-ink mb-2">{tr('Génération du rendu en cours')}</h3>
          <p className="text-sm text-as-muted">{tr('Merci de patienter, ne fermez pas cette page.')}<br />{tr('Comptez 30 à 90 secondes.')}</p>
          <WaitingTips />
        </div>
      </div>
    </>
  )
}
