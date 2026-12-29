// The nine example cars of the home page's gallery (exemples.ts): what each one shows of VirtuAuto
// (each is drawn both vertical and landscape, as the gallery's switch shows them),
// and what is said over its pictures in every language. Generic cars generated for the demo: no make
// is named, the figures are examples typed as a dealer would (the gallery's caption says so). The
// British edition counts in miles, rounded as a British dealer would.
import type { CameraStyle } from '../../src/lib/presentation-video/plan'
import type { ViewKind } from '../../src/lib/presentation-video/scenario'

export const LANGUAGES = ['fr', 'en', 'es', 'pt', 'it', 'de'] as const

export interface ExampleCar {
  slug: string
  /** A decor of the editor (carBackgrounds.ts), or the name of a dealer's own background. */
  decor: string
  /** The dealer's own background photo (the editor's « Votre propre fond »). */
  decorFile?: string
  /** The dealer's logo laid on each render (the editor's « Votre logo », logo-overlay.server.ts). */
  logoOnRender?: string
  camera: CameraStyle
  music: boolean
  voice: boolean
  /** Its photos in the drive's order (scripts/marketing/sources/exemples/<slug>); `view` for the inside. */
  pictures: { file: string; kind: ViewKind; view?: string }[]
  /** Without it, the video has no words: music alone. */
  text?: Record<string, { title: string; lines: string[][] }>
}

const ext = (file: string) => ({ file, kind: 'exterior' as const })
const int = (file: string, view: string) => ({ file, kind: 'interior' as const, view })

export const CARS: ExampleCar[] = [
  {
    slug: 'citadine-rouge', decor: 'showroom-lumiere', camera: 'travelling', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg'), ext('5.jpg'), int('6.jpg', 'console-centrale')],
    text: {
      fr: { title: 'Citadine 5 portes · 2019', lines: [
        ['Voici une citadine cinq portes de 2019, rouge métallisé.'],
        ['Calandre fine et projecteurs étirés vers les ailes.'],
        ['Cinq vraies places en moins de quatre mètres.'],
        ['Jantes alliage de 15 pouces, rétroviseurs couleur caisse.'],
        ['Un hayon large qui s’ouvre sur un coffre pratique.'],
        ['Boîte manuelle à cinq rapports et climatisation.', '64 000 kilomètres, carnet d’entretien à jour.', 'Venez l’essayer au garage.'],
      ] },
      en: { title: '5-door city car · 2019', lines: [
        ['Here is a 2019 five-door city car in metallic red.'],
        ['A slim grille and headlights swept back into the wings.'],
        ['Five real seats in under four metres.'],
        ['15-inch alloy wheels and body-coloured mirrors.'],
        ['A wide tailgate opening onto a practical boot.'],
        ['Five-speed manual gearbox and air conditioning.', '40,000 miles, full service history.', 'Come and test drive it.'],
      ] },
      es: { title: 'Utilitario 5 puertas · 2019', lines: [
        ['Este es un utilitario de cinco puertas de 2019, rojo metalizado.'],
        ['Parrilla fina y faros estirados hacia las aletas.'],
        ['Cinco plazas de verdad en menos de cuatro metros.'],
        ['Llantas de aleación de 15 pulgadas y retrovisores en color.'],
        ['Un portón ancho que se abre a un maletero práctico.'],
        ['Cambio manual de cinco marchas y aire acondicionado.', '64 000 kilómetros, libro de mantenimiento al día.', 'Ven a probarlo.'],
      ] },
      pt: { title: 'Citadino 5 portas · 2019', lines: [
        ['Eis um citadino de cinco portas de 2019, vermelho metalizado.'],
        ['Grelha fina e faróis esticados para os guarda-lamas.'],
        ['Cinco lugares a sério em menos de quatro metros.'],
        ['Jantes de liga leve de 15 polegadas e espelhos da cor.'],
        ['Uma porta traseira larga que abre para uma bagageira prática.'],
        ['Caixa manual de cinco velocidades e ar condicionado.', '64 000 quilómetros, livro de revisões em dia.', 'Venha experimentá-lo.'],
      ] },
      it: { title: 'Citycar 5 porte · 2019', lines: [
        ['Ecco una citycar cinque porte del 2019, rosso metallizzato.'],
        ['Calandra sottile e fari allungati verso i parafanghi.'],
        ['Cinque posti veri in meno di quattro metri.'],
        ['Cerchi in lega da 15 pollici e specchietti in tinta.'],
        ['Un portellone ampio che apre su un bagagliaio pratico.'],
        ['Cambio manuale a cinque marce e climatizzatore.', '64 000 chilometri, tagliandi regolari.', 'Venite a provarla.'],
      ] },
      de: { title: 'Kleinwagen 5-Türer · 2019', lines: [
        ['Hier ist ein fünftüriger Kleinwagen von 2019 in Rot-Metallic.'],
        ['Schmaler Grill und Scheinwerfer bis in die Kotflügel.'],
        ['Fünf echte Sitzplätze auf unter vier Metern.'],
        ['15-Zoll-Leichtmetallfelgen und Spiegel in Wagenfarbe.'],
        ['Eine breite Heckklappe über einem praktischen Kofferraum.'],
        ['Fünfgang-Schaltgetriebe und Klimaanlage.', '64.000 Kilometer, scheckheftgepflegt.', 'Kommen Sie zur Probefahrt.'],
      ] },
    },
  },
  {
    slug: 'suv-gris', decor: 'showroom-nuit', camera: 'calme', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg'), int('5.jpg', 'planche-de-bord')],
    text: {
      fr: { title: 'SUV familial · 2021', lines: [
        ['Voici un SUV familial de 2021, gris anthracite.'],
        ['Barres de toit et jantes noires de 19 pouces.'],
        ['Feux arrière à LED et double sortie d’échappement.'],
        ['Un grand hayon et un coffre fait pour la famille.'],
        ['Boîte automatique et écran tactile au centre.', '48 000 kilomètres, première main.', 'Disponible dès maintenant.'],
      ] },
      en: { title: 'Family SUV · 2021', lines: [
        ['Here is a 2021 family SUV in anthracite grey.'],
        ['Roof bars and 19-inch black alloy wheels.'],
        ['LED tail lights and twin exhaust outlets.'],
        ['A big tailgate and a boot made for the family.'],
        ['Automatic gearbox and a central touchscreen.', '30,000 miles, one owner from new.', 'Available now.'],
      ] },
      es: { title: 'SUV familiar · 2021', lines: [
        ['Este es un SUV familiar de 2021, gris antracita.'],
        ['Barras de techo y llantas negras de 19 pulgadas.'],
        ['Pilotos traseros LED y doble salida de escape.'],
        ['Un gran portón y un maletero pensado para la familia.'],
        ['Cambio automático y pantalla táctil central.', '48 000 kilómetros, un solo dueño.', 'Disponible ya.'],
      ] },
      pt: { title: 'SUV familiar · 2021', lines: [
        ['Eis um SUV familiar de 2021, cinzento antracite.'],
        ['Barras de tejadilho e jantes pretas de 19 polegadas.'],
        ['Farolins LED e dupla saída de escape.'],
        ['Uma grande porta traseira e uma bagageira para a família.'],
        ['Caixa automática e ecrã tátil ao centro.', '48 000 quilómetros, um só dono.', 'Disponível já.'],
      ] },
      it: { title: 'SUV familiare · 2021', lines: [
        ['Ecco un SUV familiare del 2021, grigio antracite.'],
        ['Barre sul tetto e cerchi neri da 19 pollici.'],
        ['Fanali posteriori a LED e doppio scarico.'],
        ['Un grande portellone e un bagagliaio per la famiglia.'],
        ['Cambio automatico e schermo touch centrale.', '48 000 chilometri, unico proprietario.', 'Disponibile da subito.'],
      ] },
      de: { title: 'Familien-SUV · 2021', lines: [
        ['Hier ist ein Familien-SUV von 2021 in Anthrazitgrau.'],
        ['Dachreling und schwarze 19-Zoll-Felgen.'],
        ['LED-Rückleuchten und Doppelendrohr.'],
        ['Eine große Heckklappe und ein Kofferraum für die Familie.'],
        ['Automatikgetriebe und Touchscreen in der Mitte.', '48.000 Kilometer, aus erster Hand.', 'Ab sofort verfügbar.'],
      ] },
    },
  },
  {
    slug: 'fourgon-blanc', decor: 'votre-fond', decorFile: 'public/compare/custom/fond.webp', logoOnRender: 'scripts/marketing/demo/logo-votre-garage.png',
    camera: 'calme', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), int('4.jpg', 'planche-de-bord')],
    text: {
      fr: { title: 'Fourgon utilitaire · 2015', lines: [
        ['Voici un fourgon utilitaire de 2015, blanc.'],
        ['Une porte latérale coulissante pour charger facilement.'],
        ['Deux portes arrière battantes sur un grand volume.'],
        ['Trois places à l’avant et boîte manuelle.', '112 000 kilomètres, entretien suivi.', 'Prêt à travailler, venez le voir.'],
      ] },
      en: { title: 'Panel van · 2015', lines: [
        ['Here is a 2015 panel van in white.'],
        ['A sliding side door for easy loading.'],
        ['Twin rear doors onto a large load space.'],
        ['Three seats up front and a manual gearbox.', '70,000 miles, regularly serviced.', 'Ready for work, come and see it.'],
      ] },
      es: { title: 'Furgoneta · 2015', lines: [
        ['Esta es una furgoneta de 2015, blanca.'],
        ['Una puerta lateral corredera para cargar con facilidad.'],
        ['Dos puertas traseras batientes sobre un gran volumen.'],
        ['Tres plazas delante y cambio manual.', '112 000 kilómetros, mantenimiento al día.', 'Lista para trabajar, ven a verla.'],
      ] },
      pt: { title: 'Furgão · 2015', lines: [
        ['Eis um furgão de 2015, branco.'],
        ['Uma porta lateral de correr para carregar com facilidade.'],
        ['Duas portas traseiras de batente sobre um grande volume.'],
        ['Três lugares à frente e caixa manual.', '112 000 quilómetros, revisões em dia.', 'Pronto a trabalhar, venha vê-lo.'],
      ] },
      it: { title: 'Furgone · 2015', lines: [
        ['Ecco un furgone del 2015, bianco.'],
        ['Una porta laterale scorrevole per caricare con facilità.'],
        ['Due porte posteriori a battente su un grande volume.'],
        ['Tre posti davanti e cambio manuale.', '112 000 chilometri, manutenzione regolare.', 'Pronto per lavorare, venite a vederlo.'],
      ] },
      de: { title: 'Kastenwagen · 2015', lines: [
        ['Hier ist ein weißer Kastenwagen von 2015.'],
        ['Eine seitliche Schiebetür zum bequemen Beladen.'],
        ['Zwei Hecktüren vor einem großen Laderaum.'],
        ['Drei Sitze vorn und Schaltgetriebe.', '112.000 Kilometer, regelmäßig gewartet.', 'Bereit zum Arbeiten, schauen Sie vorbei.'],
      ] },
    },
  },
  {
    slug: 'berline-noire', decor: 'studio-blanc', camera: 'serre', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg'), ext('5.jpg')],
    text: {
      fr: { title: 'Berline compacte · 2022', lines: [
        ['Voici une berline compacte de 2022, noir brillant.'],
        ['Grande calandre en nid d’abeille et feux affûtés.'],
        ['Jantes de 18 pouces et ligne de toit plongeante.'],
        ['Feux arrière à LED et becquet intégré au coffre.'],
        ['Diffuseur noir et double sortie.', '29 000 kilomètres, garantie constructeur.', 'Réservez votre essai.'],
      ] },
      en: { title: 'Compact saloon · 2022', lines: [
        ['Here is a 2022 compact saloon in gloss black.'],
        ['A large honeycomb grille and sharp headlights.'],
        ['18-inch wheels and a sloping roofline.'],
        ['LED tail lights and a spoiler built into the boot lid.'],
        ['Black diffuser and twin exhausts.', '18,000 miles, manufacturer warranty.', 'Book your test drive.'],
      ] },
      es: { title: 'Berlina compacta · 2022', lines: [
        ['Esta es una berlina compacta de 2022, negro brillante.'],
        ['Gran parrilla de nido de abeja y faros afilados.'],
        ['Llantas de 18 pulgadas y techo descendente.'],
        ['Pilotos LED y alerón integrado en el maletero.'],
        ['Difusor negro y doble salida.', '29 000 kilómetros, garantía del fabricante.', 'Reserva tu prueba.'],
      ] },
      pt: { title: 'Berlina compacta · 2022', lines: [
        ['Eis uma berlina compacta de 2022, preto brilhante.'],
        ['Grande grelha em favo de mel e faróis afiados.'],
        ['Jantes de 18 polegadas e tejadilho descendente.'],
        ['Farolins LED e spoiler integrado na tampa da mala.'],
        ['Difusor preto e dupla saída.', '29 000 quilómetros, garantia de fábrica.', 'Marque o seu test drive.'],
      ] },
      it: { title: 'Berlina compatta · 2022', lines: [
        ['Ecco una berlina compatta del 2022, nero lucido.'],
        ['Grande calandra a nido d’ape e fari affilati.'],
        ['Cerchi da 18 pollici e tetto spiovente.'],
        ['Fanali a LED e spoiler integrato nel cofano.'],
        ['Diffusore nero e doppio scarico.', '29 000 chilometri, garanzia del costruttore.', 'Prenotate il vostro test drive.'],
      ] },
      de: { title: 'Kompaktlimousine · 2022', lines: [
        ['Hier ist eine Kompaktlimousine von 2022 in Glanzschwarz.'],
        ['Großer Wabengrill und scharf gezeichnete Scheinwerfer.'],
        ['18-Zoll-Felgen und eine abfallende Dachlinie.'],
        ['LED-Rückleuchten und ein integrierter Heckspoiler.'],
        ['Schwarzer Diffusor und Doppelendrohr.', '29.000 Kilometer, Herstellergarantie.', 'Buchen Sie Ihre Probefahrt.'],
      ] },
    },
  },
  {
    slug: 'hypercar-orange', decor: 'studio-noir', camera: 'serre', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg'), ext('5.jpg'), int('6.jpg', 'console-centrale')],
    text: {
      fr: { title: 'Hypercar biplace · 2025', lines: [
        ['Voici une hypercar biplace de 2025, orange métallisé.'],
        ['Un capot plongeant entre deux grandes entrées d’air.'],
        ['Moteur central et étriers de frein jaunes.'],
        ['Aileron fixe en carbone et diffuseur profond.'],
        ['Deux sorties d’échappement au centre.'],
        ['Sièges baquets et surpiqûres orange.', '1 200 kilomètres, état neuf.', 'Sur rendez-vous uniquement.'],
      ] },
      en: { title: 'Two-seat hypercar · 2025', lines: [
        ['Here is a 2025 two-seat hypercar in metallic orange.'],
        ['A plunging bonnet between two large air intakes.'],
        ['Mid-mounted engine and yellow brake calipers.'],
        ['Fixed carbon wing and a deep diffuser.'],
        ['Two exhaust outlets in the centre.'],
        ['Bucket seats with orange stitching.', '750 miles, as new.', 'By appointment only.'],
      ] },
      es: { title: 'Hiperdeportivo biplaza · 2025', lines: [
        ['Este es un hiperdeportivo biplaza de 2025, naranja metalizado.'],
        ['Un capó descendente entre dos grandes tomas de aire.'],
        ['Motor central y pinzas de freno amarillas.'],
        ['Alerón fijo de carbono y difusor profundo.'],
        ['Dos salidas de escape en el centro.'],
        ['Asientos baquet con pespuntes naranjas.', '1200 kilómetros, como nuevo.', 'Solo con cita previa.'],
      ] },
      pt: { title: 'Hiperdesportivo biposto · 2025', lines: [
        ['Eis um hiperdesportivo de dois lugares de 2025, laranja metalizado.'],
        ['Um capô descendente entre duas grandes entradas de ar.'],
        ['Motor central e pinças de travão amarelas.'],
        ['Asa fixa em carbono e difusor profundo.'],
        ['Duas saídas de escape ao centro.'],
        ['Bancos baquet com costuras laranja.', '1200 quilómetros, como novo.', 'Apenas por marcação.'],
      ] },
      it: { title: 'Hypercar biposto · 2025', lines: [
        ['Ecco una hypercar biposto del 2025, arancio metallizzato.'],
        ['Un cofano spiovente tra due grandi prese d’aria.'],
        ['Motore centrale e pinze dei freni gialle.'],
        ['Alettone fisso in carbonio e diffusore profondo.'],
        ['Due terminali di scarico al centro.'],
        ['Sedili a guscio con cuciture arancioni.', '1200 chilometri, come nuova.', 'Solo su appuntamento.'],
      ] },
      de: { title: 'Zweisitziger Hypersportwagen · 2025', lines: [
        ['Hier ist ein zweisitziger Hypersportwagen von 2025 in Orange-Metallic.'],
        ['Eine abfallende Haube zwischen zwei großen Lufteinlässen.'],
        ['Mittelmotor und gelbe Bremssättel.'],
        ['Fester Carbonflügel und tiefer Diffusor.'],
        ['Zwei Endrohre in der Mitte.'],
        ['Schalensitze mit orangefarbenen Nähten.', '1.200 Kilometer, wie neu.', 'Nur nach Vereinbarung.'],
      ] },
    },
  },
  {
    // Music alone: the video without a word, as a dealer may want it for a reel.
    slug: 'hypercar-blanche', decor: 'showroom-nuit', camera: 'travelling', music: true, voice: false,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg')],
  },
  {
    slug: 'pickup-bleu', decor: 'showroom-lumiere', camera: 'travelling', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg'), int('5.jpg', 'planche-de-bord')],
    text: {
      fr: { title: 'Pick-up double cabine · 2023', lines: [
        ['Voici un pick-up double cabine de 2023, bleu nuit.'],
        ['Une calandre chromée massive et un capot bombé.'],
        ['Quatre portes, marchepieds et benne couverte.'],
        ['Jantes de 20 pouces et crochet d’attelage.'],
        ['Grand écran et sellerie en cuir beige.', '35 000 kilomètres, révision faite.', 'Venez le voir sur le parc.'],
      ] },
      en: { title: 'Crew cab pickup · 2023', lines: [
        ['Here is a 2023 crew cab pickup in midnight blue.'],
        ['A massive chrome grille and a domed bonnet.'],
        ['Four doors, side steps and a covered load bed.'],
        ['20-inch wheels and a tow hitch.'],
        ['A large screen and beige leather seats.', '22,000 miles, just serviced.', 'Come and see it on the forecourt.'],
      ] },
      es: { title: 'Pick-up doble cabina · 2023', lines: [
        ['Este es un pick-up doble cabina de 2023, azul noche.'],
        ['Una parrilla cromada imponente y un capó abombado.'],
        ['Cuatro puertas, estribos y caja cubierta.'],
        ['Llantas de 20 pulgadas y enganche de remolque.'],
        ['Gran pantalla y tapicería de cuero beige.', '35 000 kilómetros, revisión hecha.', 'Ven a verlo a la exposición.'],
      ] },
      pt: { title: 'Pick-up cabine dupla · 2023', lines: [
        ['Eis uma pick-up de cabine dupla de 2023, azul-noite.'],
        ['Uma grelha cromada imponente e um capô abaulado.'],
        ['Quatro portas, estribos e caixa coberta.'],
        ['Jantes de 20 polegadas e engate de reboque.'],
        ['Grande ecrã e estofos em pele bege.', '35 000 quilómetros, revisão feita.', 'Venha vê-la ao stand.'],
      ] },
      it: { title: 'Pick-up doppia cabina · 2023', lines: [
        ['Ecco un pick-up doppia cabina del 2023, blu notte.'],
        ['Una calandra cromata imponente e un cofano bombato.'],
        ['Quattro porte, pedane e cassone coperto.'],
        ['Cerchi da 20 pollici e gancio di traino.'],
        ['Grande schermo e interni in pelle beige.', '35 000 chilometri, tagliando fatto.', 'Venite a vederlo nel piazzale.'],
      ] },
      de: { title: 'Pick-up Doppelkabine · 2023', lines: [
        ['Hier ist ein Pick-up mit Doppelkabine von 2023 in Nachtblau.'],
        ['Ein massiver Chromgrill und eine gewölbte Motorhaube.'],
        ['Vier Türen, Trittbretter und abgedeckte Ladefläche.'],
        ['20-Zoll-Felgen und Anhängerkupplung.'],
        ['Großer Bildschirm und beige Ledersitze.', '35.000 Kilometer, frisch gewartet.', 'Schauen Sie ihn sich auf dem Hof an.'],
      ] },
    },
  },
  {
    slug: 'muscle-jaune', decor: 'studio-noir', camera: 'serre', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), ext('4.jpg'), int('5.jpg', 'planche-de-bord')],
    text: {
      fr: { title: 'Muscle car · 2021', lines: [
        ['Voici une muscle car américaine de 2021, jaune vif.'],
        ['Bandes noires, capot ajouré et ailes élargies.'],
        ['Jantes noires de 20 pouces et pneus larges.'],
        ['Des feux sur toute la largeur et deux grosses sorties.'],
        ['Sièges sport et grand écran central.', '21 000 kilomètres, première main.', 'Venez l’écouter au garage.'],
      ] },
      en: { title: 'Muscle car · 2021', lines: [
        ['Here is a 2021 American muscle car in bright yellow.'],
        ['Black stripes, a vented bonnet and widened arches.'],
        ['20-inch black wheels and wide tyres.'],
        ['Full-width tail lights and two big exhausts.'],
        ['Sports seats and a large central screen.', '13,000 miles, one owner from new.', 'Come and hear it at the garage.'],
      ] },
      es: { title: 'Muscle car · 2021', lines: [
        ['Este es un muscle car americano de 2021, amarillo vivo.'],
        ['Franjas negras, capó con tomas y aletas ensanchadas.'],
        ['Llantas negras de 20 pulgadas y neumáticos anchos.'],
        ['Pilotos de lado a lado y dos grandes salidas.'],
        ['Asientos deportivos y gran pantalla central.', '21 000 kilómetros, un solo dueño.', 'Ven a escucharlo.'],
      ] },
      pt: { title: 'Muscle car · 2021', lines: [
        ['Eis um muscle car americano de 2021, amarelo vivo.'],
        ['Faixas pretas, capô com entradas e guarda-lamas alargados.'],
        ['Jantes pretas de 20 polegadas e pneus largos.'],
        ['Farolins a toda a largura e duas grandes saídas.'],
        ['Bancos desportivos e grande ecrã central.', '21 000 quilómetros, um só dono.', 'Venha ouvi-lo.'],
      ] },
      it: { title: 'Muscle car · 2021', lines: [
        ['Ecco una muscle car americana del 2021, giallo acceso.'],
        ['Strisce nere, cofano con prese d’aria e parafanghi allargati.'],
        ['Cerchi neri da 20 pollici e pneumatici larghi.'],
        ['Fanali su tutta la larghezza e due grossi scarichi.'],
        ['Sedili sportivi e grande schermo centrale.', '21 000 chilometri, unico proprietario.', 'Venite ad ascoltarla.'],
      ] },
      de: { title: 'Muscle-Car · 2021', lines: [
        ['Hier ist ein amerikanisches Muscle-Car von 2021 in Knallgelb.'],
        ['Schwarze Streifen, Lufthutzen und verbreiterte Kotflügel.'],
        ['Schwarze 20-Zoll-Felgen und breite Reifen.'],
        ['Rückleuchten über die ganze Breite und zwei dicke Endrohre.'],
        ['Sportsitze und großer Bildschirm in der Mitte.', '21.000 Kilometer, aus erster Hand.', 'Kommen Sie und hören Sie ihn.'],
      ] },
    },
  },
  {
    slug: 'suv-us-noir', decor: 'studio-blanc', camera: 'calme', music: true, voice: true,
    pictures: [ext('1.jpg'), ext('2.jpg'), ext('3.jpg'), int('4.jpg', 'planche-de-bord')],
    text: {
      fr: { title: 'Grand SUV 7 places · 2022', lines: [
        ['Voici un grand SUV sept places de 2022, noir brillant.'],
        ['Trois rangées de sièges et jantes chromées de 22 pouces.'],
        ['Un hayon large et deux sorties d’échappement.'],
        ['Cuir marron et très grand écran.', '40 000 kilomètres, entretien complet.', 'Disponible pour un essai.'],
      ] },
      en: { title: 'Large 7-seat SUV · 2022', lines: [
        ['Here is a 2022 large seven-seat SUV in gloss black.'],
        ['Three rows of seats and 22-inch chrome wheels.'],
        ['A wide tailgate and twin exhausts.'],
        ['Brown leather and a very large screen.', '25,000 miles, full service history.', 'Available for a test drive.'],
      ] },
      es: { title: 'SUV grande 7 plazas · 2022', lines: [
        ['Este es un SUV grande de siete plazas de 2022, negro brillante.'],
        ['Tres filas de asientos y llantas cromadas de 22 pulgadas.'],
        ['Un portón ancho y dos salidas de escape.'],
        ['Cuero marrón y una pantalla muy grande.', '40 000 kilómetros, mantenimiento completo.', 'Disponible para probarlo.'],
      ] },
      pt: { title: 'SUV grande 7 lugares · 2022', lines: [
        ['Eis um SUV grande de sete lugares de 2022, preto brilhante.'],
        ['Três filas de bancos e jantes cromadas de 22 polegadas.'],
        ['Uma porta traseira larga e duas saídas de escape.'],
        ['Pele castanha e um ecrã muito grande.', '40 000 quilómetros, revisões completas.', 'Disponível para test drive.'],
      ] },
      it: { title: 'SUV grande 7 posti · 2022', lines: [
        ['Ecco un grande SUV sette posti del 2022, nero lucido.'],
        ['Tre file di sedili e cerchi cromati da 22 pollici.'],
        ['Un portellone ampio e due terminali di scarico.'],
        ['Pelle marrone e uno schermo molto grande.', '40 000 chilometri, manutenzione completa.', 'Disponibile per un test drive.'],
      ] },
      de: { title: 'Großer 7-Sitzer-SUV · 2022', lines: [
        ['Hier ist ein großer siebensitziger SUV von 2022 in Glanzschwarz.'],
        ['Drei Sitzreihen und 22-Zoll-Chromfelgen.'],
        ['Eine breite Heckklappe und zwei Endrohre.'],
        ['Braunes Leder und ein sehr großer Bildschirm.', '40.000 Kilometer, lückenlos gewartet.', 'Bereit für eine Probefahrt.'],
      ] },
    },
  },
]
