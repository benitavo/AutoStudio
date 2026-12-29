import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Check, MapPin, Phone } from 'lucide-react'
import { getTr } from '@/i18n/tr.server'
import { loadUiMessages } from '@/i18n/ui-messages'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { db } from '@/lib/db'
import { displayPhone } from '@/lib/phone'
import { CONTACT_EMAIL } from '@/lib/site-config'
import { carTitle, formatMileage, formatPrice, pageLocale, statusOf, TRUST_POINTS, whatsappNumber } from '@/lib/vehicles'
import { forBuyer, previewUrl, vehiclePhotos } from '@/lib/vehicles.server'
import { CarShell } from './CarShell'
import { Gallery } from './Gallery'
import { LeadForm } from './LeadForm'

// The buyer's page of a car: opened from a shared link or from the QR code on the windscreen. In the
// language of the dealer, like the texts on it. Not indexed: it lives as long as the car is for sale.

const load = cache(async (slug: string) => {
  const car = await db.vehicle.findFirst({
    where: { slug, publishedAt: { not: null } },
    select: {
      id: true, workspaceId: true, make: true, model: true, year: true, name: true, engine: true, mileage: true, price: true, previousPrice: true, highlights: true, flaws: true,
      trustPoints: true, status: true, coverPhotoId: true, metadata: true, workspace: { select: { publicPhone: true, publicAddress: true } },
    },
  })
  if (!car) return null
  const [photos, kit, tr] = await Promise.all([vehiclePhotos(car.id), getDefaultBrandKit(car.workspaceId), getTr(pageLocale(car.metadata))])
  return { car, kit, tr, ...forBuyer(photos, car.coverPhotoId) }
})

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).slug)
  if (!found) return { title: 'VirtuAuto', robots: { index: false, follow: false } }
  const { car, tr, pictures } = found
  const title = [carTitle(car), car.year, car.price !== null && formatPrice(Number(car.price), tr)].filter(Boolean).join(' · ')
  const description = [car.engine, car.mileage !== null && formatMileage(car.mileage, tr), car.highlights].filter(Boolean).join(' · ')
  const image = previewUrl(pictures[0])
  return {
    title: { absolute: title }, description, robots: { index: false, follow: false },
    openGraph: { title, description, type: 'website', ...(image ? { images: [{ url: image }] } : {}) },
  }
}

export default async function CarPage({ params }: Props) {
  const { slug } = await params
  const found = await load(slug)
  if (!found) notFound()
  const { car, kit, tr, pictures, video } = found
  const status = statusOf(car.status)
  const sold = status === 'SOLD'
  const title = carTitle(car)
  const phone = car.workspace.publicPhone
  const whatsapp = whatsappNumber(phone)
  const dealer = kit.businessName && kit.businessName !== 'My Workspace' ? kit.businessName : null
  const trust = TRUST_POINTS.filter(t => car.trustPoints.includes(t.id))
  const facts = [[tr('Année'), car.year], [tr('Kilométrage'), car.mileage !== null && formatMileage(car.mileage, tr)], [tr('Motorisation'), car.engine]].filter((f): f is [string, string | number] => !!f[1])
  const hello = tr('Bonjour, je suis intéressé par votre {0}. Est-elle toujours disponible ?', [[title, car.year].filter(Boolean).join(' ')])
  const button = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold'

  return (
    <CarShell locale={tr.locale} messages={await loadUiMessages(tr.locale)}>
      <>
        <header className="border-b border-as-line bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
            {kit.logoUrl
              // eslint-disable-next-line @next/next/no-img-element -- the dealer's own logo, any shape
              ? <img src={kit.logoUrl} alt={dealer ?? ''} className="h-10 max-w-[180px] object-contain" />
              : dealer && <span className="font-display text-lg font-bold">{dealer}</span>}
            {kit.logoUrl && dealer && <span className="text-sm font-medium text-as-muted">{dealer}</span>}
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:pb-14">
          <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
            <div className="min-w-0">
              <Gallery pictures={pictures.map(p => ({ id: p.id, url: p.enhancedUrl!, thumb: p.thumbnailUrl ?? p.enhancedUrl! }))} title={title} />
              <div className="mt-5">
                {(sold || status === 'RESERVED') && <p className="mb-2 inline-block rounded-full bg-as-ink px-3 py-1 text-sm font-semibold text-as-cream">{sold ? tr('Vendue') : tr('Réservée')}</p>}
                <h1 className="break-words font-display text-[clamp(1.8rem,6vw,2.6rem)] font-bold leading-[1.1]">{title} <span className="font-medium text-as-muted">{car.year}</span></h1>
                {car.price !== null && !sold && (
                  <p className="mt-2 flex items-baseline gap-3 tabular-nums">
                    <span className="text-3xl font-bold">{formatPrice(Number(car.price), tr)}</span>
                    {car.previousPrice !== null && <s className="text-lg text-as-muted">{formatPrice(Number(car.previousPrice), tr)}</s>}
                  </p>
                )}
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-as-line py-4 sm:grid-cols-3">
                {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-as-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
              </dl>
              {trust.length > 0 && <ul className="mt-5 grid gap-2 sm:grid-cols-2">{trust.map(t => <li key={t.id} className="flex items-center gap-2"><Check className="h-5 w-5 shrink-0 text-emerald-700" />{tr(t.label)}</li>)}</ul>}
              {car.highlights && <section className="mt-6"><h2 className="font-display text-xl font-semibold">{tr('Les points forts')}</h2><p className="mt-1.5 max-w-prose whitespace-pre-line leading-relaxed">{car.highlights}</p></section>}
              {car.flaws && <section className="mt-6"><h2 className="font-display text-xl font-semibold">{tr('À savoir sur son état')}</h2><p className="mt-1.5 max-w-prose whitespace-pre-line leading-relaxed">{car.flaws}</p></section>}
              {video && (
                <section className="mt-7">
                  <h2 className="font-display text-xl font-semibold">{tr('La vidéo')}</h2>
                  <video src={video.enhancedUrl!} poster={video.thumbnailUrl ?? undefined} controls playsInline preload="none" className="mt-3 max-h-[75vh] max-w-full rounded-2xl bg-as-ink" />
                </section>
              )}
            </div>

            <aside className="scroll-mt-4 lg:sticky lg:top-5">
              <div className="rounded-2xl border border-as-line bg-white p-5 shadow-sm">
                {sold ? <p>{tr('Cette voiture est vendue.')} {phone && tr('Appelez-nous : nous en avons peut-être une autre pour vous.')}</p> : <LeadForm slug={slug} dealer={dealer} />}
                {phone && (
                  <div className="mt-4 grid gap-2 border-t border-as-line pt-4 max-lg:hidden">
                    <a href={`tel:${phone}`} className={`${button} border border-as-ink`}><Phone className="h-5 w-5" />{displayPhone(phone)}</a>
                    {whatsapp && <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(hello)}`} rel="noopener" target="_blank" className={`${button} border border-as-line`}>WhatsApp</a>}
                  </div>
                )}
                {car.workspace.publicAddress && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(car.workspace.publicAddress)}`} rel="noopener" target="_blank" className="mt-4 flex items-start gap-2 text-sm text-as-muted underline-offset-2 hover:underline"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{car.workspace.publicAddress}</a>}
              </div>
            </aside>
          </div>
          <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-as-line pt-5 text-sm text-as-muted">
            <span>{tr('Page créée avec {0}', ['VirtuAuto'])}</span>
            <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${tr('Signaler cette page')} : ${slug}`)}`} className="inline-flex min-h-11 items-center hover:text-as-ink">{tr('Signaler cette page')}</a>
          </footer>
        </main>

        {!phone && !sold && (
          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-as-line bg-white p-3 lg:hidden">
            <a href="#lead-name" className={`${button} w-full bg-as-action`}>{tr('Demander un essai')}</a>
          </div>
        )}
        {/* On a phone the two ways to reach the dealer stay under the thumb. */}
        {phone && (
          <div className="fixed inset-x-0 bottom-0 z-10 grid grid-flow-col gap-2 border-t border-as-line bg-white p-3 [grid-auto-columns:1fr] lg:hidden">
            <a href={`tel:${phone}`} className={`${button} bg-as-action`}><Phone className="h-5 w-5" />{tr('Appeler')}</a>
            {whatsapp && <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(hello)}`} rel="noopener" target="_blank" className={`${button} border border-as-ink`}>WhatsApp</a>}
          </div>
        )}
      </>
    </CarShell>
  )
}
