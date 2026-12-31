import Image from 'next/image'
import { HeroPhotoDrop } from '@/components/croquis/HeroPhotoDrop'
import { fr } from '@/lib/typo'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The last call over a full-width photo of the empty studio under its light lines:
// the room is waiting for the visitor's car. The ink veil carries the text contrast. The ctaIds
// are the closing band's of 13/12/2026 (home_final_*), so the analytics series go on.
export async function FinalCall({ freeRenders }: { freeRenders: number }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="final-title" className="on-ink relative isolate overflow-hidden text-center text-as-cream">
      <Image src="/background/studio-led.jpg" alt="" fill sizes="100vw" quality={60} className="-z-20 object-cover" />
      <div className="absolute inset-0 -z-10 bg-as-night/60" />
      <div className="page-container py-24 md:py-32">
        <h2 id="final-title" className="mx-auto max-w-[13em] font-display text-[48px] font-extrabold leading-[0.95] text-balance sm:text-[64px] lg:text-[104px]">
          {tr('Montrez tout votre parc, dès aujourd’hui.')}
        </h2>
        <p className="mx-auto mt-6 max-w-[34em] text-base text-as-cream/90 md:text-xl">
          {fr(tr('{0} rendus offerts, sans carte bancaire. Photographiez une voiture ce matin, publiez-la cet après-midi.', [freeRenders]))}
        </p>
        {/* The photo of a car dropped right here opens in the editor once the account exists. */}
        <HeroPhotoDrop className="mx-auto mt-8 max-w-[34rem]" />
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <TrackedLink href="/signup" ctaId="home_final_signup" label="Essayer gratuitement" location="home_final" className="btn btn-primary btn-lg">
            {tr('Essayer gratuitement')}
          </TrackedLink>
          <TrackedLink href="/contact" ctaId="home_final_contact" label="Nous écrire" location="home_final" className="btn btn-ghost-light btn-lg">
            {tr('Nous écrire')}
          </TrackedLink>
        </div>
      </div>
    </section>
  )
}
