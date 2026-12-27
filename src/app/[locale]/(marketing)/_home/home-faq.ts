import type { FaqItem } from '@/components/site/Faq'
import type { Tr } from '@/i18n/tr-core'

// The objections a dealer raises before trying, answered with what the product really does
// (credits and costs read from PricingConfig and AiFeature by the page).
export function homeFaq({ freeCredits, renderCost, retouchCost, presentationCost, presentationTextCost }: { freeCredits: number; renderCost: number; retouchCost: number; presentationCost: number | null; presentationTextCost: number | null }, tr: Tr): FaqItem[] {
  const credits = (n: number) => tr('{0} crédit{1}', [n, n > 1 ? 's' : ''])
  return [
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
      q: tr('Puis-je utiliser mon propre fond et mon logo ?'),
      a: tr("Oui. Dans l'éditeur, choisissez « Votre propre fond » et importez une photo de votre showroom ou de votre atelier : elle reste mémorisée. Votre logo, ajouté une fois dans le kit de marque, peut être posé sur chaque rendu, dans le coin de votre choix."),
    },
    {
      q: tr('Puis-je publier les rendus dans mes annonces ?'),
      a: tr('Oui. Les rendus se téléchargent en haute définition et s’utilisent librement dans vos annonces, sur votre site et sur vos réseaux sociaux.'),
    },
    ...(presentationCost != null && presentationTextCost != null ? [{
      q: tr('D’où viennent les informations lues dans la vidéo ?'),
      a: tr('De vous et de l’IA. Vous indiquez le véhicule, sa motorisation, son kilométrage et ses points forts ; l’IA complète avec ce qu’elle sait du modèle et rédige le commentaire. Elle peut se tromper : relisez-le et corrigez-le avant de créer la vidéo ({0} avec la voix off).', [credits(presentationCost + presentationTextCost)]),
    }] : []),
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
      a: tr("Oui : l'offre Découverte donne {0} chaque mois, sans carte bancaire. Le premier rendu se fait dès l'inscription ; les suivants après la confirmation de votre adresse email.", [credits(freeCredits)]),
    },
    {
      q: tr('Puis-je arrêter quand je veux ?'),
      a: tr("Oui. Les abonnements sont sans engagement : vous les résiliez depuis votre espace, et ils s'arrêtent à la fin de la période déjà payée."),
    },
  ]
}
