import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'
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
// of every car in every background live here (#exemples, linked from the home).
export const revalidate = 60

const TITLE = 'Fonctionnalités'
const DESCRIPTION =
  "Rendu de showroom à partir d'une photo de parc, photos guidées, votre fond et votre logo, retouche en une phrase, vidéo avec voix : tout ce que fait VirtuAuto pour vos annonces."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/features` },
  openGraph: { title: `${TITLE} | VirtuAuto`, description: DESCRIPTION, url: `${SITE_URL}/features`, type: 'website', images: [{ url: '/features/generation.webp' }] },
}

const SECTIONS = [
  { id: 'rendu', label: 'Le rendu' },
  { id: 'photos-guidees', label: 'Les photos guidées' },
  { id: 'exemples', label: 'Les exemples' },
  { id: 'votre-fond', label: 'Votre fond et votre logo' },
  { id: 'retouche', label: 'La retouche' },
  { id: 'video', label: 'La vidéo avec voix', video: 'presentation' },
  { id: 'reseaux', label: 'Les vidéos courtes', video: 'marketing' },
  { id: 'lot', label: 'Les lots' },
]

export default async function FeaturesPage() {
  const { renderCost, retouchCost, videoCost, presentationCost, presentationTextCost, freeCredits } = await getPublicPricing()
  const freeRenders = Math.floor(freeCredits / renderCost)

  return (
    <>
      <PageIntro
        title="Une photo de parc. Une annonce de concession."
        lead="Tout ce que fait VirtuAuto pour vos annonces, montré sur de vrais rendus."
      >
        <nav aria-label="Sur cette page" className="mt-8 flex flex-wrap gap-2">
          {SECTIONS.filter(s => !s.video || (s.video === 'marketing' ? videoCost : presentationCost) != null).map(s => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="inline-flex min-h-11 items-center rounded-card border border-as-ink/20 px-3.5 text-sm font-medium text-as-ink transition-colors hover:border-as-ink"
            >
              {s.label}
            </a>
          ))}
        </nav>
      </PageIntro>

      <Band className="pt-0 sm:pt-0">
        <div className="flex flex-col gap-20 sm:gap-24">
          <Row
            level="h2"
            id="rendu"
            title="Le décor change, la voiture reste."
            body="Importez la photo prise sur le parc, choisissez un décor : VirtuAuto remplace l'arrière-plan en moins d'une minute, avec les ombres et les reflets du nouveau lieu. La carrosserie, les jantes, les vitres et la plaque restent ceux de la photo."
            points={[
              `Quatre décors : ${DECORS.map(d => d.name.toLowerCase()).join(', ')}`,
              'Le cadrage de votre photo est conservé',
              `${renderCost} crédit${renderCost > 1 ? 's' : ''} par rendu, rendu automatiquement si la génération échoue`,
            ]}
            caption="À gauche, la photo de départ (un exemple généré, pris comme un garagiste le ferait). À droite, le vrai rendu VirtuAuto de cette photo, en haute définition."
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/features/generation.webp"
              alt="Un coupé gris : à gauche la photo prise sur un parc, à droite le rendu VirtuAuto dans le showroom du soir"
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
          title="Le parc ne fait pas vendre la voiture."
          lead="Sur une annonce, l'acheteur se fait une idée en une seconde. Trois défauts reviennent sur les photos prises sur le parc : le décor les efface tous."
        />
        <ProblemPairs />
      </Band>

      <Band id="exemples" tone="showroom" labelledBy="exemples-title">
        <SectionHeading
          id="exemples-title"
          tone="dark"
          title="Essayez sur nos exemples."
          lead="Quatre voitures, quatre décors. Choisissez, puis faites glisser le curseur pour comparer avec la photo d'origine."
        />
        <Showcase note={EXAMPLES_NOTE} />
      </Band>

      <Band labelledBy="fonctions-title">
        <SectionHeading id="fonctions-title" title="Plus qu'un changement de fond." lead="Ce qu'il faut pour des annonces homogènes, à votre marque, et prêtes pour vos réseaux." />
        <Features retouchCost={retouchCost} videoCost={videoCost} level="h3" />
      </Band>

      {presentationCost != null && <PresentationVideo videoCost={presentationCost} textCost={presentationTextCost} />}

      <Band id="lot" tone="atelier" labelledBy="lot-title">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <SectionHeading
            id="lot-title"
            title="Toute l'annonce d'un coup, un seul fichier."
            lead="Glissez toutes les vues d'un véhicule, jusqu'à vingt photos. Elles sont rendues dans le même décor, quatre à la fois, en quelques minutes. Téléchargez ensuite tout le lot en un fichier zip."
          />
          <BatchGrid />
        </div>
      </Band>

      <CtaBand
        title="Votre voiture ne change pas. Son décor, si."
        body={`${freeRenders} rendus offerts chaque mois, sans carte bancaire.`}
        location="features_final"
      />
    </>
  )
}
