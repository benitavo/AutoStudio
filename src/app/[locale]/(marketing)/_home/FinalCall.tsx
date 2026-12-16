import Image from 'next/image'
import { NOTE } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The last call over a full-width photo of the empty evening showroom (Florelis' closing section):
// the room is waiting for the visitor's car. The ink veil carries the text contrast. The ctaIds
// are the closing band's of 13/12/2026 (home_final_*), so the analytics series go on.
export async function FinalCall({ freeRenders }: { freeRenders: number }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="final-title" className="on-ink relative isolate overflow-hidden text-center text-as-cream">
      <Image src="/background/showroom-nuit.jpg" alt="" fill sizes="100vw" quality={60} className="-z-20 object-cover" />
      <div className="absolute inset-0 -z-10 bg-as-ink/70" />
      <div className="page-container py-20 md:py-28">
        <h2 id="final-title" className="mx-auto max-w-[13em] font-display text-[40px] font-extrabold leading-[1] text-balance md:text-[72px]">
          {tr('Votre prochaine annonce, en showroom.')}
        </h2>
        <p className="mx-auto mt-6 max-w-[34em] text-base text-as-cream/90 md:text-xl">
          {fr(tr('{0} rendus offerts chaque mois, sans carte bancaire. Votre premier rendu dès l’inscription.', [freeRenders]))}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <TrackedLink href="/signup" ctaId="home_final_signup" label="Essayer gratuitement" location="home_final" className="btn btn-primary btn-lg">
            {tr('Essayer gratuitement')}
          </TrackedLink>
          <TrackedLink href="/contact" ctaId="home_final_contact" label="Nous écrire" location="home_final" className="btn btn-ghost-light btn-lg">
            {tr('Nous écrire')}
          </TrackedLink>
        </div>
        <p className={`${NOTE} mt-5 text-[20px] text-as-sand`}>{tr('Une photo de votre parc suffit pour voir le résultat.')}</p>
      </div>
    </section>
  )
}
