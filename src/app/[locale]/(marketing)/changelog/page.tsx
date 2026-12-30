import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { trKey } from '@/i18n/tr-core'
import { withNodes } from '@/i18n/tr-nodes'
import { editionMetadata, editionTr, type EditionParams } from '@/lib/edition-page.server'
import { PageIntro } from '@/components/site/PageIntro'

// In French, and in German for the German edition (GERMAN_PATHS).
const TITLE = trKey('Nouveautés')
const DESCRIPTION = trKey("Les dernières évolutions de VirtuAuto : photos guidées, vidéo de présentation avec voix, nouveaux décors, votre fond et votre logo.")

export function generateMetadata({ params }: { params: EditionParams }): Promise<Metadata> {
  return editionMetadata(params, '/changelog', { title: TITLE, description: DESCRIPTION })
}

// What changed for the people who use VirtuAuto, newest first (internal work is left out).
const ENTRIES = [
  {
    date: '2026-12-28',
    title: trKey('La vidéo de présentation devient un reportage'),
    items: [
      trKey('Jusqu’à 10 images de la même voiture : l’extérieur dans un seul décor, l’intérieur et le coffre tels que vous les avez photographiés. Elles passent dans l’ordre d’un essai, du 3/4 avant à l’habitacle.'),
      trKey('Une phrase par image, sur ce qu’elle montre, dite par une voix de reportage. L’image change quand la phrase se termine. La vidéo dure de 20 à 35 secondes et se termine sur votre logo.'),
      trKey('En option, la motorisation, le kilométrage et les points forts de la voiture : les chiffres suivent la motorisation indiquée, et la voix ne dit du kilométrage et des points forts que ce que vous avez écrit.'),
      trKey('Le scénario se relit image par image : changez l’ordre, retirez une image ou réécrivez sa phrase, sur ordinateur comme sur téléphone.'),
      trKey('Dans l’éditeur, « Garder pour la vidéo » enregistre vos photos de l’intérieur telles quelles, sans crédit.'),
    ],
  },
  {
    date: '2026-12-27',
    title: trKey('Photos guidées, dehors et dedans'),
    items: [
      trKey('Depuis votre téléphone, 7 angles autour de la voiture : un gabarit à l’écran, un plan pour savoir où vous tenir, et un message si le téléphone est trop haut, trop bas ou penché.'),
      trKey('7 vues de l’intérieur, du cockpit au coffre. En option, le décor choisi remplace ce qu’on voit par les vitres.'),
    ],
  },
  {
    date: '2026-12-26',
    title: trKey('Vidéo de présentation'),
    items: [
      trKey('Vos rendus d’une même voiture deviennent une vidéo de 15 à 25 secondes : un travelling lent qui passe d’un angle à l’autre en fondu, en format vertical, carré ou paysage.'),
      trKey('Une musique libre de droits l’accompagne ; vous pouvez la retirer pour mettre la vôtre.'),
      trKey('En option, un texte présente le véhicule à l’écran : choisissez la marque, le modèle et l’année, puis corrigez le texte proposé. Une voix le lit au-dessus de la musique.'),
    ],
  },
  {
    date: '2026-12-13',
    title: trKey('Un site plus clair'),
    items: [
      trKey("Nouveau site : des exemples à comparer d'un geste, les tarifs détaillés et les réponses aux questions fréquentes."),
      trKey('Pages plus rapides et plus lisibles sur téléphone.'),
    ],
  },
  {
    date: '2026-12-07',
    title: trKey('Confort sur mobile'),
    items: [
      trKey('Le bouton Générer reste visible dans l’éditeur, les champs ne zooment plus sur iPhone, les boutons sont plus faciles à toucher.'),
      trKey('Bandeau de cookies plus compact.'),
    ],
  },
  {
    date: '2026-11-24',
    title: trKey('Décors haut de gamme et rendus en haute définition'),
    items: [
      trKey('Quatre nouveaux décors : showroom lumière, studio noir, studio blanc et showroom du soir.'),
      trKey('Rendus en haute définition, et jusqu’à cinq photos traitées d’un coup, dans le même décor.'),
    ],
  },
  {
    date: '2026-11-23',
    title: trKey('Votre fond et votre logo'),
    items: [
      trKey('Importez une photo de votre showroom : elle devient votre décor, mémorisé pour les fois suivantes.'),
      trKey('Votre logo, enregistré dans le kit de marque, est posé tel quel sur vos rendus, dans le coin de votre choix.'),
    ],
  },
  {
    date: '2026-11-21',
    title: trKey('Fiabilité des rendus'),
    items: [
      trKey('Une photo sans véhicule est refusée avant tout débit de crédit.'),
      trKey('Le cadrage de votre photo est conservé, les erreurs sont expliquées en clair et le crédit d’un rendu qui échoue est toujours rendu.'),
      trKey('Bibliothèque : plusieurs rendus téléchargés en un seul fichier zip.'),
      trKey('Abonnement : résiliation depuis votre espace.'),
    ],
  },
  {
    date: '2026-07-25',
    title: trKey('Kit marketing vidéo'),
    items: [trKey('Transformez un rendu en courte vidéo prête à publier, au format Reel, Story, paysage ou carré.')],
  },
  {
    date: '2026-07-17',
    title: trKey('Sécurité du compte'),
    items: [trKey("Confirmation de l'adresse email et réinitialisation du mot de passe en cas d'oubli.")],
  },
]

function formatDate(iso: string, intl: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(intl, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export default async function ChangelogPage({ params }: { params: EditionParams }) {
  setRequestLocale((await params).locale)
  const tr = await editionTr(params)
  return (
    <PageIntro title={tr('Les nouveautés de VirtuAuto.')} lead={tr("Ce qui a changé dans l'outil, des plus récentes aux plus anciennes.")}>
      <ol className="mt-12 flex max-w-3xl flex-col gap-10 border-l border-as-line pb-8 pl-6 sm:pl-8">
        {ENTRIES.map(e => (
          <li key={e.date} className="relative">
            <span aria-hidden="true" className="absolute -left-[1.84rem] top-1.5 h-3 w-3 rounded-full bg-as-action ring-4 ring-white sm:-left-[2.34rem]" />
            <time dateTime={e.date} className="text-sm text-as-muted">{formatDate(e.date, tr.intl)}</time>
            <h2 className="font-display mt-1 text-2xl font-extrabold text-ink">{tr(e.title)}</h2>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 leading-relaxed text-as-ink marker:text-as-amber">
              {e.items.map(item => <li key={item}>{tr(item)}</li>)}
            </ul>
          </li>
        ))}
      </ol>
      <p className="pb-8 text-as-muted">
        {withNodes(tr("Une idée pour l'outil ? {0}."), [<Link key="contact" href="/contact" className="font-semibold text-as-amber underline underline-offset-4">{tr('Dites-le-nous')}</Link>])}
      </p>
    </PageIntro>
  )
}
