import { TrackedLink } from '@/app/[locale]/(marketing)/_components/TrackedLink'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// The closing call to action of an inner page. It sits right above the footer, which is ink too:
// the two read as one dark block (Florelis' Croquis pages), split by a hairline. The ctaIds keep
// their `${location}_*` names so the analytics series go on.
export async function CtaBand({
  title,
  body,
  location,
}: {
  title?: string
  body: string
  location: string
}) {
  const tr = await getTr()
  return (
    <section aria-labelledby={`cta-${location}`} className="on-ink border-b border-as-cream/15 bg-as-ink text-as-cream">
      <div className="page-container flex flex-col items-start gap-8 py-16 md:py-20 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h2 id={`cta-${location}`} className="font-display text-[40px] font-extrabold leading-[1] text-balance md:text-[56px]">
            {fr(title ?? tr('Votre prochaine annonce, en showroom.'))}
          </h2>
          <p className="mt-4 text-base text-as-cream/80 md:text-xl">{fr(body)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <TrackedLink href="/signup" ctaId={`${location}_signup`} label="Essayer gratuitement" location={location} className="btn btn-primary btn-lg">
            {tr('Essayer gratuitement')}
          </TrackedLink>
          <TrackedLink href="/contact" ctaId={`${location}_contact`} label="Nous écrire" location={location} className="btn btn-ghost-light btn-lg">
            {tr('Nous écrire')}
          </TrackedLink>
        </div>
      </div>
    </section>
  )
}
