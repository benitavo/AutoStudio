import { cn } from '@/lib/utils'
import { NOTE } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { VideoStrip, type StripExample } from './VideoStrip'

// Nine example videos in one endless row, as videotour.ai shows its own (29/12/2026; the row itself
// is VideoStrip): real VirtuAuto videos of nine generated example cars (scripts/marketing/exemples.ts,
// ASSETS.md), each made with other settings so that together they show what the product does. Each
// car exists vertical and landscape, one file per language: the text is in the picture.

interface Example { slug: string; decor: string; camera: keyof typeof CAMERA; content: string; alt: string }

const CAMERA = { calme: trKey('Calme'), travelling: trKey('Travelling'), serre: trKey('Rapproché') } as const

// The settings each video was made with (scripts/marketing/exemples_cars.ts), as the editor names them.
const EXAMPLES: Example[] = [
  { slug: 'citadine-rouge', decor: trKey('Showroom lumière'), camera: 'travelling', content: trKey('Intérieur gardé tel quel'), alt: trKey('Vidéo d’exemple : une citadine rouge dans le showroom lumière') },
  { slug: 'hypercar-orange', decor: trKey('Studio noir'), camera: 'serre', content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : une hypercar orange en studio noir, la caméra au plus près') },
  { slug: 'fourgon-blanc', decor: trKey('Votre fond et votre logo'), camera: 'calme', content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un fourgon blanc dans le showroom d’un garage, avec son logo') },
  { slug: 'berline-noire', decor: trKey('Studio blanc'), camera: 'serre', content: trKey('Extérieur seul'), alt: trKey('Vidéo d’exemple : une berline noire en studio blanc') },
  { slug: 'pickup-bleu', decor: trKey('Showroom lumière'), camera: 'travelling', content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un pick-up bleu dans le showroom lumière') },
  { slug: 'hypercar-blanche', decor: trKey('Showroom du soir'), camera: 'travelling', content: trKey('Musique seule, sans texte'), alt: trKey('Vidéo d’exemple : une hypercar blanche dans le showroom du soir, en musique seule') },
  { slug: 'suv-gris', decor: trKey('Showroom du soir'), camera: 'calme', content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un SUV gris dans le showroom du soir') },
  { slug: 'muscle-jaune', decor: trKey('Studio noir'), camera: 'serre', content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : une muscle car jaune en studio noir') },
  { slug: 'suv-us-noir', decor: trKey('Studio blanc'), camera: 'calme', content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un grand SUV noir en studio blanc') },
]

export async function VideoGallery() {
  const tr = await getTr()
  return (
    <section id="exemples-videos" aria-labelledby="exemples-videos-title" className="section-y on-ink bg-as-ink text-as-cream">
      <div className="page-container">
        <h2 id="exemples-videos-title" className="max-w-[16em] font-display text-[40px] font-extrabold leading-[1] text-balance md:text-[56px]">
          {tr('Neuf voitures, neuf vidéos faites avec VirtuAuto.')}
        </h2>
        <p className="mt-4 max-w-[40em] text-base text-as-cream/80 md:text-xl">
          {fr(tr('Chacune avec d’autres réglages : le décor, votre propre fond, le format, le mouvement de la caméra, le texte dit par une voix ou la musique seule.'))}
        </p>
      </div>
      <VideoStrip
        examples={EXAMPLES.map((e): StripExample => ({
          slug: e.slug,
          label: tr(e.decor),
          detail: `${tr(CAMERA[e.camera])} · ${tr(e.content)}`,
          alt: tr(e.alt),
        }))}
      />
      <div className="page-container">
        <p className={cn(NOTE, 'mt-6 text-center text-as-cream/70')}>
          {fr(tr('Voitures d’exemple générées pour la démonstration, sans marque : kilométrages et équipements d’exemple. Les vidéos, elles, sont faites par VirtuAuto, comme les vôtres.'))}
        </p>
      </div>
    </section>
  )
}
