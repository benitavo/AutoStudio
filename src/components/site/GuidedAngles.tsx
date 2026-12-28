import { cn } from '@/lib/utils'
import { NOTE, SOFT } from '@/components/croquis/styles'
import { OUTLINES } from '@/components/app/guided-shoot-outlines'
import { INTERIOR_OUTLINES } from '@/components/app/interior-outlines'
import { GUIDED_SHOTS, INTERIOR_SHOTS, type GuidedShot, type InteriorShot } from '@/lib/guided-shots'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// The guided shoot as the public pages show it (home and features): the camera screen with the
// car's outline over it, then the fourteen views. The outlines, names and order are the ones of the
// editor (GuidedShoot.tsx), so the pages cannot promise an angle the tool does not ask for.

function OutlinePaths({ body, details, mirrored }: { body: string; details: string; mirrored: boolean }) {
  return (
    <g fill="none" strokeLinejoin="round" transform={mirrored ? 'matrix(-1 0 0 1 400 0)' : undefined}>
      <path d={details} stroke="currentColor" strokeOpacity={0.6} strokeWidth={2} />
      <path d={body} stroke="currentColor" strokeWidth={4} />
    </g>
  )
}

/** The phone's screen during the shoot: a drawing around an example photo, not a capture. */
export async function GuidedScreen({ className }: { className?: string }) {
  const tr = await getTr()
  const { body, details } = OUTLINES.front34
  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-card bg-as-ink text-as-cream">
        <div className="relative aspect-[4/3]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/features/photo-guidee.webp"
            alt={tr('Écran des photos guidées : le gabarit d’une voiture vue de trois quarts avant, posé sur une citadine grise')}
            width={1100}
            height={825}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <svg viewBox="0 0 400 300" aria-hidden className="absolute inset-0 h-full w-full">
            <g fill="none" strokeLinejoin="round">
              <path d={body + details} stroke="#15171A" strokeOpacity={0.55} strokeWidth={4} />
              <path d={details} stroke="#fff" strokeOpacity={0.75} strokeWidth={1} />
              <path d={body} stroke="#fff" strokeWidth={2} />
            </g>
          </svg>
          <p className="absolute inset-x-0 top-3 text-center">
            <span className="inline-block rounded-card bg-emerald-800 px-3 py-1.5 text-sm font-semibold text-white">✓ {fr(tr('Bonne hauteur : prenez la photo'))}</span>
          </p>
        </div>
        <div className="px-4 py-4 sm:px-5">
          <p className="font-display text-xl font-extrabold">{tr('3/4 avant gauche')}</p>
          <p className="mt-1 text-sm text-as-cream/80">{fr(tr('Avancez vers le côté gauche : l’avant et tout le flanc doivent être visibles.'))}</p>
        </div>
      </div>
      <figcaption className={cn('mt-2 text-sm', SOFT)}>{fr(tr('L’écran de prise de vue, dessiné sur une photo d’exemple.'))}</figcaption>
    </figure>
  )
}

/** The seven outside angles and the seven inside views, each with its outline. */
export async function GuidedAngles({ className, level: Heading = 'h3' }: { className?: string; level?: 'h3' | 'h4' }) {
  const tr = await getTr()
  const tile = (shot: GuidedShot | InteriorShot, { body, details }: { body: string; details: string }) => (
    <li key={shot.id}>
      <svg viewBox="0 0 400 300" aria-hidden className="block w-full rounded-img border border-as-line bg-as-surface text-as-ink">
        <OutlinePaths body={body} details={details} mirrored={shot.mirrored} />
      </svg>
      <span className="mt-1.5 block text-sm leading-snug">{tr(shot.label)}</span>
    </li>
  )
  const GRID = 'mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-7'
  return (
    <div className={cn('space-y-10', className)}>
      <div>
        <Heading className="font-display text-[28px] font-extrabold leading-[1.05] text-as-ink">{tr('7 angles extérieurs')}</Heading>
        <p className={cn(NOTE, 'mt-1.5')}>{fr(tr('Un tour complet de la voiture, dans l’ordre où l’on marche.'))}</p>
        <ul className={GRID}>{GUIDED_SHOTS.map(s => tile(s, OUTLINES[s.view]))}</ul>
      </div>
      <div>
        <Heading className="font-display text-[28px] font-extrabold leading-[1.05] text-as-ink">{tr('7 vues intérieures')}</Heading>
        <p className={cn(NOTE, 'mt-1.5')}>{fr(tr('Du siège conducteur au siège passager, en passant par le compteur et le coffre.'))}</p>
        <ul className={GRID}>{INTERIOR_SHOTS.map(s => tile(s, INTERIOR_OUTLINES[s.view]))}</ul>
      </div>
    </div>
  )
}
