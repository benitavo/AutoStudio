'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  Upload, Loader2, Download, ArrowLeft, Sparkles,
  Wand2, RefreshCw, Palette, Send, X, Clapperboard, Film, Check, Plus,
  ImagePlus, BadgeCheck, HelpCircle, FolderDown, Camera, ZoomIn,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { MAX_PHOTOS as MAX_VIDEO_PHOTOS, MIN_PHOTOS as MIN_VIDEO_PHOTOS } from '@/lib/presentation-video/plan'
import { CAR_BACKGROUNDS, hasAngles, isModelledRoom } from '@/lib/carBackgrounds'
import { downloadRender, markDownloaded } from '@/lib/download-file'
import { bulkDownload } from '@/lib/bulk-download'
import { MarketingKitModal } from '@/components/app/MarketingKitModal'
import { DecorZoom } from '@/components/app/DecorZoom'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { DictationButton, appendDictation } from '@/components/app/Dictation'
import { EditorTour } from '@/components/app/EditorTour'
import { GuidedShoot, type ShootPart } from '@/components/app/GuidedShoot'
import { WaitingTips } from '@/components/app/WaitingTips'
import { PaywallModal, type PaywallCheckout } from '@/components/app/PaywallModal'
import { saveDraft, takeDraft, type PendingAction } from '@/lib/editor-draft'
import { reconcileCheckout, trackPurchase } from '@/lib/checkout-return'
import { announceCredits } from '@/lib/credits-events'
import { validatePhotoFile, PHOTO_ACCEPT, MAX_PHOTO_MB } from '@/lib/photo-file'
import { takePendingUpload } from '@/lib/pending-upload'
import { newRenderId, requestRender } from '@/lib/render-request'
import { CAR_VIEWS, interiorShotOfFileName, isInteriorFileName, outsideOfFileName, viewOfFileName } from '@/lib/car-view'
import { Logo } from '@/components/Logo'
import { useTr } from '@/i18n/tr'
import { localizedPath } from '@/i18n/routing'
import { trKey } from '@/i18n/tr-core'

// A dealer publishes 10 to 20 photos of a car: all of them in one go.
const MAX_PHOTOS = 20
// Renders running at once: enough to finish a full car in a few minutes, few enough not to swamp
// the image model (each one is its own request, see handleGenerate).
const PARALLEL_RENDERS = 4

interface GenState {
  status: 'idle' | 'loading' | 'done' | 'error'
  error?: string
}

interface CreditError {
  /** What the credits ran out on: run again after the payment. */
  action: PendingAction
  available: number
  required: number
  /** The photos still to render once paid: only those, so the renders already made are never billed twice. */
  files?: File[]
}

interface Version {
  id: string
  url: string
  kind: 'generate' | 'retouch'
  processingMs?: number
  /** Position of the source photo in the upload grid (1-based) when it was rendered: a batch is
   *  several photos of one car, not several versions of one picture. */
  photo?: number
}

/** A batch whose photos did not all come back: which ones, and why. */
interface BatchFailures {
  total: number
  /** `retry`: worth sending again (false for a photo without a car: it must be replaced). */
  failures: {
    file: File; error: string; retry: boolean; interior?: boolean
    /** A photo of the inside set aside only because the dealer had not asked for the decor behind its glass. */
    offered?: boolean
  }[]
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
const CUSTOM_BG_KEY = 'virtuauto-custom-background'
const LOGO_PREF_KEY = 'virtuauto-logo-on-renders'
/** « on » once the dealer asks for the decor behind the glass of his photos of the inside. */
const INSIDE_PREF_KEY = 'virtuauto-decor-inside'
const TOUR_KEY = 'virtuauto-tour-seen'
// The tour opens by itself only if a first visit is still waiting for its photo after this long:
// someone who starts at once needs no showing around.
const TOUR_DELAY_MS = 20_000
// A car photo of the home page, for a visitor with none at hand.
const EXAMPLE_PHOTO = '/compare/coupe/before.webp'
const DECOR_KEY = 'virtuauto-decor'
type BackgroundChoice = typeof CAR_BACKGROUNDS[number]['slug'] | 'custom'
type LogoCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
type LogoPlace = LogoCorner | 'wall'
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

export default function EditorClient({ userId, hasRendered, vehicle = null }: { userId: string; hasRendered: boolean; vehicle?: { id: string; title: string } | null }) {
  const vehicleId = vehicle?.id
  const tr = useTr()
  const [files, setFiles]                    = useState<File[]>([])
  const [previews, setPreviews]              = useState<string[]>([])
  const [backgroundSlug, setBackgroundSlug]  = useState<BackgroundChoice>(CAR_BACKGROUNDS[0].slug)
  // The decor shown full screen (DecorZoom), by its place in CAR_BACKGROUNDS.
  const [zoomDecor, setZoomDecor] = useState<number | null>(null)
  const [customBg, setCustomBg]              = useState<string | null>(null)
  const [customBgError, setCustomBgError]    = useState<string | null>(null)
  const customBgInputRef                     = useRef<HTMLInputElement>(null)
  const [brandLogo, setBrandLogo]            = useState<string | null | undefined>(undefined)
  const [logoOn, setLogoOn]                  = useState(false)
  // On the wall behind the car, or in a corner of the picture. Off until the dealer asks for it.
  const [logoPlace, setLogoPlace]            = useState<LogoPlace>('wall')
  const [characteristics, setCharacteristics] = useState('')
  const [gen, setGen]                        = useState<GenState>({ status: 'idle' })
  const [batchFailures, setBatchFailures]    = useState<BatchFailures | null>(null)
  // The photo each render came from, so « Régénérer » redoes that photo alone (1 credit) instead of
  // the whole batch. In memory only: after a return from Stripe it falls back to the photo number.
  const sourceOf                             = useRef(new Map<string, File>())
  const [zipProgress, setZipProgress]        = useState<{ done: number; total: number } | null>(null)
  const [zipMessage, setZipMessage]          = useState<string | null>(null)
  const [progress, setProgress]            = useState<{ done: number; total: number } | null>(null)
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
  const retouchInputRef    = useRef<HTMLInputElement>(null)
  // Set synchronously on the first click, before any await: the button's disabled state only
  // follows on the next render.
  const generating = useRef(false)
  const resultRef  = useRef<HTMLDivElement>(null)
  // The photos and the background of the last finished batch.
  const [rendered, setRendered] = useState<{ files: File[]; backgroundSlug: BackgroundChoice } | null>(null)
  const retouching = useRef(false)
  // Photos whose render was lost with the connection, and that render's name (render-request.ts).
  const lostRenders = useRef(new WeakMap<File, { id: string; settings: string }>())

  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [credits, setCredits]         = useState<number | null>(null)
  const [account, setAccount]         = useState<{ paying: boolean; unlimited: boolean }>({ paying: false, unlimited: false })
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
        setAccount({ paying: !!d.plan && d.plan !== 'FREE', unlimited: !!d.isSuperuser })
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
      const pref = JSON.parse(localStorage.getItem(LOGO_PREF_KEY) ?? 'null') as { on?: boolean; corner?: LogoPlace } | null
      if (pref?.corner && (pref.corner === 'wall' || LOGO_CORNERS.some(c => c.id === pref.corner))) setLogoPlace(pref.corner)
      if (pref?.on) setLogoOn(true)
    } catch { /* storage unavailable: defaults */ }
    fetch('/api/brand-kit/default')
      .then(r => (r.ok ? r.json() : null))
      .then(d => setBrandLogo(d?.logoUrl ?? null))
      .catch(() => setBrandLogo(null))
  }, [])

  const saveLogoPref = useCallback((on: boolean, corner: LogoPlace) => {
    setLogoOn(on)
    setLogoPlace(corner)
    try { localStorage.setItem(LOGO_PREF_KEY, JSON.stringify({ on, corner })) } catch { /* session only */ }
  }, [])

  // The chosen decor with the logo on its wall (api/brand-kit/wall-preview), while that is asked
  // for; the end of the logo's address changes with the logo, and refreshes the picture.
  const wallPreview = (view: string) => logoOn && brandLogo && logoPlace === 'wall' && isModelledRoom(backgroundSlug)
    ? `/api/brand-kit/wall-preview?decor=${backgroundSlug}&view=${view}&v=${encodeURIComponent(brandLogo.slice(-24))}`
    : null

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
  // The whole stock in one decor: the last one chosen comes back with the next car.
  useEffect(() => {
    try {
      const last = localStorage.getItem(DECOR_KEY)
      if (CAR_BACKGROUNDS.some(b => b.slug === last)) setBackgroundSlug(last as BackgroundChoice)
    } catch { /* the first decor */ }
  }, [])
  const chooseDecor = (slug: BackgroundChoice) => {
    setBackgroundSlug(slug)
    try { localStorage.setItem(DECOR_KEY, slug) } catch { /* session only */ }
  }
  useEffect(() => { setMarketingKitSeen(localStorage.getItem('virtuauto-marketing-kit-seen') === '1') }, [])

  const selected = selectedIdx !== null ? versions[selectedIdx] : null

  // ── Guided tour, example photo, dictation ────────────────────────────────
  const [tourOpen, setTourOpen]               = useState(false)
  const [loadingExample, setLoadingExample]   = useState(false)
  const [dictation, setDictation]             = useState<{ field: 'characteristics' | 'retouch'; text: string } | null>(null)
  const endTour = useCallback(() => {
    setTourOpen(false)
    try { localStorage.setItem(TOUR_KEY, '1') } catch { /* shown again next time */ }
  }, [])
  const [shootOpen, setShootOpen]             = useState(false)
  // A guided shoot in progress is not idle: the tour must not open over the camera.
  const idle = files.length === 0 && versions.length === 0 && gen.status === 'idle' && !shootOpen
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
    let lastError: string | null = null
    let leftOut = 0
    for (const f of incoming) {
      const error = validatePhotoFile(f, tr)
      if (error) { lastError = error; continue }
      if (accepted.length >= room) { leftOut++; continue }
      accepted.push(f)
    }
    // A dealer drops a whole folder: the photos past the limit are named, never dropped in silence.
    setUploadError(leftOut > 0
      ? tr('{0} photo{1} non ajoutée{1} : {2} photos au maximum par lot. Générez ce lot, puis importez la suite.', [leftOut, leftOut > 1 ? 's' : '', MAX_PHOTOS])
      : lastError)
    if (accepted.length === 0) return
    const urls = accepted.map(f => URL.createObjectURL(f))
    setFiles(prev => [...prev, ...accepted])
    setPreviews(prev => [...prev, ...urls])
    setGen({ status: 'idle' })
  }, [files.length, tr])

  // Photos of the inside: the decor behind their glass (a render each), only if the dealer asks for it.
  const [decorInside, setDecorInside] = useState(false)
  useEffect(() => {
    try { setDecorInside(localStorage.getItem(INSIDE_PREF_KEY) === 'on') } catch { /* session only */ }
  }, [])
  const chooseDecorInside = (on: boolean) => {
    setDecorInside(on)
    try { localStorage.setItem(INSIDE_PREF_KEY, on ? 'on' : 'off') } catch { /* session only */ }
  }

  // The photos of the guided shoot arrive like imported ones; the background is the next choice.
  const endShoot = useCallback((taken: File[]) => {
    setShootOpen(false)
    if (taken.length === 0) return
    addFiles(taken)
    // Once the page behind the shoot has made room for the photos: the backgrounds, from their top
    // (or the photos themselves, when none of them gets one).
    const next = taken.every(f => isInteriorFileName(f.name) && !(decorInside && outsideOfFileName(f.name))) ? uploadSectionRef : styleSectionRef
    window.setTimeout(() => next.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
  }, [addFiles, decorInside])

  // Reopened with photos already there: the part still missing is ticked, both otherwise.
  const [shootParts, setShootParts] = useState<ShootPart[]>(['exterior', 'interior'])
  const openShoot = () => {
    const missing: ShootPart[] = []
    if (!files.some(f => viewOfFileName(f.name))) missing.push('exterior')
    if (!files.some(f => isInteriorFileName(f.name))) missing.push('interior')
    setShootParts(missing.length ? missing : ['exterior', 'interior'])
    setShootOpen(true)
  }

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
    setUploadError(null)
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

  // A photo of the inside is rendered for what it shows of the outside. The others (dials, console,
  // or all of them unless the dealer asks) are never sent, free, and joined as they are to the
  // download. Those of the guided shoot say so by their name; the check of an imported photo finds
  // the others (unsuitable_photo, reason « interior »).
  const toRender = useMemo(() => files.filter(f => !isInteriorFileName(f.name) || (decorInside && !!outsideOfFileName(f.name))), [files, decorInside])
  const interiorPhotos = files.flatMap((file, i) =>
    !toRender.includes(file) || batchFailures?.failures.some(f => f.file === file && f.interior) ? [{ file, url: previews[i], number: i + 1 }] : [])
  const downloadCount = versions.length + interiorPhotos.length

  // Photos of the inside kept for the video (dials, console), only once the dealer agrees: each is
  // stored as it is, without a credit, and erased after 30 days like a render (api/photos/interior).
  const [keptInside, setKeptInside] = useState<ReadonlyMap<File, string>>(new Map())
  const [keeping, setKeeping] = useState<'idle' | 'saving' | 'error'>('idle')
  const keepIds = useRef(new Map<File, string>())
  const toKeep = interiorPhotos.filter(p => !keptInside.has(p.file))
  const keepInside = useCallback(async () => {
    if (keeping === 'saving' || toKeep.length === 0) return
    setKeeping('saving')
    const wsId = await ensureWorkspaceId()
    let failed = !wsId
    const kept = new Map(keptInside)
    for (const { file } of wsId ? toKeep : []) {
      // Sent again after a lost answer, a photo keeps its name: it is never stored twice.
      const renderId = keepIds.current.get(file) ?? newRenderId()
      keepIds.current.set(file, renderId)
      try {
        const image = await prepareImageForUpload(file)
        const res = await fetch('/api/photos/interior', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspaceId: wsId, image, shot: interiorShotOfFileName(file.name), renderId, vehicleId }),
        })
        const data = await res.json().catch(() => null)
        if (res.ok && typeof data?.photoId === 'string') kept.set(file, data.photoId)
        else failed = true
      } catch {
        failed = true
      }
    }
    setKeptInside(kept)
    setKeeping(failed ? 'error' : 'idle')
  }, [keeping, toKeep, keptInside, ensureWorkspaceId, vehicleId])

  // `only`: a part of the batch (the photos still missing, or the one photo behind « Régénérer »);
  // by default every uploaded photo.
  const handleGenerate = useCallback(async (only?: File[]) => {
    // One batch at a time: each request is a debited render, so a double click must not send
    // the photos twice, even while the workspace is still being fetched below.
    if (generating.current) return
    const batch = only?.length ? only : toRender
    if (batch.length === 0) {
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
    setProgress({ done: 0, total: batch.length })
    setUploadError(null)
    // The photos sent again leave the list of missing ones; the others stay marked.
    setBatchFailures(prev => {
      if (!only?.length || !prev) return null
      const rest = prev.failures.filter(f => !batch.includes(f.file))
      return rest.length ? { ...prev, failures: rest } : null
    })
    try {
      const wsId = await ensureWorkspaceId()
      if (!wsId) throw new Error(tr('Votre session a expiré : rechargez la page, puis reconnectez-vous si besoin.'))

      // Not enough credits for the whole car: the payment window opens before anything starts,
      // never halfway through the batch. Read fresh (a payment may have just landed); an
      // unanswered read lets the server decide, photo by photo.
      const balance = await fetch('/api/me').then(r => (r.ok ? r.json() : null)).catch(() => null)
      const needed = batch.length * (featureCosts.imageGeneration ?? 1)
      const available = balance && !balance.isSuperuser ? (balance.monthlyCredits ?? 0) + (balance.bonusCredits ?? 0) : null
      if (available !== null && available < needed) {
        setCreditError({ action: 'generate', available, required: needed, files: batch })
        setGen({ status: 'idle' })
        return
      }

      type SwapResult = { photoId?: string; enhancedUrl?: string; processingMs?: number; error?: string; code?: string; reason?: string; available?: number; required?: number }
      // One request per photo: several photos in a single body blow past Vercel's 4.5 Mo request
      // limit. A `code` marks what sending again cannot fix (no car, credits, e-mail, logo, size).
      const send = async (file: File): Promise<SwapResult> => {
        let p: { base64: string; mimeType: string }
        try {
          p = await prepareImageForUpload(file)
        } catch {
          // A phone takes back the right to read a photo (moved, deleted, still in the cloud).
          return { error: tr('Cette photo n’est plus lisible sur votre appareil : retirez-la, puis importez-la de nouveau.'), code: 'unreadable' }
        }
        // A photo whose answer was lost keeps its render's name: sent again, it finds that render.
        // Not with other settings: that is another render.
        const settings = JSON.stringify([backgroundSlug, characteristics.trim(), customBg?.length, withLogo && logoPlace, decorInside])
        const lost = lostRenders.current.get(file)
        const renderId = lost?.settings === settings ? lost.id : newRenderId()
        try {
          const answer = await requestRender<SwapResult>(
            () => fetch('/api/background-swap', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                images: [{ base64: p.base64, mimeType: p.mimeType, view: viewOfFileName(file.name), outside: outsideOfFileName(file.name), shot: interiorShotOfFileName(file.name), renderId }],
                decorInside,
                backgroundSlug,
                characteristics: characteristics.trim() || undefined,
                workspaceId: wsId,
                vehicleId,
                ...(backgroundSlug === 'custom' && customBg ? { customBackground: splitDataUrl(customBg) } : {}),
                ...(withLogo ? { logo: { corner: logoPlace } } : {}),
              }),
            }),
            () => fetch(`/api/photos/${renderId}/status`, { cache: 'no-store' }),
          )
          if (answer.kind === 'lost') {
            lostRenders.current.set(file, { id: renderId, settings })
            return { error: tr('La connexion a été coupée. Si votre rendu a abouti, il est dans « Mes rendus » ; sinon, relancez : il ne sera pas payé deux fois.'), code: 'connection' }
          }
          lostRenders.current.delete(file)
          if (answer.kind === 'recovered') {
            return answer.result.error ? { ...answer.result, error: tr(answer.result.error) } : answer.result
          }
          const res = answer
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the route's JSON, as before
          const data = answer.data as any
          // A non-JSON body means the request never reached our route handler at all (e.g. the
          // platform itself rejecting an oversized payload with a plain-text "Request Entity Too
          // Large") — surface something a user can act on instead of the raw parse exception.
          if (!data) return { error: tr('Cette photo est trop volumineuse. Essayez une version compressée.'), code: 'too_large' }
          if (res.status === 402 || data.error === 'insufficient_credits') {
            return { error: tr('Crédits insuffisants'), code: 'insufficient_credits', available: data.available, required: data.required }
          }
          if (data.error === 'email_not_verified') return { error: tr(data.message), code: 'email_not_verified' }
          if (data.error === 'no_logo') return { error: tr(data.message), code: 'no_logo' }
          if (!res.ok) return { error: tr(data.error ?? 'Erreur inconnue'), ...(res.status === 400 ? { code: 'invalid' } : {}) }
          const result = (data.results as SwapResult[])[0] ?? { error: 'La génération a échoué.' }
          return result.error ? { ...result, error: tr(result.error) } : result
        } catch {
          return { error: tr('Connexion au serveur impossible. Réessayez.') }
        }
      }

      // A few photos at a time, each render shown as soon as it is ready. A render that failed on
      // our side (model busy, timeout, network: already refunded) goes once more on its own,
      // without a word: the dealer just sees his photos come back.
      const results: SwapResult[] = new Array(batch.length)
      let next = 0
      let done = 0
      let shown = false
      const worker = async () => {
        while (next < batch.length) {
          const i = next++
          let r = await send(batch[i])
          if (!r.enhancedUrl && !r.code) r = await send(batch[i])
          results[i] = r
          if (r.enhancedUrl && r.photoId) {
            sourceOf.current.set(r.photoId, batch[i])
            const v: Version = { id: r.photoId, url: r.enhancedUrl, kind: 'generate', processingMs: r.processingMs, photo: files.indexOf(batch[i]) + 1 || undefined }
            const first = !shown
            shown = true
            setVersions(prev => {
              if (first) setSelectedIdx(prev.length)
              return [...prev, v]
            })
          }
          setProgress({ done: ++done, total: batch.length })
        }
      }
      await Promise.all(Array.from({ length: Math.min(PARALLEL_RENDERS, batch.length) }, worker))

      const made = results.filter(r => r.enhancedUrl && r.photoId).length
      const failures = results.flatMap((r, i) => (r.enhancedUrl ? [] : [{ file: batch[i], error: r.error ?? tr('La génération a échoué.'), code: r.code, reason: r.reason }]))
      const outOfCredits = results.find(r => r.code === 'insufficient_credits')
      const needsVerification = results.some(r => r.code === 'email_not_verified')

      // A photo of the inside is no failure: it is kept, with the choice of the decor beside it.
      const inside = failures.some(f => f.reason === 'interior')
      if (made === 0 && batch.length === 1 && !outOfCredits && !needsVerification && !inside) {
        throw new Error(failures[0]?.error ?? tr('La génération a échoué.'))
      }
      // What is left after the automatic retry is marked on its thumbnail; credits and e-mail
      // have their own window.
      const marked = failures.filter(f => f.code !== 'insufficient_credits' && f.code !== 'email_not_verified')
      if (marked.length > 0) {
        const fresh = marked.map(({ file, error, code, reason }) => ({ file, error, retry: code !== 'unsuitable_photo', interior: reason === 'interior', offered: reason === 'interior' && !decorInside }))
        setBatchFailures(prev => (prev ? { ...prev, failures: [...prev.failures, ...fresh] } : { total: batch.length, failures: fresh }))
      }
      if (outOfCredits) {
        // Once paid, only the photos the credits ran out on are rendered: never the ones already made.
        setCreditError({
          action: 'generate', available: outOfCredits.available ?? 0, required: outOfCredits.required ?? 0,
          files: failures.filter(f => f.code === 'insufficient_credits').map(f => f.file),
        })
      } else if (needsVerification) {
        setShowVerifyModal(true)
      }
      setGen({ status: made > 0 ? 'done' : 'idle' })
      if (made === 0 && inside) focusAndScroll(uploadSectionRef)
      if (made > 0) {
        setRendered({ files, backgroundSlug })
        // On a phone the button is a screen and a half below the result.
        window.setTimeout(() => {
          if (window.innerWidth < 1024) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 100)
      }
      refreshCredits()
    } catch (err) {
      setGen({ status: 'error', error: err instanceof Error ? err.message : tr('Erreur inconnue') })
    } finally {
      generating.current = false
      setProgress(null)
    }
  }, [files, toRender, decorInside, ensureWorkspaceId, backgroundSlug, characteristics, refreshCredits, customBg, logoOn, brandLogo, logoPlace, featureCosts.imageGeneration, tr, vehicleId])

  // « Régénérer » under a render: that render's photo only, 1 credit, not the whole batch again.
  const regenerateSelected = useCallback(() => {
    if (!selected) return
    const source = sourceOf.current.get(selected.id) ?? (selected.photo ? files[selected.photo - 1] : files.length === 1 ? files[0] : undefined)
    if (source) { void handleGenerate([source]); return }
    // Source unknown (work brought back from a payment) with several photos: no silent batch at
    // 1 credit a photo, the dealer starts it from the Generate button that shows the count.
    focusAndScroll(styleSectionRef)
  }, [selected, files, handleGenerate])

  const downloadAll = useCallback(async () => {
    if (zipProgress) return
    setZipMessage(null)
    setZipProgress({ done: 0, total: downloadCount })
    try {
      const { ok, failed } = await bulkDownload(
        [
          ...versions.map((v, i) => ({
            id: v.id,
            url: v.url,
            filename: `virtuauto-${v.photo ? `photo-${v.photo}` : `rendu-${i + 1}`}${v.kind === 'retouch' ? '-retouche' : ''}.png`,
          })),
          ...interiorPhotos.map(p => ({
            id: p.url,
            url: p.url,
            filename: `virtuauto-${isInteriorFileName(p.file.name) ? p.file.name : `interieur-photo-${p.number}${/\.[a-z]+$/i.exec(p.file.name)?.[0] ?? '.jpg'}`}`,
          })),
        ],
        (done, total) => setZipProgress({ done, total }),
      )
      versions.filter(v => !failed.includes(v.id)).forEach(v => markDownloaded(v.id))
      if (failed.length) {
        setZipMessage(tr('{0} fichier{1} téléchargé{2}, {3} n’{4} pas pu être récupéré{5}.', [ok, ok > 1 ? 's' : '', ok > 1 ? 's' : '', failed.length, failed.length > 1 ? 'ont' : 'a', failed.length > 1 ? 's' : '']))
      }
    } catch {
      setZipMessage(tr('Le téléchargement a échoué. Réessayez.'))
    } finally {
      setZipProgress(null)
    }
  }, [versions, interiorPhotos, downloadCount, zipProgress, tr])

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
      const source = sourceOf.current.get(selected.id)
      if (source) sourceOf.current.set(data.photoId, source)
      setVersions(prev => {
        const next = [...prev, { id: data.photoId, url: data.enhancedUrl, kind: 'retouch' as const, processingMs: data.processingMs, photo: selected.photo }]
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
      // A batch cut short by credits comes back with only its missing photos: the resumed render
      // then bills those alone.
      const reduced = creditError.action === 'generate' && !!creditError.files?.length
      await saveDraft(userId, {
        // The photos kept as they are, never billed, come back with them.
        files: reduced ? [...creditError.files!, ...files.filter(f => !toRender.includes(f) && !creditError.files!.includes(f))] : files,
        backgroundSlug, characteristics, retouchText,
        // Photo numbers point into the upload grid: once the grid is cut down they no longer would.
        versions: reduced ? versions.map(v => ({ ...v, photo: undefined })) : versions,
        selectedIdx, action: creditError.action,
      })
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
    setZipMessage(null)
    try {
      await downloadRender({ id: selected.id, url, filename: `virtuauto-${backgroundSlug}-${Date.now()}.png` })
    } catch {
      setZipMessage(tr('Le téléchargement a échoué. Réessayez.'))
    }
  }

  // Deliberately does NOT require `files` — the button always stays clickable so a click with
  // no photo yet still reaches handleGenerate(), which shows a clear "add a photo" message and
  // scrolls to the upload zone, instead of silently doing nothing (a real bug report: a user
  // clicked a disabled-looking button repeatedly and assumed the site was broken).
  // Only photos kept as they are: nothing to render, the button waits for another one.
  const nothingToRender = files.length > 0 && toRender.length === 0
  const canGenerate = gen.status !== 'loading'
  const canRetouch  = !!selected && retouchStatus !== 'loading'

  // The renders of a batch come back in any order: shown in that of the photos, each retouch after
  // its render. `i` stays the position in `versions`.
  const shownVersions = versions
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (a.v.photo ?? Infinity) === (b.v.photo ?? Infinity) ? a.i - b.i : (a.v.photo ?? Infinity) - (b.v.photo ?? Infinity))
  // The presentation video starts from the latest version of each photo, in the photos' order.
  // The photos of the inside kept for it come after, in the order of the photos.
  const videoPhotos = [
    ...new Map(shownVersions.map(({ v }) => [v.photo ?? v.id, v.id])).values(),
    ...files.flatMap(f => keptInside.get(f) ?? []),
  ].slice(0, MAX_VIDEO_PHOTOS)
  // On a phone the Generate button floats over the page until these photos have this background:
  // past that it would only cover the result.
  const alreadyRendered = versions.length > 0 && rendered?.files === files && rendered.backgroundSlug === backgroundSlug

  return (
    <div className="min-h-screen bg-as-cream text-as-ink">
      {/* Topbar */}
      {/* Phone: the header scrolls away (max-lg:static) to leave room for the photo, the
          backgrounds and the sticky Generate button above the tab bar. */}
      <header className="max-lg:static sticky top-0 z-10 flex items-center justify-between h-16 px-3 sm:px-5 border-b border-as-line bg-white/95 backdrop-blur-xl">
        <Link href="/app" aria-label={tr('Tableau de bord')} className="hit-area relative flex items-center gap-2 text-as-muted hover:text-as-ink text-sm transition-colors shrink-0">
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{tr('Tableau de bord')}</span>
        </Link>
        {/* The sidebar carries the logo on a computer; the phone, without sidebar, shows it here. */}
        <Link href={localizedPath('/', tr.locale)} aria-label={tr('VirtuAuto, site public')} className="shrink-0 lg:hidden">
          <Logo className="h-4 sm:h-5" />
        </Link>
        {/* Turns into a standing "recharge" prompt at 0 rather than a passive "0 crédits" —
            this is a permanent, always-visible reminder regardless of where the zero-credit
            moment was actually triggered (generate, video, retouch, kit marketing). */}
        <Link
          href={credits === 0 ? (account.paying ? '/app/billing?topup=1' : '/app/billing?upgrade=1') : '/app/billing'}
          className={cn(
            'shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors',
            credits === 0
              ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 animate-pulse'
              : 'bg-as-cream border-as-line text-as-amber hover:bg-accent-100',
          )}
        >
          {credits === null ? '…' : account.unlimited ? tr('Crédits illimités') : credits === 0 ? (account.paying ? tr('Recharger') : tr('S\'abonner')) : tr('{0} crédit{1}', [credits.toLocaleString(tr.intl), credits === 1 ? '' : 's'])}
        </Link>
      </header>

      <h1 className="sr-only">{tr('Générateur')}</h1>

      {paymentNotice && (
        <div role="status" className="mx-auto max-w-[1200px] mt-4 px-4 sm:px-5">
          <div className={cn('flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium', paymentNotice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800')}>
            <span>{paymentNotice.text}</span>
            <button onClick={() => setPaymentNotice(null)} aria-label={tr('Fermer')} className="hit-area relative shrink-0"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {vehicle && (
        <div className="max-w-[1200px] mx-auto px-4 sm:px-5 pt-5">
          <div data-vehicle className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-as-line bg-white px-4 py-3 text-sm">
            <p className="text-as-muted">{tr('Les rendus vont sur la fiche :')} <strong className="font-semibold text-as-ink">{vehicle.title}</strong></p>
            <Link href={`/app/vehicles/${vehicle.id}`} className="inline-flex min-h-11 items-center font-medium text-as-amber hover:text-as-ink">{tr('Voir la fiche')}</Link>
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

          {/* The guided shoot first: on the forecourt, phone in hand, there is no file to drop yet. */}
          {files.length === 0 && (
            <div className="order-1 lg:order-none rounded-2xl border border-as-line bg-white p-4 sm:p-5 flex flex-wrap items-center gap-x-4 gap-y-3 shadow-sm">
              <div className="flex-1 min-w-[14rem]">
                <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Prendre les photos, guidé pas à pas')}</h2>
                <p className="mt-0.5 text-sm text-as-muted">{tr('7 photos de l’extérieur, 7 de l’intérieur : le bon cadrage à chaque étape, directement depuis votre téléphone.')}</p>
              </div>
              <button
                onClick={openShoot}
                className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-as-action hover:bg-as-action-hover text-as-ink text-sm font-semibold transition-all"
              ><Camera className="w-4 h-4" />{tr('Commencer')}</button>
            </div>
          )}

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
              <div className="p-4 grid grid-cols-4 sm:grid-cols-5 gap-2">
                {previews.map((src, i) => {
                  const failure = batchFailures?.failures.find(f => f.file === files[i])
                  const interior = interiorPhotos.some(p => p.file === files[i])
                  return (
                  <div key={src} data-failed={failure ? '' : undefined} title={failure?.error} className={cn('relative aspect-square rounded-xl overflow-hidden border bg-white', failure?.retry ? 'border-rose-400 ring-2 ring-rose-300' : 'border-as-line')}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`Photo ${i + 1}`} className={cn('w-full h-full object-cover', failure && !failure.retry && !interior && 'opacity-50')} />
                    {/* A photo without a car is simply left out (not charged): a quiet tag, no alarm. */}
                    <span className={cn('absolute bottom-1 left-1 rounded-md px-1.5 py-0.5 text-[10px] leading-tight font-semibold text-white', failure?.retry ? 'bg-rose-600' : 'bg-charcoal/60', (interior || isInteriorFileName(files[i].name) || (failure && !failure.retry)) && 'right-1 text-center')}>
                      {interior || isInteriorFileName(files[i].name) ? tr('Intérieur') : failure && !failure.retry ? tr('Pas de voiture') : i + 1}
                    </span>
                    <button
                      onClick={e => { e.stopPropagation(); removeFile(i) }}
                      aria-label={tr('Retirer cette photo')}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-charcoal/70 hover:bg-charcoal/90 text-white flex items-center justify-center transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  )
                })}
                {files.length < MAX_PHOTOS && (
                  <button
                    onClick={e => { e.stopPropagation(); fileInputRef.current?.click() }}
                    className="aspect-square rounded-xl border-2 border-dashed border-as-line hover:border-accent-400 hover:bg-as-cream flex flex-col items-center justify-center gap-1 text-as-amber hover:text-as-ink transition-all"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[11px] font-medium">{tr('Ajouter')}</span>
                  </button>
                )}
                {files.length < MAX_PHOTOS && (
                  <button
                    onClick={e => { e.stopPropagation(); openShoot() }}
                    aria-label={tr('Prendre d’autres photos, guidé')}
                    className="aspect-square rounded-xl border-2 border-dashed border-as-line hover:border-accent-400 hover:bg-as-cream flex flex-col items-center justify-center gap-1 text-as-amber hover:text-as-ink transition-all"
                  >
                    <Camera className="w-5 h-5" />
                    <span className="text-[11px] font-medium">{tr('Guidé')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Shown right where the scroll-to-upload-zone behaviour above actually lands the
              user, instead of only in the generic error box further down the page which they'd
              have to keep scrolling to find. */}
          {(uploadError || (files.length === 0 && gen.status === 'error')) && (
            <p role="alert" className="order-1 lg:order-none -mt-3 text-sm text-rose-600 text-center">
              {uploadError ?? gen.error}
            </p>
          )}

          {/* The choice for the photos of the inside, offered with any photo: an imported one is only
              known to be of the inside once sent. Those kept as they are live in this page only:
              said, with the way to keep them. */}
          {files.length > 0 && (
            <div data-interior className="order-1 lg:order-none -mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-as-line px-4 py-3 text-sm text-as-muted">
              <label className="w-full flex items-start gap-3 min-h-11 cursor-pointer">
                <input
                  type="checkbox"
                  checked={decorInside}
                  disabled={gen.status === 'loading'}
                  onChange={e => chooseDecorInside(e.target.checked)}
                  className="mt-0.5 w-5 h-5 shrink-0 accent-accent-500"
                />
                <span className="leading-snug">
                  <span className="block font-semibold text-as-ink">{tr('Mettre le décor derrière les vitres')}</span>
                  {tr('Sur vos photos d’intérieur, le décor choisi remplace ce qu’on voit dehors, l’habitacle est conservé. Chaque photo compte comme un rendu.')}
                </span>
              </label>
              {interiorPhotos.length > 0 && <>
              <p className="flex-1 min-w-[14rem] leading-snug">
                {toKeep.length === 0
                  ? tr('{0} photo{1} d’intérieur gardée{1} pour la vidéo, telle{1} quelle{1}, dans Mes rendus : effacée{1} au bout de 30 jours.', [interiorPhotos.length, interiorPhotos.length > 1 ? 's' : ''])
                  : tr('{0} photo{1} d’intérieur sans décor à changer : gardée{1} telle{1} quelle{1}, sans crédit. À télécharger avant de quitter la page.', [interiorPhotos.length, interiorPhotos.length > 1 ? 's' : ''])}
              </p>
              <div className="flex flex-wrap gap-2">
                {/* Asked, never done on its own: the photos leave the page only on this click. */}
                {toKeep.length > 0 ? (
                  <button
                    onClick={() => void keepInside()}
                    disabled={keeping === 'saving'}
                    className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-as-line font-semibold text-as-amber hover:bg-as-cream disabled:opacity-60"
                  >
                    {keeping === 'saving' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
                    {tr('Garder pour la vidéo')}
                  </button>
                ) : videoPhotos.length >= MIN_VIDEO_PHOTOS && (
                  <Link
                    href={`/app/video?${vehicleId ? `vehicle=${vehicleId}&` : ''}photos=${videoPhotos.join(',')}`}
                    className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-as-line font-semibold text-as-amber hover:bg-as-cream"
                  >
                    <Film className="w-4 h-4" />{tr('Créer la vidéo')}
                  </Link>
                )}
                <button
                  onClick={() => void downloadAll()}
                  disabled={!!zipProgress}
                  className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-as-line font-semibold text-as-amber hover:bg-as-cream disabled:opacity-60"
                >
                  {zipProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderDown className="w-4 h-4" />}
                  {versions.length > 0 ? tr('Tout télécharger ({0})', [downloadCount]) : tr('Télécharger l’intérieur ({0})', [interiorPhotos.length])}
                </button>
              </div>
              {toKeep.length > 0 && (
                <p className="w-full text-xs leading-snug">{tr('« Garder pour la vidéo » les enregistre dans Mes rendus pour les montrer dans votre vidéo : sans crédit, effacées au bout de 30 jours comme vos rendus.')}</p>
              )}
              {keeping === 'error' && <p role="alert" className="w-full text-xs text-rose-600">{tr('Une photo n’a pas pu être gardée. Réessayez.')}</p>}
              </>}
              {zipMessage && !selected && <p role="status" className="w-full text-xs text-amber-800">{zipMessage}</p>}
            </div>
          )}

          {/* Left after the automatic retry (rare): one line and one button, which sends those photos
              alone, never the renders already made. The reason stays on the thumbnail's tooltip. */}
          {batchFailures && (() => {
            const retry = batchFailures.failures.filter(f => (f.retry || (f.offered && decorInside)) && files.includes(f.file)).map(f => f.file)
            if (retry.length === 0) return null
            const cost = retry.length * (featureCosts.imageGeneration ?? 1)
            return (
              <div role="alert" className="order-1 lg:order-none -mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm text-amber-900">
                <span>{tr('{0} photo{1} à relancer', [retry.length, retry.length > 1 ? 's' : ''])}</span>
                <button
                  onClick={() => void handleGenerate(retry)}
                  disabled={!canGenerate}
                  className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl bg-white border border-amber-300 font-semibold hover:bg-amber-100 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tr('Relancer · {0} crédit{1}', [cost, cost > 1 ? 's' : ''])}
                </button>
              </div>
            )
          })()}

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
            <div ref={resultRef} className="order-2 lg:order-none min-w-0 scroll-mt-4 rounded-3xl border border-as-line bg-white overflow-hidden shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-as-line">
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
                <div className="flex flex-wrap items-center gap-2 [&>button]:whitespace-nowrap">
                  {selected.kind === 'generate' && (
                    <button
                      onClick={() => {
                        setShowMarketingKit(true)
                        localStorage.setItem('virtuauto-marketing-kit-seen', '1')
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
                  {videoPhotos.length >= MIN_VIDEO_PHOTOS && (
                    <Link
                      href={`/app/video?${vehicleId ? `vehicle=${vehicleId}&` : ''}photos=${videoPhotos.join(',')}`}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-as-line text-as-amber hover:bg-as-cream text-xs font-semibold whitespace-nowrap transition-all"
                    >
                      <Film className="w-3.5 h-3.5" />{tr('Créer une vidéo')}</Link>
                  )}
                  {/* The whole batch in one zip: a dealer publishes every photo of the car. */}
                  {downloadCount > 1 && (
                    <button
                      onClick={() => void downloadAll()}
                      disabled={!!zipProgress}
                      className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl border border-as-line text-as-amber hover:bg-as-cream text-xs font-semibold transition-all disabled:opacity-60"
                    >
                      {zipProgress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderDown className="w-3.5 h-3.5" />}
                      {zipProgress
                        ? tr('Préparation {0}/{1}', [zipProgress.done, zipProgress.total])
                        : tr('Tout télécharger ({0})', [downloadCount])}
                    </button>
                  )}
                  <button
                    onClick={handleDownload}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-as-action hover:bg-as-action-hover text-as-ink text-xs font-semibold transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />{tr('Télécharger')}</button>
                </div>
              </div>

              {zipMessage && (
                <p role="status" className="px-5 py-2 border-b border-as-line text-xs text-amber-800 bg-amber-50">{zipMessage}</p>
              )}

              {/* Quick actions — horizontal scroll strip on mobile, vertical rail from sm+ */}
              <div className="flex sm:hidden gap-2 overflow-x-auto px-3 py-2.5 border-b border-as-line">
                {[
                  { label: tr('Fond'),      icon: Palette,    onClick: () => focusAndScroll(styleSectionRef),        disabled: false },
                  { label: tr('Régénérer'), icon: RefreshCw,  onClick: () => { if (canGenerate) regenerateSelected() },  disabled: !canGenerate },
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
                    { label: tr('Régénérer'),          icon: RefreshCw, onClick: () => { if (canGenerate) regenerateSelected() },  disabled: !canGenerate },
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
                      {shownVersions.map(({ v, i }) => (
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
                          <p className="text-[10px] text-center text-as-muted py-1 truncate px-1">
                            {v.photo
                              ? (v.kind === 'retouch' ? tr('Photo {0} · retouche', [v.photo]) : tr('Photo {0}', [v.photo]))
                              : tr('Version {0}', [i + 1])}
                          </p>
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
              <div className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center gap-2">
                <DictationButton className="bg-white" onText={t => setRetouchText(prev => appendDictation(prev, t))} onStatus={text => setDictation({ field: 'retouch', text })} />
                <input
                  ref={retouchInputRef}
                  type="text"
                  value={retouchText}
                  onChange={e => setRetouchText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && canRetouch && retouchText.trim()) handleRetouch() }}
                  placeholder={tr('Ex : atténuer les reflets sur le pare-brise, éclaircir légèrement la carrosserie…')}
                  aria-label={tr('Retouche à appliquer')}
                  className="max-sm:order-first max-sm:basis-full flex-1 min-w-0 bg-white border border-as-line rounded-xl px-4 py-2.5 text-base sm:text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:ring-2 focus:ring-accent-100 transition-all"
                />
                <button
                  onClick={handleRetouch}
                  disabled={!canRetouch || !retouchText.trim()}
                  className={cn(
                    'flex max-sm:flex-1 justify-center items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shrink-0',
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
        </div>

        {/* Right: background + generate */}
        <div className="contents lg:flex lg:flex-col lg:gap-4">

          {/* Background picker */}
          <div ref={styleSectionRef} data-tour="background" className="scroll-mt-20 order-5 lg:order-none rounded-2xl border border-as-line bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-as-line">
              <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Fond sélectionné')}</h2>
              <p className="text-xs text-as-muted mt-0.5">{tr('Choisissez le décor pour vos photos')}</p>
            </div>
            {/* Big pictures, each decor with a car already in it: the dealer sees the result he will
                get, not a 44 px swatch. */}
            <div className="p-3 grid grid-cols-2 gap-2">
              {CAR_BACKGROUNDS.map((bg, i) => {
                const on = backgroundSlug === bg.slug
                return (
                  <div key={bg.slug} className="group relative">
                    <button
                      onClick={() => chooseDecor(bg.slug)}
                      aria-pressed={on}
                      title={tr(bg.desc)}
                      className={cn(
                        'relative block w-full aspect-[4/3] rounded-xl overflow-hidden text-left transition-all',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
                        on ? 'ring-[3px] ring-accent-500 ring-offset-2' : 'ring-1 ring-as-line hover:ring-accent-300',
                      )}
                    >
                      <Image src={bg.example} alt="" fill sizes="(max-width: 1024px) 50vw, 180px" className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2 pt-6 text-[13px] font-semibold text-white">
                        {tr(bg.name)}
                      </span>
                      {on && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-as-action text-as-ink flex items-center justify-center shadow">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                    {/* The decor full screen, to look at it closely before choosing (DecorZoom). */}
                    <button
                      type="button"
                      onClick={() => setZoomDecor(i)}
                      aria-label={tr('Voir {0} en grand', [tr(bg.name)])}
                      title={tr('Voir en grand')}
                      data-decor-zoom-open={bg.slug}
                      className="absolute top-1.5 left-1.5 w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <ZoomIn className="w-4 h-4" strokeWidth={2.25} />
                    </button>
                  </div>
                )
              })}

              {/* The chosen decor from every side: the photo of the rear gets the wall behind the rear.
                  The decors with one picture only have no such views; the logo is shown on the wall
                  of the 3D rooms only, the model hangs it in the others (carBackgrounds.ts). */}
              {hasAngles(backgroundSlug) && (
                <div data-angles className="col-span-2 rounded-xl bg-as-cream p-2.5">
                  <p className="text-[13px] font-semibold text-as-ink">{tr('Un fond pour chaque angle')}</p>
                  <p className="mt-0.5 text-xs text-as-muted">{tr('Chaque photo reçoit le décor vu du même côté que la voiture.')}</p>
                  <ul className="mt-2 grid grid-cols-4 gap-1.5">
                    {CAR_VIEWS.map(v => (
                      <li key={v.id}>
                        <span className="relative block aspect-[4/3] rounded-md overflow-hidden ring-1 ring-as-line">
                          {wallPreview(v.id) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={wallPreview(v.id)!} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                          ) : (
                            <Image src={`/background/angles/${backgroundSlug}/${v.id}.jpg`} alt="" fill sizes="(max-width: 1024px) 25vw, 90px" className="object-cover" />
                          )}
                        </span>
                        <span className="mt-1 block text-[11px] leading-tight text-as-muted">{tr(v.label)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* The dealer's own background: a photo of the showroom, the workshop, the forecourt. */}
              <button
                onClick={() => (customBg ? setBackgroundSlug('custom') : customBgInputRef.current?.click())}
                aria-pressed={backgroundSlug === 'custom'}
                className={cn(
                  'relative col-span-2 aspect-[8/3] rounded-xl overflow-hidden transition-all',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
                  backgroundSlug === 'custom'
                    ? 'ring-[3px] ring-accent-500 ring-offset-2'
                    : customBg ? 'ring-1 ring-as-line hover:ring-accent-300' : 'border-2 border-dashed border-as-line hover:border-accent-400 bg-as-cream',
                )}
              >
                {customBg ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={customBg} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2 pt-6 text-left text-[13px] font-semibold text-white">
                      {tr('Votre propre fond')}
                    </span>
                    {backgroundSlug === 'custom' && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-as-action text-as-ink flex items-center justify-center shadow">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </>
                ) : (
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center">
                    <ImagePlus className="w-6 h-6 text-as-amber" strokeWidth={1.75} />
                    <span className="text-sm font-semibold text-as-ink">{tr('Votre propre fond')}</span>
                    <span className="text-xs text-as-muted">{tr('Importez une photo de votre showroom ou de votre atelier')}</span>
                  </span>
                )}
              </button>
              {customBg && (
                <button
                  onClick={() => customBgInputRef.current?.click()}
                  className="col-span-2 justify-self-start ml-1 text-xs font-medium text-as-amber hover:text-as-ink underline underline-offset-2"
                >{tr('Remplacer la photo du fond')}</button>
              )}
              {customBgError && <p className="col-span-2 ml-1 text-xs text-rose-600">{customBgError}</p>}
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

          {/* The dealer's logo: on the wall of the room before the render, or in a corner after it. */}
          <div data-tour="logo" className="order-5 lg:order-none rounded-2xl border border-as-line bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-as-line flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Votre logo')}</h2>
                <p className="text-xs text-as-muted mt-0.5">{tr('Sur le mur derrière la voiture, ou dans un coin de l’image')}</p>
              </div>
              {brandLogo && (
                <button
                  role="switch"
                  aria-checked={logoOn}
                  aria-label={tr('Ajouter mon logo sur les rendus')}
                  onClick={() => saveLogoPref(!logoOn, logoPlace)}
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
                <div className="grid gap-3">
                  <div role="group" aria-label={tr('Emplacement du logo')} className="grid grid-cols-2 gap-1 rounded-xl bg-as-cream p-1">
                    {([['wall', trKey('Sur le mur')], ['bottom-right', trKey('Dans un coin')]] as const).map(([place, label]) => {
                      const on = logoOn && (place === 'wall') === (logoPlace === 'wall')
                      return (
                        <button
                          key={place}
                          aria-pressed={on}
                          onClick={() => { if (!on) saveLogoPref(true, place === 'wall' || logoPlace === 'wall' ? place : logoPlace) }}
                          className={cn(
                            'min-h-11 rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
                            on ? 'bg-white text-as-ink shadow-sm ring-1 ring-as-line' : 'text-as-muted hover:text-as-ink',
                          )}
                        >{tr(label)}</button>
                      )
                    })}
                  </div>
                  {logoPlace === 'wall' ? (
                    <div data-wall-logo>
                      {wallPreview('profil-gauche') && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={wallPreview('profil-gauche')!} alt={tr('Votre logo sur le mur du décor')} className="mb-2 w-full aspect-[4/3] rounded-lg object-cover bg-as-cream" />
                      )}
                      <p className="text-xs leading-relaxed text-as-muted">
                        {logoOn
                          ? tr('L’IA intègre votre logo au mur, derrière la voiture : vérifiez les petits textes sur le rendu. Pour un logo exact au pixel près, choisissez un coin.')
                          : tr('Activez pour placer votre logo sur les prochains rendus.')}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      {/* A miniature of the render frame: pick the corner where the logo goes. */}
                      <div className={cn('relative w-36 aspect-[4/3] rounded-lg border bg-as-cream shrink-0 transition-opacity', logoOn ? 'border-as-line' : 'border-as-line opacity-50')}>
                        {LOGO_CORNERS.map(c => {
                          const active = logoOn && logoPlace === c.id
                          return (
                            <button
                              key={c.id}
                              aria-label={tr(c.label)}
                              aria-pressed={logoPlace === c.id}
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
                          ? tr('Logo {0}. Cliquez un autre coin pour le déplacer.', [tr(LOGO_CORNERS.find(c => c.id === logoPlace)?.label ?? LOGO_CORNERS[3].label).toLowerCase()])
                          : tr('Activez pour placer votre logo sur les prochains rendus.')}
                      </p>
                    </div>
                  )}
                  {logoOn && decorInside && files.length > 0 && (
                    <p data-logo-inside className="text-xs leading-relaxed text-as-muted">
                      {tr('Le logo est mis seulement sur les photos prises de l’extérieur, pas sur celles de l’habitacle.')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Generate */}
          <button
            data-tour="generate"
            onClick={() => void handleGenerate()}
            disabled={!canGenerate || nothingToRender}
            className={cn(
              'order-7 lg:order-none w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-semibold text-sm transition-all',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
              // On a phone the button sits below the five backgrounds and the logo card, about
              // one and a half screens down: once a photo is chosen it sticks just above the
              // bottom tab bar (h-16) so it stays in reach while the dealer picks a background.
              files.length > 0 && !nothingToRender && !alreadyRendered && 'max-lg:sticky max-lg:bottom-[calc(4rem+0.75rem)] max-lg:z-10 max-lg:shadow-lg',
              canGenerate && !nothingToRender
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
                {toRender.length > 1 ? tr('Générer mes {0} rendus', [toRender.length]) : tr('Générer mon rendu')}
                {featureCosts.imageGeneration != null ? tr(' · {0} crédit{1}/photo', [featureCosts.imageGeneration, featureCosts.imageGeneration === 1 ? '' : 's']) : ''}
              </>
            )}
          </button>

          {gen.status === 'loading' && (
            <p className="order-8 lg:order-none text-xs text-center text-as-muted leading-relaxed">{tr('L\'IA remplace l\'arrière-plan de vos photos, la voiture reste inchangée.')}{toRender.length <= PARALLEL_RENDERS && <><br />{tr('Comptez 30 à 90 secondes selon le nombre de photos.')}</>}</p>
          )}

          {nothingToRender && (
            <p className="order-8 lg:order-none text-xs text-center text-as-muted">{tr('Aucune de ces photos n’a de fond à changer : ajoutez-en une autre.')}</p>
          )}

          {files.length === 0 && gen.status !== 'loading' && (
            <p className="order-8 lg:order-none text-xs text-center text-as-muted">{tr('Importez d\'abord une ou plusieurs photos de votre véhicule')}</p>
          )}
        </div>
      </div>

      {/* Blocking popup — the guaranteed-visible warning that a render is in progress and the
          user needs to wait, regardless of whether a previous result already fills the main
          content area (a first-ever generation has nothing else on screen to signal this). */}
      {gen.status === 'loading' && <GeneratingModal progress={progress} />}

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

      {shootOpen && <GuidedShoot initialParts={shootParts} onDone={endShoot} />}

      {tourOpen && gen.status !== 'loading' && <EditorTour onEnd={endTour} />}

      {showVerifyModal && <VerifyEmailModal onClose={() => setShowVerifyModal(false)} />}

      {showMarketingKit && selected && (
        <MarketingKitModal photoId={selected.id} onClose={() => setShowMarketingKit(false)} />
      )}

      {zoomDecor !== null && (
        <DecorZoom
          decors={CAR_BACKGROUNDS}
          index={zoomDecor}
          selected={backgroundSlug}
          onIndex={setZoomDecor}
          onChoose={slug => { chooseDecor(slug); setZoomDecor(null) }}
          onClose={() => setZoomDecor(null)}
        />
      )}
    </div>
  )
}

// No close button and the backdrop doesn't dismiss it — unlike the payment window,
// there is nothing to cancel here: the fetch keeps running either way, so offering a "close"
// affordance would just let the user believe they stopped something they didn't. It disappears
// on its own the moment gen.status leaves 'loading', which is the real signal, not a timer.
function GeneratingModal({ progress }: { progress: { done: number; total: number } | null }) {
  const tr = useTr()
  const batch = progress && progress.total > 1 ? progress : null
  // Four renders at a time, about a minute each.
  const minutes = batch ? Math.max(1, Math.ceil(batch.total / PARALLEL_RENDERS)) : 0
  return (
    <>
      <div className="fixed inset-0 z-40 bg-charcoal/40 backdrop-blur-sm" />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-white rounded-2xl w-full max-w-sm p-7 pointer-events-auto shadow-card text-center">
          <Loader2 className="w-9 h-9 mx-auto text-as-amber animate-spin mb-4" />
          <h3 className="font-display font-semibold text-lg text-as-ink mb-2">
            {batch ? tr('{0} / {1} photos prêtes', [batch.done, batch.total]) : tr('Génération du rendu en cours')}
          </h3>
          {batch && (
            <div className="h-2 rounded-full bg-accent-100 overflow-hidden mb-3" role="progressbar" aria-valuemin={0} aria-valuemax={batch.total} aria-valuenow={batch.done}>
              <div className="h-full bg-as-action transition-all duration-500" style={{ width: `${Math.max(4, (batch.done / batch.total) * 100)}%` }} />
            </div>
          )}
          <p className="text-sm text-as-muted">
            {tr('Merci de patienter, ne fermez pas cette page.')}<br />
            {batch ? tr('Comptez environ {0} minute{1}.', [minutes, minutes > 1 ? 's' : '']) : tr('Comptez 30 à 90 secondes.')}
          </p>
          <WaitingTips />
        </div>
      </div>
    </>
  )
}
