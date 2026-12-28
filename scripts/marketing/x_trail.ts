// The example car of the site's videos: its pictures and what is said on each of them, in every
// language (guided_and_video_assets.ts, video_article_assets.ts).
import type { ViewKind } from '../../src/lib/presentation-video/scenario'

// The car, in the order the product put its pictures (an outside drive, then the inside).
export const CAR = 'scripts/marketing/sources/x-trail'
export const PICTURES: { file: string; view: string; kind: ViewKind }[] = [
  { file: '1-trois-quarts-avant-gauche.jpg', view: 'trois-quarts-avant-gauche', kind: 'exterior' },
  { file: '2-avant.jpg', view: 'avant', kind: 'exterior' },
  { file: '3-profil-droit.jpg', view: 'profil-droit', kind: 'exterior' },
  { file: '4-trois-quarts-arriere-droit.jpg', view: 'trois-quarts-arriere-droit', kind: 'exterior' },
  { file: '5-arriere.jpg', view: 'arriere', kind: 'exterior' },
  { file: '6-console-centrale.jpg', view: 'console-centrale', kind: 'interior' },
]
export const TITLE = 'Nissan X-Trail · 2025'

// One line per picture. The last one says what it shows, then the dealer's facts and the
// invitation, as the product's scenario has it (scenario.ts). The miles of the British edition are
// the same distance, rounded as a British dealer would.
export const EXAMPLES: Record<string, { logo: [title: string, subtitle: string]; lines: string[][] }> = {
  fr: {
    logo: ['VOTRE GARAGE', 'Véhicules d’occasion'],
    lines: [
      ['Voici le SUV Nissan X-Trail de 2025, quatrième génération.'],
      ['Calandre noire élargie et projecteurs effilés à deux étages.'],
      ['Ce bloc hybride essence développe 213 chevaux.'],
      ['Transmission automatique et 4 roues motrices e-4ORCE.'],
      ['Feux arrière horizontaux et grand hayon vertical.'],
      ['Console centrale avec sélecteur et touches de raccourci.', 'Finition NISMO, 18 500 kilomètres, première main.', 'Venez le découvrir en concession.'],
    ],
  },
  en: {
    logo: ['YOUR GARAGE', 'Used cars'],
    lines: [
      ['Here is the 2025 Nissan X-Trail SUV, fourth generation.'],
      ['A wider black grille and slim two-tier headlights.'],
      ['Its petrol hybrid system makes 213 horsepower.'],
      ['Automatic transmission and e-4ORCE four-wheel drive.'],
      ['Horizontal tail lights and an upright tailgate.'],
      ['Centre console with gear selector and shortcut keys.', 'NISMO trim, 11,500 miles, one owner from new.', 'Come and see it at the dealership.'],
    ],
  },
  es: {
    logo: ['TU CONCESIONARIO', 'Vehículos de ocasión'],
    lines: [
      ['Este es el SUV Nissan X-Trail de 2025, cuarta generación.'],
      ['Parrilla negra más ancha y faros afilados en dos niveles.'],
      ['Su sistema híbrido de gasolina rinde 213 caballos.'],
      ['Transmisión automática y tracción total e-4ORCE.'],
      ['Pilotos traseros horizontales y gran portón vertical.'],
      ['Consola central con selector y botones de acceso directo.', 'Acabado NISMO, 18.500 kilómetros, un solo dueño.', 'Ven a verlo al concesionario.'],
    ],
  },
  pt: {
    logo: ['O SEU STAND', 'Viaturas usadas'],
    lines: [
      ['Este é o SUV Nissan X-Trail de 2025, quarta geração.'],
      ['Grelha preta mais larga e faróis afilados em dois níveis.'],
      ['O sistema híbrido a gasolina tem 213 cavalos.'],
      ['Transmissão automática e tração integral e-4ORCE.'],
      ['Farolins traseiros horizontais e tampa da bagageira vertical.'],
      ['Consola central com seletor e botões de atalho.', 'Versão NISMO, 18 500 quilómetros, um só dono.', 'Venha vê-lo ao stand.'],
    ],
  },
  it: {
    logo: ['IL TUO AUTOSALONE', 'Auto usate'],
    lines: [
      ['Ecco il SUV Nissan X-Trail del 2025, quarta generazione.'],
      ['Calandra nera più larga e fari sottili su due livelli.'],
      ['Il sistema ibrido a benzina eroga 213 cavalli.'],
      ['Trasmissione automatica e trazione integrale e-4ORCE.'],
      ['Fanali posteriori orizzontali e ampio portellone verticale.'],
      ['Console centrale con selettore e tasti di scelta rapida.', 'Allestimento NISMO, 18.500 chilometri, unico proprietario.', 'Vieni a vederlo in concessionaria.'],
    ],
  },
  de: {
    logo: ['IHR AUTOHAUS', 'Gebrauchtwagen'],
    lines: [
      ['Das ist der Nissan X-Trail von 2025, vierte Generation.'],
      ['Breiter schwarzer Kühlergrill und schmale Scheinwerfer.'],
      ['Sein Benzin-Hybridantrieb leistet 213 PS.'],
      ['Automatikgetriebe und e-4ORCE Allradantrieb.'],
      ['Waagerechte Rückleuchten und eine steile Heckklappe.'],
      ['Mittelkonsole mit Wählhebel und Direkttasten.', 'NISMO-Ausstattung, 18.500 Kilometer, erste Hand.', 'Erleben Sie ihn bei uns im Autohaus.'],
    ],
  },
}
