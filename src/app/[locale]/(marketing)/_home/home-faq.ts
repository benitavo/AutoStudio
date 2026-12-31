import type { FaqItem } from '@/components/site/Faq'
import type { Tr } from '@/i18n/tr-core'

// The objections a dealer raises before trying, answered with what the product really does
// (credits and costs read from PricingConfig and AiFeature by the page).
export function homeFaq({ freeCredits, renderCost, retouchCost, presentationCost, presentationTextCost, videoNeedsPaidCredits }: { freeCredits: number; renderCost: number; retouchCost: number; presentationCost: number | null; presentationTextCost: number | null; videoNeedsPaidCredits: boolean }, tr: Tr): FaqItem[] {
  const credits = (n: number) => tr('{0} crédit{1}', [n, n > 1 ? 's' : ''])
  return [
    // The home's argument first: the honest answer to "does it sell more", with the one sourced
    // figure also shown in VisibilitySells, then the time it takes (render times as below; the
    // video's "une à deux minutes" as Mon parc says it).
    {
      q: tr('La vidéo fait-elle vraiment vendre plus de voitures ?'),
      a: tr('Aucune étude ne permet de promettre un chiffre de ventes, et nous ne le faisons pas. Celles qui existent vont dans le même sens : chez Cox Automotive, 26,9 % des contacts qui reçoivent une vidéo prennent rendez-vous, contre 20,6 % sans. Le plus sûr est de faire le test sur votre stock : publiez une partie de vos voitures avec une vidéo et comparez les demandes.'),
    },
    ...(presentationCost != null ? [{
      q: tr('Combien de temps faut-il pour publier une voiture ?'),
      a: tr('Les photos prennent en général moins d’une minute chacune, quatre à la fois. Depuis la fiche de la voiture, un seul bouton écrit l’annonce et le post, puis crée la vidéo en une à deux minutes. Il vous reste à relire et à publier.'),
    }] : []),
    {
      q: tr('La voiture est-elle modifiée ?'),
      a: tr("Elle ne doit pas l'être : seul l'arrière-plan est remplacé, et l'IA a pour consigne de garder à l'identique la carrosserie, la peinture, les jantes, les vitres et la plaque. Comme pour toute photo d'annonce, relisez le rendu avant de le publier : si un détail a bougé, relancez le rendu ou corrigez-le avec la retouche."),
    },
    {
      q: tr('Combien de temps prend un rendu ?'),
      a: tr("En général moins d'une minute par photo. Les photos d'un lot sont traitées quatre par quatre en parallèle : comptez environ cinq minutes pour vingt photos."),
    },
    {
      q: tr('Quelle photo faut-il prendre ?'),
      a: tr("Une photo de smartphone récent suffit. Photographiez de jour, de trois quarts avant, avec la voiture entière dans le cadre. Les formats JPG, PNG et HEIC d'iPhone sont acceptés."),
    },
    {
      q: tr('Comment fonctionnent les photos guidées ?'),
      a: tr('Sur votre téléphone, ouvrez « Créer » puis « Les prendre avec le gabarit », et choisissez l’extérieur, l’intérieur ou les deux. Pour chaque vue, un gabarit s’affiche sur l’image de l’appareil photo. Quand le téléphone donne son inclinaison, un message dit s’il est trop haut, trop bas ou penché. Vous pouvez passer une vue ou la reprendre.'),
    },
    ...(presentationCost != null && presentationTextCost != null ? [{
      q: tr('La vidéo peut-elle présenter les caractéristiques du véhicule ?'),
      a: tr('Oui, en option. Vous indiquez la marque, le modèle et l’année, et si vous voulez la motorisation, le kilométrage et les points forts de la voiture. VirtuAuto écrit une phrase par image, sur ce qu’elle montre, et une voix la dit pendant que l’image est à l’écran. Les chiffres suivent la motorisation indiquée, ou toute la gamme si vous n’en donnez pas : relisez et corrigez chaque phrase avant de créer la vidéo.'),
    }] : []),
    {
      q: tr('Puis-je utiliser mon propre fond et mon logo ?'),
      a: tr("Oui. Dans « Créer », choisissez « Votre propre fond » et importez une photo de votre showroom ou de votre atelier : elle reste mémorisée. Votre logo, ajouté une fois dans le kit de marque, va sur le mur du décor, ou tel quel dans un coin de l'image."),
    },
    {
      q: tr('Puis-je publier les rendus dans mes annonces ?'),
      a: tr('Oui. Les rendus se téléchargent en haute définition et s’utilisent librement dans vos annonces, sur votre site et sur vos réseaux sociaux.'),
    },
    {
      q: tr('Dois-je le dire à l’acheteur ?'),
      a: tr('Oui, nous le conseillons. Ajoutez à l’annonce : « Décor généré par IA. Véhicule réel. » Gardez aussi des photos réelles de l’intérieur et des défauts, et n’effacez jamais une rayure ou une bosse.'),
    },
    {
      q: tr('Que deviennent mes photos ?'),
      a: tr("Elles servent uniquement à produire vos rendus. VirtuAuto ne revendique aucun droit sur elles et ne les utilise jamais pour entraîner une IA. Un rendu jamais téléchargé est effacé au bout de 30 jours : téléchargez ceux que vous gardez."),
    },
    {
      q: tr('Et si un rendu est raté ?'),
      a: tr('Si la génération échoue, le crédit vous est rendu automatiquement. Si le résultat ne vous plaît pas, relancez-le ({0}) ou corrigez-le en une phrase avec la retouche ({1}).', [credits(renderCost), credits(retouchCost)]),
    },
    {
      q: tr("L'essai gratuit, c'est vraiment gratuit ?"),
      a: tr("Oui : l'offre Découverte donne {0} une seule fois, à l’inscription, sans carte bancaire. Le premier rendu se fait dès l'inscription ; les suivants après la confirmation de votre adresse email.", [credits(freeCredits)])
        + (videoNeedsPaidCredits ? ` ${tr('Une vidéo de présentation coûte {0} : il faut un pack ou un forfait.', [credits(presentationCost!)])}`
          : presentationCost != null ? ` ${tr('De quoi faire quelques rendus et essayer la vidéo de présentation ({0}).', [credits(presentationCost)])}` : ''),
    },
    {
      q: tr('Puis-je arrêter quand je veux ?'),
      a: tr("Oui. Les abonnements sont sans engagement : vous les résiliez depuis votre espace, et ils s'arrêtent à la fin de la période déjà payée."),
    },
  ]
}
