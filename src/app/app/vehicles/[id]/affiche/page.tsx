import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import QRCode from 'qrcode'
import { ArrowLeft } from 'lucide-react'
import { getTr } from '@/i18n/tr.server'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { displayPhone } from '@/lib/phone'
import { SITE_URL } from '@/lib/site-config'
import { carTitle, formatMileage, formatPrice, pageLocale, TRUST_POINTS } from '@/lib/vehicles'
import { ownVehicle } from '@/lib/vehicles.server'
import { PrintButton } from './PrintButton'

// An A4 sheet for the windscreen: the car, its price, and a QR code to its page, open even when the
// garage is closed. Only the sheet is printed.
export default async function PosterPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')
  const car = await ownVehicle((await params).id, session.user.id, {
    id: true, workspaceId: true, make: true, model: true, year: true, name: true, engine: true, mileage: true, price: true, trustPoints: true, slug: true, publishedAt: true, metadata: true,
    workspace: { select: { publicPhone: true } },
  })
  if (!car) notFound()
  if (!car.slug || !car.publishedAt) redirect(`/app/vehicles/${car.id}`)
  // In the language of the page it opens.
  const [tr, kit] = await Promise.all([getTr(pageLocale(car.metadata)), getDefaultBrandKit(car.workspaceId)])
  const url = `${SITE_URL}/v/${car.slug}`
  const qr = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'Q', color: { dark: '#14161A', light: '#FFFFFF' } })
  const facts = [car.year, car.mileage !== null && formatMileage(car.mileage, tr), car.engine].filter(Boolean).join(' · ')
  const name = carTitle(car)
  const dealer = kit.businessName && kit.businessName !== 'My Workspace' ? kit.businessName : null

  return (
    <div className="min-h-screen bg-as-cream px-4 pb-24 pt-6 text-as-ink sm:px-6 lg:px-10">
      <style>{`@page{size:A4 portrait;margin:0}@media print{body :not(:has(.poster)):not(.poster):not(.poster *){display:none!important}body,body :has(.poster){display:block!important;min-height:0!important;max-width:none!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important}.poster{width:210mm;height:296mm;aspect-ratio:auto;border:0;box-shadow:none}}`}</style>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/app/vehicles/${car.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-as-amber hover:text-as-ink"><ArrowLeft className="h-4 w-4" />{carTitle(car)}</Link>
        <PrintButton />
      </div>
      {/* Sized in the sheet's own width (cqw), so that the preview is the print. */}
      <div className="mx-auto w-full max-w-[640px] [container-type:inline-size] print:max-w-none">
        <section lang={tr.locale} className="poster flex aspect-[210/297] w-full flex-col items-center justify-between border border-as-line bg-white text-center shadow-sm gap-[3cqw] overflow-hidden [padding:7cqw]">
          <div className="flex w-full items-center justify-center gap-[2cqw] [min-height:9cqw]">
            {kit.logoUrl
              // eslint-disable-next-line @next/next/no-img-element -- the dealer's own logo, any shape
              ? <img src={kit.logoUrl} alt={dealer ?? ''} className="max-w-[45cqw] object-contain [height:9cqw]" />
              : <span className="font-display font-bold [font-size:5cqw]">{dealer}</span>}
          </div>
          <div>
            <h1 className="font-display font-bold leading-[1.05] [text-wrap:balance]" style={{ fontSize: `${name.length > 26 ? 6.5 : name.length > 15 ? 8 : 10}cqw` }}>{name}</h1>
            <p className="text-as-muted [font-size:3.6cqw] [margin-top:2cqw]">{facts}</p>
            {car.price !== null && <p className="font-display font-bold tabular-nums leading-none [font-size:15cqw] [margin-top:4cqw]">{formatPrice(Number(car.price), tr)}</p>}
            {car.trustPoints.length > 0 && <p className="[font-size:2.8cqw] [margin-top:4cqw] [text-wrap:balance]">{TRUST_POINTS.filter(t => car.trustPoints.includes(t.id)).map(t => tr(t.label)).join(' · ')}</p>}
          </div>
          <div>
            <div className="mx-auto [height:36cqw] [width:36cqw] [&>svg]:h-full [&>svg]:w-full" role="img" aria-label={tr('QR code vers la page de la voiture')} dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="font-semibold [font-size:3.8cqw] [margin-top:3.5cqw]">{tr('Photos, vidéo et essai : scannez.')}</p>
            {car.workspace.publicPhone && <p className="tabular-nums [font-size:4.6cqw] [margin-top:1.5cqw]">{displayPhone(car.workspace.publicPhone)}</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
