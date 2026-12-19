import { cn } from '@/lib/utils'
import { Link } from '@/i18n/routing'
import { H2, H3, NOTE, RULE, SOFT, TEXT_LINK } from '@/components/croquis/styles'
import { getPublishedGuides } from '@/lib/guides'
import { getTr } from '@/i18n/tr.server'

// « Pour aller plus loin » (Florelis' guides block): three photo guides a dealer reads first; one
// not published (yet) is replaced by the newest others. Each edition shows its own language's guides
// (the picks are French slugs; the other languages show their newest).
const PICKS = ['photographier-voiture-pour-vendre', 'photo-annonce-voiture', 'changer-fond-photo-voiture']

export async function GuidesTeaser() {
  const tr = await getTr()
  const published = getPublishedGuides(tr.locale)
  const picked = PICKS.map(slug => published.find(g => g.frontmatter.slug === slug)).filter(g => g !== undefined)
  const guides = [...picked, ...published.filter(g => !picked.includes(g))].slice(0, 3).map(g => g.frontmatter)
  if (guides.length === 0) return null
  return (
    <section aria-labelledby="guides-home" className={cn('section-y', RULE)}>
      <div className="page-container">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 id="guides-home" className={H2}>{tr('Pour aller plus loin.')}</h2>
          <Link href="/guides" className={cn(TEXT_LINK, 'inline-flex min-h-11 items-center rounded-img text-base')}>{tr('Tous les guides photo')}</Link>
        </div>
        <ul className="grid gap-6 md:grid-cols-3">
          {guides.map(g => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="group flex h-full flex-col rounded-card border border-as-line bg-as-surface p-6 transition-colors hover:border-as-ink">
                <span className={NOTE}>{tr(g.categorie)}</span>
                <span className={cn(H3, 'mt-2 text-[22px] group-hover:underline group-hover:decoration-as-action group-hover:decoration-2 group-hover:underline-offset-4')}>{g.title}</span>
                <span className={cn('mt-2 line-clamp-3 text-sm', SOFT)}>{g.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
