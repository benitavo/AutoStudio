import { getTr } from '@/i18n/tr.server'

// Several photos at once: four "before" photos of a mixed stock and their whole real renders in one
// background (public/renders). Up to 5 photos per batch, rendered in parallel, 30 to 90 s for the batch.
const CARS = ['citadine', 'suv', 'berline', 'sportive'] as const
const BATCH_DECOR = 'showroom-nuit'

export async function BatchGrid() {
  const tr = await getTr()
  return (
    <figure>
      <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.6fr)] sm:gap-4">
        <div className="rounded-img border border-dashed border-as-muted/50 p-2.5">
          <p className="mb-2 text-sm font-medium text-as-muted">{tr('4 photos importées')}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {CARS.map(car => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={car}
                src={`/compare/${car}/before-md.webp`}
                srcSet={`/compare/${car}/thumb-before.webp 240w, /compare/${car}/before-md.webp 720w`}
                sizes="(min-width: 1024px) 140px, (min-width: 640px) 18vw, 45vw"
                alt=""
                width={600}
                height={450}
                loading="lazy"
                decoding="async"
                className="block aspect-[4/3] w-full rounded-img object-cover"
              />
            ))}
          </div>
        </div>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="mx-auto h-6 w-6 rotate-90 text-as-amber sm:rotate-0" fill="none">
          <path d="M5 12h14m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <p className="mb-2 text-sm font-semibold text-as-ink">{tr('4 rendus, même décor')}</p>
          <div className="grid grid-cols-2 gap-2">
            {CARS.map((car, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={car}
                src={`/renders/${car}/${BATCH_DECOR}-sm.webp`}
                alt={tr('Rendu {0} du lot, dans le décor showroom du soir', [i + 1])}
                width={1000}
                height={747}
                loading="lazy"
                decoding="async"
                className="block aspect-[4/3] w-full rounded-img object-cover"
              />
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-sm leading-relaxed text-as-muted">
        {tr('Vrais rendus AutoStudio de quatre photos (exemples générés), traités en un seul lot dans le décor showroom du soir.')}
      </figcaption>
    </figure>
  )
}
