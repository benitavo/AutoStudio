import { cn } from '@/lib/utils'
import { H2_HOME, H3, NOTE } from '@/components/croquis/styles'
import { articlePath, getAllArticles } from '@/lib/blog'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'

// Why visibility sells (31/12/2026): the home's argument, after the journey, in the dark room. A sale is a chain
// (seen, looked at, contacted, visited) and video helps at each link. Only figures whose source was
// read on 31/12/2026 are shown, with the source's own caveat (one pilot dealer for carsales); the
// Google and Ipsos figures of the blog article could not be checked and are left out. The note says
// who published them, as the blog article does (ref video-sales-figures).
const FIGURES = [
  {
    step: trKey('Plus de temps sur votre site'),
    figure: trKey('6 min 30'),
    body: trKey('passées sur le site d’un garage quand ses voitures ont une vidéo, contre 4 min 30 sans.'),
    source: trKey('LESA et Vistadash, 100 concessions, 2021'),
    href: 'https://www.autodealertodaymagazine.com/news/nationwide-study-walk-around-videos-increase-engagement-nearly-50',
  },
  {
    step: trKey('Plus de demandes'),
    figure: trKey('jusqu’à +19 %'),
    body: trKey('de demandes par annonce vue avec une vidéo, chez un concessionnaire pilote, à annonces comparables.'),
    source: trKey('carsales, Australie'),
    href: 'https://business.carsales.com.au/archive/video-listings-on-carsales-improve-conversion/',
  },
  {
    step: trKey('Plus de rendez-vous'),
    figure: trKey('26,9 %'),
    body: trKey('des contacts qui reçoivent une vidéo prennent rendez-vous, contre 20,6 % sans.'),
    source: trKey('Cox Automotive, 2026'),
    href: 'https://www.autoremarketing.com/ar/technology/cox-automotive-dealers-seeing-double-digit-jumps-in-appointment-sold-rates-with-vinsolutions-video/',
  },
]

export async function VisibilitySells() {
  const tr = await getTr()
  // The blog article on these figures, in the visitor's language when it exists there.
  const article = getAllArticles(tr.locale).find(a => a.frontmatter.ref === 'video-sales-figures')
  return (
    <section id="visibilite" aria-labelledby="visibilite-title" className="on-ink bg-as-night text-as-cream">
      <div className="page-container py-14 md:py-16">
        <h2 id="visibilite-title" className={cn(H2_HOME, 'max-w-[13em]')}>{fr(tr('Une voiture qu’on voit est une voiture qu’on vient essayer.'))}</h2>
        <p className="mt-6 max-w-[38em] text-base text-as-cream/85 md:text-xl">
          {fr(tr('Une vente commence quand un acheteur remarque la voiture, la regarde, puis vous contacte. Des photos soignées et une vidéo agissent à chacune de ces étapes, et les gains s’ajoutent d’une étape à l’autre.'))}
        </p>
        <ol className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-3">
          {FIGURES.map((f, i) => (
            <li key={f.step} className="border-t-2 border-as-action pt-5">
              <h3 className={cn(H3, 'text-as-cream')}><span className="text-as-sand">{i + 1}</span> {tr(f.step)}</h3>
              <p className="mt-4 font-display text-[56px] font-extrabold leading-none tabular-nums md:text-[72px]">{keep(fr(tr(f.figure)))}</p>
              <p className="mt-3 max-w-[22em] text-lg leading-snug text-as-cream/75">{keep(fr(tr(f.body)))}</p>
              <p className="mt-3 text-sm">
                <a href={f.href} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {tr(f.source)}<span className="sr-only"> {tr('(nouvel onglet)')}</span>
                </a>
              </p>
            </li>
          ))}
        </ol>
        <p className={cn(NOTE, 'mt-10 max-w-[44em] text-as-cream/80')}>
          {fr(tr('Des études américaines et australiennes, publiées par des acteurs de la vidéo et des annonces : elles montrent une tendance, pas une promesse. Le plus sûr reste de comparer vos propres annonces.'))}
          {article && (
            <>
              {' '}
              <a href={articlePath(article)} className={LINK}>{tr('Lire les chiffres en détail')}</a>
            </>
          )}
        </p>
        {/* The hook: the time it takes is what keeps most cars off the networks. */}
        <p className="mt-10 max-w-[34em] font-display text-[28px] font-extrabold leading-[1.05] text-balance md:text-[36px]">
          {fr(tr('Avec VirtuAuto, une voiture se publie en quelques minutes : tout votre parc peut se montrer, pas seulement quelques voitures.'))}
        </p>
      </div>
    </section>
  )
}

/** A figure never breaks from its unit: "19 %", "20,6 %", "4 min 30" stay on one line. */
const keep = (s: string) => s.replace(/(\d) (?=%|min\b|Min\.)/g, '$1\u00A0').replace(/\b(min|Min\.) (?=\d)/g, '$1\u00A0')

/** A link on the dark room: sand, as the room's other accents. */
const LINK = 'font-semibold text-as-sand underline decoration-as-sand/40 underline-offset-4 hover:decoration-as-sand'
