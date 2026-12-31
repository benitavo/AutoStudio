import { cn } from '@/lib/utils'
import { H2_HOME, NOTE } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { VideoStrip, type StripExample } from './VideoStrip'

// Nine example videos in one endless row, as videotour.ai shows its own (29/12/2026; the row itself
// is VideoStrip): real VirtuAuto videos of nine generated example cars (ASSETS.md), each made with other settings so that together they show what the product does. Each
// car exists vertical and landscape, one file per language: the text is in the picture.

interface Example { slug: string; car: string; decor: string; content: string; alt: string }

// The settings each video was made with (« Créer », 31/12/2026), as the editor names them.
const EXAMPLES: Example[] = [
  { slug: 'citadine-rouge', car: trKey('Citadine'), decor: trKey('Showroom lumière'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : une citadine rouge dans le showroom lumière') },
  { slug: 'hypercar-orange', car: trKey('Hypercar'), decor: trKey('Studio noir'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : une hypercar orange en studio noir') },
  { slug: 'fourgon-blanc', car: trKey('Utilitaire'), decor: trKey('Votre fond et votre logo'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un fourgon blanc dans le showroom d’un garage, avec son logo') },
  { slug: 'berline-noire', car: trKey('Berline'), decor: trKey('Studio blanc'), content: trKey('Extérieur seul'), alt: trKey('Vidéo d’exemple : une berline noire en studio blanc') },
  { slug: 'pickup-bleu', car: trKey('Pick-up'), decor: trKey('Showroom lumière'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un pick-up bleu dans le showroom lumière') },
  { slug: 'hypercar-blanche', car: trKey('Sportive'), decor: trKey('Showroom du soir'), content: trKey('Musique seule'), alt: trKey('Vidéo d’exemple : une hypercar blanche dans le showroom du soir, en musique seule') },
  { slug: 'suv-gris', car: trKey('SUV familial'), decor: trKey('Showroom du soir'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un SUV gris dans le showroom du soir') },
  { slug: 'muscle-jaune', car: trKey('Muscle car'), decor: trKey('Studio noir'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : une muscle car jaune en studio noir') },
  { slug: 'suv-us-noir', car: trKey('Grand SUV'), decor: trKey('Studio blanc'), content: trKey('Texte et voix'), alt: trKey('Vidéo d’exemple : un grand SUV noir en studio blanc') },
]

export async function VideoGallery() {
  const tr = await getTr()
  return (
    // The home's dark room, lit like a showroom (31/12/2026): a warm studio light falls from above
    // on the row, as videotour.ai sets its own on a bright band, and the cards stand on a showroom
    // floor (VideoStrip).
    <section id="exemples-videos" aria-labelledby="exemples-videos-title" className="section-y on-ink relative overflow-hidden bg-as-night text-as-cream">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[70%] bg-[radial-gradient(55%_60%_at_50%_0%,rgba(242,169,59,0.22),rgba(235,203,148,0.06)_55%,transparent_80%)]" />
      <div className="page-container relative text-center">
        <h2 id="exemples-videos-title" className={cn(H2_HOME, 'mx-auto max-w-[12em]')}>
          {tr('Neuf voitures, neuf vidéos faites avec VirtuAuto.')}
        </h2>
        <p className="mx-auto mt-4 max-w-[40em] text-base text-as-cream/80 md:text-xl">
          {fr(tr('Chacune avec d’autres réglages : le décor, votre propre fond, le format, la voix ou la musique seule.'))}
        </p>
      </div>
      <VideoStrip
        examples={EXAMPLES.map((e): StripExample => ({
          slug: e.slug,
          car: tr(e.car),
          decor: tr(e.decor),
          detail: tr(e.content),
          alt: tr(e.alt),
        }))}
      />
      <div className="page-container">
        <p className={cn(NOTE, 'relative mt-2 text-center text-[15px] text-as-cream/70')}>
          {fr(tr('Voitures d’exemple générées pour la démonstration, sans marque : kilométrages et équipements d’exemple. Les vidéos, elles, sont faites par VirtuAuto, comme les vôtres.'))}
        </p>
      </div>
    </section>
  )
}
