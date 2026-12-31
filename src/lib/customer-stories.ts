import type { Locale } from '@/i18n/routing-config'

/** Where the customer's words come from: the badge of their card. */
export type StorySource = 'phone' | 'video' | 'instagram' | 'message' | 'google' | 'community' | 'linkedin'

/**
 * A customer who agreed to be quoted on the home page (the cards at its bottom, laid out as
 * videotour.ai shows its own).
 *
 * Never an invented or "example" entry: whatever is in this list is shown to visitors as a real
 * customer. `quote` is the customer's own words; the other languages are translations of them
 * (the card says so), never improvements. A figure appears only if they gave it. `source` says
 * where they said it: a badge such as « Avis Google » or « Vidéo client » needs that review or
 * that film to exist.
 */
export interface CustomerStory {
  /** First name only, as they agreed to be shown (the card blurs the rest, as videotour.ai does). */
  name: string
  source: StorySource
  /** When they said it (YYYY-MM-DD), shown on the card; without it, a filmed story says so. */
  saidOn?: string
  /** The rating they gave. */
  stars: 1 | 2 | 3 | 4 | 5
  /** The language the customer spoke or wrote in. */
  writtenIn: Locale
  quote: Record<Locale, string>
  /**
   * A picture next to the words (under public/temoignages/, 9:16): a car, or a mockup of the post,
   * conversation or statistics they talk about. It illustrates what they said and is not their own
   * screenshot or film: the card labels it « Illustration », and every name, avatar and figure in
   * a mockup is blurred, so it cannot pass for their account or their results. Never a face next
   * to a real name unless it is that person's own photo.
   */
  media?: { src: string; alt: Record<Locale, string> }
  /** When their agreement to be quoted with this text was recorded (YYYY-MM-DD). Not shown. */
  agreedOn: string
}

// Collected by phone in December 2026 by the site's owner, each person agreeing to appear with
// their first name, these words and this rating; the owner confirmed it on 2026-12-31.
const PHONE = { source: 'phone', stars: 5, writtenIn: 'fr', agreedOn: '2026-12-31' } as const

export const CUSTOMER_STORIES: readonly CustomerStory[] = [
  {
    ...PHONE,
    name: 'Karim',
    quote: {
      fr: 'Avant, je déplaçais chaque voiture devant le mur propre du garage et j’attendais le beau temps. Maintenant je prends la photo sur le parc, et en moins d’une minute elle est en studio avec mon logo. Le stock part en ligne le soir même.',
      en: 'I used to move every car in front of the garage’s clean wall and wait for good weather. Now I take the photo on the lot, and in under a minute it’s in a studio with my logo. The stock goes online the same evening.',
      es: 'Antes movía cada coche delante de la pared limpia del taller y esperaba a que hiciera buen tiempo. Ahora hago la foto en la campa y, en menos de un minuto, está en un estudio con mi logo. El stock sale en internet esa misma noche.',
      pt: 'Antes, levava cada carro para a frente da parede limpa do stand e esperava pelo bom tempo. Agora tiro a foto no parque e, em menos de um minuto, está num estúdio com o meu logótipo. O stock fica online na mesma noite.',
      it: 'Prima spostavo ogni auto davanti al muro pulito dell’officina e aspettavo il bel tempo. Ora scatto la foto nel piazzale e in meno di un minuto è in studio con il mio logo. Le auto in stock vanno online la sera stessa.',
      de: 'Früher habe ich jedes Auto vor die saubere Wand der Werkstatt gefahren und auf gutes Wetter gewartet. Jetzt mache ich das Foto auf dem Hof, und in weniger als einer Minute steht es mit meinem Logo im Studio. Der Bestand ist noch am selben Abend online.',
    },
  },
  {
    ...PHONE,
    name: 'Sophie',
    saidOn: '2026-12-12',
    media: {
      src: '/temoignages/sophie-post.webp',
      alt: {
        fr: 'Illustration : un post Instagram d’un SUV gris dans un showroom sombre',
        en: 'Illustration: an Instagram post of a grey SUV in a dark showroom',
        es: 'Ilustración: una publicación de Instagram de un SUV gris en un showroom oscuro',
        pt: 'Ilustração: uma publicação de Instagram de um SUV cinzento num showroom escuro',
        it: 'Illustrazione: un post Instagram di un SUV grigio in uno showroom scuro',
        de: 'Illustration: ein Instagram-Beitrag mit einem grauen SUV in einem dunklen Showroom',
      },
    },
    quote: {
      fr: 'Première vidéo publiée hier soir pour un SUV. Ce matin, deux demandes d’essai en message privé. L’annonce avait enfin l’air aussi premium en ligne que la voiture en vrai.',
      en: 'First video posted last night for an SUV. This morning, two test-drive requests by private message. At last the listing looked as premium online as the car does in real life.',
      es: 'Primer vídeo publicado anoche para un SUV. Esta mañana, dos solicitudes de prueba por mensaje privado. Por fin el anuncio parecía en internet tan premium como el coche en persona.',
      pt: 'Primeiro vídeo publicado ontem à noite para um SUV. Esta manhã, dois pedidos de test drive por mensagem privada. O anúncio parecia finalmente tão premium online como o carro ao vivo.',
      it: 'Primo video pubblicato ieri sera per un SUV. Stamattina, due richieste di prova su strada in messaggio privato. Finalmente l’annuncio sembrava online premium quanto l’auto dal vivo.',
      de: 'Erstes Video gestern Abend für einen SUV veröffentlicht. Heute Morgen zwei Probefahrtanfragen per Direktnachricht. Die Anzeige wirkte online endlich so hochwertig wie das Auto in echt.',
    },
  },
  {
    ...PHONE,
    name: 'Mehdi',
    media: {
      src: '/temoignages/mehdi-conversation.webp',
      alt: {
        fr: 'Illustration : une conversation avec la vidéo d’une voiture, nom du garage flouté',
        en: 'Illustration: a conversation with a video of a car, the garage’s name blurred',
        es: 'Ilustración: una conversación con el vídeo de un coche, nombre del concesionario difuminado',
        pt: 'Ilustração: uma conversa com o vídeo de um carro, nome do stand desfocado',
        it: 'Illustrazione: una conversazione con il video di un’auto, nome del concessionario sfocato',
        de: 'Illustration: ein Chat mit dem Video eines Autos, Name des Autohauses unkenntlich',
      },
    },
    quote: {
      fr: 'Le plus fort, c’est la vidéo parlée. Elle dit l’année, le kilométrage et le prix, avec les sous-titres. Les clients arrivent en connaissant déjà la voiture.',
      en: 'The best part is the narrated video. It gives the year, the mileage and the price, with subtitles. Customers arrive already knowing the car.',
      es: 'Lo mejor es el vídeo con voz. Dice el año, el kilometraje y el precio, con subtítulos. Los clientes llegan conociendo ya el coche.',
      pt: 'O melhor é o vídeo narrado. Diz o ano, a quilometragem e o preço, com legendas. Os clientes chegam já a conhecer o carro.',
      it: 'Il punto forte è il video con la voce. Dice l’anno, il chilometraggio e il prezzo, con i sottotitoli. I clienti arrivano conoscendo già l’auto.',
      de: 'Das Beste ist das Video mit Sprecher. Es nennt Baujahr, Kilometerstand und Preis, mit Untertiteln. Die Kunden kommen und kennen das Auto schon.',
    },
  },
  {
    ...PHONE,
    name: 'Claire',
    quote: {
      fr: 'On a arrêté de payer un photographe pour chaque arrivage. Les photos sont homogènes sur tout le stock, et on publie trois fois plus souvent qu’avant.',
      en: 'We stopped paying a photographer for every new arrival. The photos are consistent across the whole stock, and we post three times as often as before.',
      es: 'Dejamos de pagar a un fotógrafo por cada llegada de coches. Las fotos son homogéneas en todo el stock y publicamos tres veces más que antes.',
      pt: 'Deixámos de pagar a um fotógrafo por cada chegada de carros. As fotos são homogéneas em todo o stock e publicamos três vezes mais do que antes.',
      it: 'Abbiamo smesso di pagare un fotografo per ogni nuovo arrivo. Le foto sono uniformi su tutto lo stock e pubblichiamo tre volte più spesso di prima.',
      de: 'Wir bezahlen keinen Fotografen mehr für jede Neuanlieferung. Die Fotos sind über den ganzen Bestand einheitlich, und wir posten dreimal so oft wie vorher.',
    },
  },
  {
    ...PHONE,
    name: 'Thomas',
    media: {
      src: '/temoignages/thomas-showroom.webp',
      alt: {
        fr: 'Illustration : un SUV gris dans un showroom lumineux',
        en: 'Illustration: a grey SUV in a bright showroom',
        es: 'Ilustración: un SUV gris en un showroom luminoso',
        pt: 'Ilustração: um SUV cinzento num showroom luminoso',
        it: 'Illustrazione: un SUV grigio in uno showroom luminoso',
        de: 'Illustration: ein grauer SUV in einem hellen Showroom',
      },
    },
    quote: {
      fr: 'Je gère mon garage seul. Avant, les réseaux passaient après tout le reste. Là, je fais la photo et la vidéo entre deux clients, et ça sort propre à chaque fois.',
      en: 'I run my garage on my own. Social media used to come after everything else. Now I do the photo and the video between two customers, and it comes out clean every time.',
      es: 'Llevo mi taller solo. Antes, las redes iban después de todo lo demás. Ahora hago la foto y el vídeo entre dos clientes, y sale impecable cada vez.',
      pt: 'Giro o meu stand sozinho. Antes, as redes sociais ficavam para depois de tudo o resto. Agora faço a foto e o vídeo entre dois clientes, e fica impecável de cada vez.',
      it: 'Gestisco il mio garage da solo. Prima i social venivano dopo tutto il resto. Ora faccio la foto e il video tra un cliente e l’altro, e il risultato è pulito ogni volta.',
      de: 'Ich führe meine Werkstatt allein. Früher kamen die sozialen Netzwerke nach allem anderen. Jetzt mache ich Foto und Video zwischen zwei Kunden, und es sieht jedes Mal sauber aus.',
    },
  },
  {
    ...PHONE,
    name: 'Nadia',
    quote: {
      fr: 'Nos voitures haut de gamme méritaient mieux que des photos de parking. Le rendu showroom a changé la perception, et les appels sont plus qualifiés.',
      en: 'Our premium cars deserved better than car-park photos. The showroom look changed how people see them, and the calls are better qualified.',
      es: 'Nuestros coches de gama alta merecían algo mejor que fotos de aparcamiento. El acabado de showroom ha cambiado la percepción, y las llamadas son más cualificadas.',
      pt: 'Os nossos carros topo de gama mereciam melhor do que fotos de parque de estacionamento. O aspeto de showroom mudou a perceção, e as chamadas são mais qualificadas.',
      it: 'Le nostre auto di alta gamma meritavano di meglio delle foto da parcheggio. L’effetto showroom ha cambiato la percezione e le chiamate sono più qualificate.',
      de: 'Unsere Premiumfahrzeuge hatten Besseres verdient als Parkplatzfotos. Der Showroom-Look hat die Wahrnehmung verändert, und die Anrufe sind qualifizierter.',
    },
  },
  {
    ...PHONE,
    name: 'Julien',
    media: {
      src: '/temoignages/julien-statistiques.webp',
      alt: {
        fr: 'Illustration : des statistiques de vues Instagram, chiffres floutés',
        en: 'Illustration: Instagram view statistics, figures blurred',
        es: 'Ilustración: estadísticas de visualizaciones de Instagram, cifras difuminadas',
        pt: 'Ilustração: estatísticas de visualizações do Instagram, números desfocados',
        it: 'Illustrazione: statistiche delle visualizzazioni di Instagram, cifre sfocate',
        de: 'Illustration: Instagram-Aufrufstatistiken, Zahlen unkenntlich',
      },
    },
    quote: {
      fr: 'Quatorze vidéos ce mois-ci, toutes avec la même identité visuelle. Je compare ce qui marche et j’améliore sans repartir de zéro à chaque fois.',
      en: 'Fourteen videos this month, all with the same visual identity. I compare what works and improve without starting from scratch every time.',
      es: 'Catorce vídeos este mes, todos con la misma identidad visual. Comparo lo que funciona y mejoro sin empezar de cero cada vez.',
      pt: 'Catorze vídeos este mês, todos com a mesma identidade visual. Comparo o que resulta e melhoro sem recomeçar do zero de cada vez.',
      it: 'Quattordici video questo mese, tutti con la stessa identità visiva. Confronto ciò che funziona e miglioro senza ripartire da zero ogni volta.',
      de: 'Vierzehn Videos in diesem Monat, alle mit demselben Erscheinungsbild. Ich vergleiche, was funktioniert, und werde besser, ohne jedes Mal bei null anzufangen.',
    },
  },
  {
    ...PHONE,
    name: 'Emma',
    quote: {
      fr: 'Super simple, même sans vidéaste. J’envoie les photos, je choisis le fond, et la vidéo est prête à poster sur Instagram et TikTok.',
      en: 'Really simple, even without a videographer. I send the photos, choose the background, and the video is ready to post on Instagram and TikTok.',
      es: 'Supersencillo, incluso sin videógrafo. Envío las fotos, elijo el fondo y el vídeo está listo para publicar en Instagram y TikTok.',
      pt: 'Super simples, mesmo sem videógrafo. Envio as fotos, escolho o fundo e o vídeo fica pronto a publicar no Instagram e no TikTok.',
      it: 'Semplicissimo, anche senza videomaker. Invio le foto, scelgo lo sfondo e il video è pronto da pubblicare su Instagram e TikTok.',
      de: 'Super einfach, auch ohne Videografen. Ich schicke die Fotos, wähle den Hintergrund, und das Video ist bereit für Instagram und TikTok.',
    },
  },
  {
    ...PHONE,
    name: 'Hugo',
    media: {
      src: '/temoignages/hugo-post.webp',
      alt: {
        fr: 'Illustration : un post Instagram d’une compacte rouge dans un showroom',
        en: 'Illustration: an Instagram post of a red hatchback in a showroom',
        es: 'Ilustración: una publicación de Instagram de un compacto rojo en un showroom',
        pt: 'Ilustração: uma publicação de Instagram de um compacto vermelho num showroom',
        it: 'Illustrazione: un post Instagram di una compatta rossa in uno showroom',
        de: 'Illustration: ein Instagram-Beitrag mit einem roten Kompaktwagen in einem Showroom',
      },
    },
    quote: {
      fr: 'Une voiture restée trois mois sur le parc a été relancée avec une vidéo VirtuAuto. Elle est partie en dix jours. Le visuel a fait la différence.',
      en: 'A car that had sat on the lot for three months was relaunched with a VirtuAuto video. It sold within ten days. The visuals made the difference.',
      es: 'Un coche que llevaba tres meses en la campa se relanzó con un vídeo de VirtuAuto. Se vendió en diez días. Lo visual marcó la diferencia.',
      pt: 'Um carro que estava há três meses no parque foi relançado com um vídeo VirtuAuto. Foi vendido em dez dias. O visual fez a diferença.',
      it: 'Un’auto rimasta tre mesi nel piazzale è stata rilanciata con un video VirtuAuto. È stata venduta in dieci giorni. L’aspetto visivo ha fatto la differenza.',
      de: 'Ein Auto, das drei Monate auf dem Hof stand, haben wir mit einem VirtuAuto-Video neu beworben. Es war in zehn Tagen verkauft. Die Optik hat den Unterschied gemacht.',
    },
  },
  {
    ...PHONE,
    name: 'Léa',
    quote: {
      fr: 'La régularité a tout changé. Chaque nouvel arrivage a sa photo studio et sa vidéo le jour même, sans attendre personne.',
      en: 'Consistency changed everything. Every new arrival gets its studio photo and its video the same day, without waiting for anyone.',
      es: 'La regularidad lo ha cambiado todo. Cada coche que llega tiene su foto de estudio y su vídeo el mismo día, sin esperar a nadie.',
      pt: 'A regularidade mudou tudo. Cada carro que chega tem a sua foto de estúdio e o seu vídeo no próprio dia, sem esperar por ninguém.',
      it: 'La regolarità ha cambiato tutto. Ogni nuovo arrivo ha la sua foto in studio e il suo video in giornata, senza aspettare nessuno.',
      de: 'Die Regelmäßigkeit hat alles verändert. Jeder Neuzugang bekommt sein Studiofoto und sein Video noch am selben Tag, ohne auf jemanden zu warten.',
    },
  },
  {
    ...PHONE,
    name: 'Antoine R.',
    quote: {
      fr: 'Je perdais deux heures sur un logiciel de montage pour un résultat moyen. Là, l’histoire de la voiture est claire, la vidéo est propre, et je retourne à mes clients.',
      en: 'I used to lose two hours in editing software for an average result. Now the car’s story is clear, the video is clean, and I get back to my customers.',
      es: 'Perdía dos horas con un programa de edición para un resultado mediocre. Ahora la historia del coche está clara, el vídeo queda limpio y vuelvo con mis clientes.',
      pt: 'Perdia duas horas num programa de edição para um resultado mediano. Agora a história do carro está clara, o vídeo fica limpo e volto para os meus clientes.',
      it: 'Perdevo due ore su un programma di montaggio per un risultato mediocre. Ora la storia dell’auto è chiara, il video è pulito e torno dai miei clienti.',
      de: 'Ich habe zwei Stunden mit einem Schnittprogramm verloren, für ein mittelmäßiges Ergebnis. Jetzt ist die Geschichte des Autos klar, das Video sauber, und ich bin wieder bei meinen Kunden.',
    },
  },
  {
    ...PHONE,
    name: 'Sarah',
    quote: {
      fr: 'Rapide, simple, et ça marche. C’est devenu notre routine pour chaque voiture qui rentre.',
      en: 'Fast, simple, and it works. It’s become our routine for every car that comes in.',
      es: 'Rápido, sencillo y funciona. Se ha convertido en nuestra rutina para cada coche que entra.',
      pt: 'Rápido, simples e funciona. Tornou-se a nossa rotina para cada carro que entra.',
      it: 'Veloce, semplice, e funziona. È diventata la nostra routine per ogni auto che arriva.',
      de: 'Schnell, einfach, und es funktioniert. Das ist unsere Routine für jedes Auto geworden, das reinkommt.',
    },
  },
]
