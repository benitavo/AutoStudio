import type { Metadata } from 'next'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { asLocale, editionAlternates, OG_LOCALE } from '@/lib/content-seo'
import { getPublicPricing } from '@/lib/public-pricing'
import { DECORS, EXAMPLES_NOTE } from '@/lib/showcase'
import { PageIntro } from '@/components/site/PageIntro'
import { Band, SectionHeading } from '@/components/site/Section'
import { CtaBand } from '@/components/site/CtaBand'
import { Features, Row } from '../_home/Features'
import { BatchGrid } from '../_home/BatchGrid'
import { GuidedPhotos } from '../_home/GuidedPhotos'
import { PresentationVideo } from '../_home/PresentationVideo'
import { ProblemPairs } from '../_home/ProblemPairs'
import { Showcase } from '../_home/Showcase'

// What VirtuAuto does, feature by feature, each shown on a real output of the editor; the
// captions say what is real and what was made for the demonstration. Costs come from AiFeature.
// Since the home of 14/12/2026 shows two examples only, the faults of a lot photo and the gallery
// of every car in every background live here (#exemples, linked from the home). French, and German
// for the German edition (GERMAN_PATHS).
export const revalidate = 60

type Params = Promise<{ locale: string }>

const TITLE = trKey('Fonctionnalités')
const DESCRIPTION = trKey(
  "Rendu de showroom à partir d'une photo de parc, photos guidées, votre fond et votre logo, retouche en une phrase, vidéo avec voix : tout ce que fait VirtuAuto pour vos annonces.")

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  const tr = await getTr(locale)
  const alternates = editionAlternates('/features', locale)
  return {
    title: tr(TITLE),
    description: tr(DESCRIPTION),
    alternates,
    openGraph: { title: `${tr(TITLE)} | VirtuAuto`, description: tr(DESCRIPTION), url: alternates.canonical as string, type: 'website', locale: OG_LOCALE[locale], images: [{ url: '/features/generation.webp' }] },
  }
}

const SECTIONS = [
  { id: 'rendu', label: trKey('Le rendu') },
  { id: 'photos-guidees', label: trKey('Les photos guidées') },
  { id: 'exemples', label: trKey('Les exemples') },
  { id: 'votre-fond', label: trKey('Votre fond et votre logo') },
  { id: 'retouche', label: trKey('La retouche') },
  { id: 'video', label: trKey('La vidéo avec voix'), video: 'presentation' },
  { id: 'reseaux', label: trKey('Les vidéos courtes'), video: 'marketing' },
  { id: 'lot', label: trKey('Les lots') },
]

export default async function FeaturesPage({ params }: { params: Params }) {
  const tr = await getTr(asLocale((await params).locale))
  const { renderCost, retouchCost, videoCost, presentationCost, presentationTextCost, freeCredits } = await getPublicPricing()
  const freeRenders = Math.floor(freeCredits / renderCost)
  // French writes the decors' names in lower case in a sentence; German keeps its nouns' capitals.
  const decorNames = DECORS.map(d => (tr.locale === 'fr' ? d.name.toLowerCase() : tr(d.name))).join(', ')

  return (
    <>
      <PageIntro
        title={tr('Une photo de parc. Une annonce de concession.')}
        lead={tr('Tout ce que fait VirtuAuto pour vos annonces, montré sur de vrais rendus.')}
      >
        <nav aria-label={tr('Sur cette page')} className="mt-8 flex flex-wrap gap-2">
          {SECTIONS.filter(s => !s.video || (s.video === 'marketing' ? videoCost : presentationCost) != null).map(s => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="inline-flex min-h-11 items-center rounded-card border border-as-ink/20 px-3.5 text-sm font-medium text-as-ink transition-colors hover:border-as-ink"
            >
              {tr(s.label)}
            </a>
          ))}
        </nav>
      </PageIntro>

      <Band className="pt-0 sm:pt-0">
        <div className="flex flex-col gap-20 sm:gap-24">
          <Row
            level="h2"
            id="rendu"
            title={tr('Le décor change, la voiture reste.')}
            body={tr("Importez la photo prise sur le parc, choisissez un décor : VirtuAuto remplace l'arrière-plan en moins d'une minute, avec les ombres et les reflets du nouveau lieu. La carrosserie, les jantes, les vitres et la plaque restent ceux de la photo.")}
            points={[
              tr('Quatre décors : {0}', [decorNames]),
              tr('Le cadrage de votre photo est conservé'),
              tr('{0} crédit{1} par rendu, rendu automatiquement si la génération échoue', [renderCost, renderCost > 1 ? 's' : '']),
            ]}
            caption={tr('À gauche, la photo de départ (un exemple généré, pris comme un garagiste le ferait). À droite, le vrai rendu VirtuAuto de cette photo, en haute définition.')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/features/generation.webp"
              alt={tr('Un coupé gris : à gauche la photo prise sur un parc, à droite le rendu VirtuAuto dans le showroom du soir')}
              width={1600}
              height={1200}
              decoding="async"
              className="block aspect-[4/3] w-full rounded-img object-cover"
            />
          </Row>
        </div>
      </Band>

      <GuidedPhotos />

      <Band id="problemes" labelledBy="problemes-title">
        <SectionHeading
          id="problemes-title"
          title={tr('Le parc ne fait pas vendre la voiture.')}
          lead={tr("Sur une annonce, l'acheteur se fait une idée en une seconde. Trois défauts reviennent sur les photos prises sur le parc : le décor les efface tous.")}
        />
        <ProblemPairs />
      </Band>

      <Band id="exemples" tone="showroom" labelledBy="exemples-title">
        <SectionHeading
          id="exemples-title"
          tone="dark"
          title={tr('Essayez sur nos exemples.')}
          lead={tr("Quatre voitures, quatre décors. Choisissez, puis faites glisser le curseur pour comparer avec la photo d'origine.")}
        />
        <Showcase note={EXAMPLES_NOTE} />
      </Band>

      <Band labelledBy="fonctions-title">
        <SectionHeading id="fonctions-title" title={tr("Plus qu'un changement de fond.")} lead={tr("Ce qu'il faut pour des annonces homogènes, à votre marque, et prêtes pour vos réseaux.")} />
        <Features retouchCost={retouchCost} videoCost={videoCost} level="h3" />
      </Band>

      {presentationCost != null && <PresentationVideo videoCost={presentationCost} textCost={presentationTextCost} />}

      <Band id="lot" tone="atelier" labelledBy="lot-title">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <SectionHeading
            id="lot-title"
            title={tr("Toute l'annonce d'un coup, un seul fichier.")}
            lead={tr("Glissez toutes les vues d'un véhicule, jusqu'à vingt photos. Elles sont rendues dans le même décor, quatre à la fois, en quelques minutes. Téléchargez ensuite tout le lot en un fichier zip.")}
          />
          <BatchGrid />
        </div>
      </Band>

      <CtaBand
        title={tr('Votre voiture ne change pas. Son décor, si.')}
        body={tr('{0} rendus offerts chaque mois, sans carte bancaire.', [freeRenders])}
        location="features_final"
      />
    </>
  )
}
