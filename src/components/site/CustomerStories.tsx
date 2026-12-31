import Image from 'next/image'
import type { CustomerStory, StorySource } from '@/lib/customer-stories'
import { cn } from '@/lib/utils'
import { H2_HOME } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey, type Tr } from '@/i18n/tr-core'

// The named customers (src/lib/customer-stories.ts) at the bottom of the home, laid out as
// videotour.ai shows its own (31/12/2026): white cards in staggered columns on the paper, each with
// its first name (the rest blurred), where the words come from, the stars, the words, and a picture
// in a phone's shape. The pictures illustrate the words and say so. With no story, nothing renders.
// The avatar is the initial: a face only if it is the customer's own photo, never a generated one.

const SOURCE: Record<StorySource, { label: string; tone: string }> = {
  phone: { label: trKey('Appel client'), tone: 'bg-[#FDF0D5] text-[#7A4505]' },
  video: { label: trKey('Vidéo client'), tone: 'bg-[#FDF0D5] text-[#7A4505]' },
  instagram: { label: trKey('Instagram'), tone: 'bg-[#FCE7F1] text-[#8A1F55]' },
  message: { label: trKey('Message'), tone: 'bg-[#E4F5EA] text-[#1D6B3A]' },
  google: { label: trKey('Avis Google'), tone: 'bg-[#E6EEFC] text-[#1F4FA8]' },
  community: { label: trKey('Communauté revendeurs'), tone: 'bg-[#E9E7FB] text-[#4433A6]' },
  linkedin: { label: trKey('LinkedIn'), tone: 'bg-[#E1EEF7] text-[#0B5A8E]' },
}

// The avatar has no face (none was given): a tint drawn from the name, always the same for one name.
const AVATAR = ['bg-[#E8D9C0]', 'bg-[#D6DEE8]', 'bg-[#DCE6D3]', 'bg-[#EAD4D0]', 'bg-[#DDD6EA]', 'bg-[#E6E0CC]']
const avatarOf = (name: string) => AVATAR[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length]

const dateOf = (iso: string, tr: Tr) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(tr.intl, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function StarsRow({ value, label }: { value: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="block text-[15px] leading-none tracking-[0.08em]">
      <span aria-hidden className="text-as-action">{'★'.repeat(value)}</span>
      <span aria-hidden className="text-as-line">{'★'.repeat(5 - value)}</span>
    </span>
  )
}

async function StoryCard({ story }: { story: CustomerStory }) {
  const tr = await getTr()
  const source = SOURCE[story.source]
  const when = story.saidOn ? dateOf(story.saidOn, tr) : story.source === 'video' ? tr('Retour filmé') : null
  return (
    <li className="mb-5 break-inside-avoid">
      <figure className="rounded-2xl border border-as-line bg-as-surface p-5 shadow-[0_1px_2px_rgba(21,23,26,0.04),0_8px_24px_-12px_rgba(21,23,26,0.12)]">
        <figcaption className="flex items-center gap-3">
          <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full font-display text-lg font-extrabold text-as-ink/70', avatarOf(story.name))}>
            {story.name.charAt(0)}
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-as-ink">{story.name}</span>
              {/* The family name stays private, as on videotour.ai: a blur, not a letter of it. */}
              <span aria-hidden className="h-3 w-12 rounded-full bg-as-line blur-[2px]" />
              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4', source.tone)}>{tr(source.label)}</span>
            </span>
            {when && <span className="mt-0.5 block text-xs text-as-muted">{when}</span>}
          </span>
        </figcaption>
        <div className="mt-3"><StarsRow value={story.stars} label={tr('{0} sur 5', [story.stars])} /></div>
        <blockquote className="mt-3 text-[15px] leading-relaxed text-as-ink">
          <p>{fr(story.quote[tr.locale])}</p>
        </blockquote>
        {story.writtenIn !== tr.locale && <p className="mt-2 text-xs text-as-muted">{tr('Témoignage traduit')}</p>}
        {story.media && (
          <div className="relative mx-auto mt-5 aspect-[9/16] w-[62%] max-w-[220px] overflow-hidden rounded-[18px] bg-as-night shadow-[0_12px_28px_-12px_rgba(11,12,15,0.55)] ring-1 ring-as-ink/10">
            <Image src={story.media.src} alt={story.media.alt[tr.locale]} fill sizes="220px" quality={70} className="object-cover" />
            <span className="absolute left-2 top-2 rounded-full bg-as-night/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-as-cream backdrop-blur-sm">
              {tr('Illustration')}
            </span>
          </div>
        )}
      </figure>
    </li>
  )
}

export async function CustomerStories({ items }: { items: readonly CustomerStory[] }) {
  if (items.length === 0) return null
  const tr = await getTr()
  // The average of the stars given, never a figure from elsewhere.
  const average = items.reduce((a, s) => a + s.stars, 0) / items.length
  const averageText = average.toLocaleString(tr.intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (
    <section id="temoignages" aria-labelledby="temoignages-title" className="section-y bg-as-cream">
      <div className="page-container">
        <h2 id="temoignages-title" className={cn(H2_HOME, 'mx-auto max-w-[14em] text-center text-as-ink')}>
          {tr('Ils promeuvent leurs voitures avec VirtuAuto.')}
        </h2>
        <p className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-as-ink md:text-base">
          <StarsRow value={Math.round(average)} label={tr('{0} sur 5', [averageText])} />
          {tr('{0}/5 sur {1} témoignages', [averageText, items.length])}
        </p>
        <p className="mx-auto mt-2 max-w-[40em] text-center text-sm text-as-muted text-balance md:text-base">
          {fr(tr('Retours de revendeurs qui créent leurs photos studio et vidéos de présentation avec VirtuAuto.'))}
        </p>
        <ul className="mx-auto mt-12 max-w-[1080px] columns-1 gap-5 sm:columns-2 lg:columns-3">
          {items.map(s => <StoryCard key={`${s.name}-${s.agreedOn}`} story={s} />)}
        </ul>
      </div>
    </section>
  )
}
