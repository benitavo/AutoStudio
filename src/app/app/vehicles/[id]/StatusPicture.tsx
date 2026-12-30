'use client'

import { useEffect, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { saveBlob } from '@/lib/download-file'

// A picture for the networks at each step of the sale: the car's cover with a band under it that says
// where it stands. Drawn in the browser, from the render as it is: the car is never touched.

export type Announcement = 'new' | 'price' | 'reserved' | 'sold'
export const ANNOUNCEMENTS: Record<Announcement, string> = {
  new: trKey('Nouvel arrivage'), price: trKey('Prix en baisse'), reserved: trKey('Réservée'), sold: trKey('Vendue'),
}
const SIZE = 1080
const BAND = 250

/** The largest size of that font, up to `size`, at which the text fits in `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, size: number, width: number) {
  let px = size
  do ctx.font = font(px); while (ctx.measureText(text).width > width && (px -= 2) > 16)
}

async function draw(source: string, label: string, title: string, price: string | null, before: string | null): Promise<Blob> {
  const file = await fetch(source).then(r => { if (!r.ok) throw new Error('image'); return r.blob() })
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  const family = (name: string) => `${getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'Arial'}, Arial, sans-serif`
  const display = family('--font-archivo'), text = family('--font-sans')
  // A canvas does not wait for a font: it draws with the next one.
  await Promise.all([document.fonts.load(`700 50px ${display}`), document.fonts.load(`500 40px ${text}`)]).catch(() => {})

  ctx.fillStyle = '#14161A'
  ctx.fillRect(0, 0, SIZE, SIZE)
  // The whole width of the render, so that the car is never cut: a render less tall than the space
  // above the band lies on its own enlarged and darkened copy.
  const room = SIZE - BAND
  const cover = Math.max(SIZE / image.width, room / image.height)
  ctx.save()
  ctx.beginPath(); ctx.rect(0, 0, SIZE, room); ctx.clip()
  // Blurred by way of a tiny copy: Safari has no canvas filter.
  const tiny = document.createElement('canvas')
  tiny.width = 32
  tiny.height = Math.max(1, Math.round((32 * image.height) / image.width))
  tiny.getContext('2d')!.drawImage(image, 0, 0, tiny.width, tiny.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(tiny, (SIZE - image.width * cover) / 2, (room - image.height * cover) / 2, image.width * cover, image.height * cover)
  ctx.fillStyle = 'rgba(20,22,26,0.35)'
  ctx.fillRect(0, 0, SIZE, room)
  const whole = Math.min(SIZE / image.width, room / image.height)
  ctx.drawImage(image, (SIZE - image.width * whole) / 2, (room - image.height * whole) / 2, image.width * whole, image.height * whole)
  ctx.restore()

  ctx.fillStyle = '#F2A93B'
  ctx.fillRect(0, room, SIZE, 8)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#F2A93B'
  fit(ctx, label, px => `700 ${px}px ${display}`, 92, SIZE - 112)
  ctx.fillText(label, 56, room + 118)
  // The price keeps its place on the right, the name of the car takes what is left.
  let right = SIZE - 56
  if (price) {
    ctx.fillStyle = '#F2EFE6'
    ctx.font = `700 50px ${display}`
    right -= ctx.measureText(price).width
    ctx.fillText(price, right, room + 198)
    if (before) {
      ctx.font = `500 32px ${text}`
      const w = ctx.measureText(before).width
      right -= w + 22
      ctx.globalAlpha = 0.75
      ctx.fillText(before, right, room + 196)
      ctx.fillRect(right - 3, room + 184, w + 6, 3)
      ctx.globalAlpha = 1
    }
    right -= 32
  }
  ctx.fillStyle = '#F2EFE6'
  fit(ctx, title, px => `500 ${px}px ${text}`, 40, right - 56)
  ctx.fillText(title, 56, room + 198)
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('canvas'))), 'image/jpeg', 0.92))
}

export function StatusPicture({ kind, source, title, price, before, filename }: { kind: Announcement; source: string; title: string; price: string | null; before: string | null; filename: string }) {
  const tr = useTr()
  const label = tr(ANNOUNCEMENTS[kind])
  const [made, setMade] = useState<{ url: string; blob: Blob } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let url: string | null = null
    let stale = false
    setMade(null)
    setFailed(false)
    draw(source, label, title, price, before).then(blob => {
      if (stale) return
      url = URL.createObjectURL(blob)
      setMade({ url, blob })
    }).catch(() => { if (!stale) setFailed(true) })
    return () => { stale = true; if (url) URL.revokeObjectURL(url) }
  }, [source, label, title, price, before])

  if (failed) return <p role="alert" className="text-sm text-rose-700">{tr('L’image n’a pas pu être créée. Rechargez la page.')}</p>
  return (
    <div>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-card bg-as-cream">
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn in the page */}
        {made ? <img src={made.url} alt={`${label}, ${title}`} className="h-full w-full" /> : <Loader2 className="h-6 w-6 animate-spin text-as-amber" />}
      </div>
      <button type="button" disabled={!made} onClick={() => made && saveBlob(made.blob, filename)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-card border border-as-ink px-4 text-sm font-semibold hover:bg-as-cream disabled:opacity-50">
        <Download className="h-4 w-4" />{tr('Télécharger l’image')}
      </button>
    </div>
  )
}
