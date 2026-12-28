import { cn } from '@/lib/utils'
import { SOFT } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// A real presentation video, drawn by the product's own code (render.server.ts) from the red
// compact's render, one per language since its text is in the picture (public/features/video,
// ASSETS.md). It has the music but no voice, and the caption says so. Nothing is downloaded before
// the visitor presses play.
export async function PresentationDemo({ className }: { className?: string }) {
  const tr = await getTr()
  const file = `/features/video/presentation-${tr.locale}`
  return (
    <figure className={cn('mx-auto w-full max-w-[20rem]', className)}>
      <video
        controls
        playsInline
        preload="none"
        poster={`${file}.webp`}
        width={540}
        height={960}
        aria-label={tr('Exemple de vidéo de présentation : une compacte rouge en showroom, ses caractéristiques affichées à l’écran')}
        className="block aspect-[9/16] w-full rounded-card bg-as-ink object-cover"
      >
        <source src={`${file}.mp4`} type="video/mp4" />
      </video>
      <figcaption className={cn('mt-2 text-sm', SOFT)}>
        {fr(tr('Vraie vidéo VirtuAuto de 15 secondes, faite d’un seul rendu, avec la musique mais sans la voix. Voiture et caractéristiques d’exemple.'))}
      </figcaption>
    </figure>
  )
}
