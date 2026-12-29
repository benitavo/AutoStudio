import type { CustomerStory } from '@/lib/customer-stories'
import { cn } from '@/lib/utils'
import { H2, NOTE, RULE } from '@/components/croquis/styles'
import { getTr } from '@/i18n/tr.server'

// Three named customers, in every language (src/lib/customer-stories.ts): the result first, then
// their words and who they are. With none, nothing is rendered.
export async function CustomerStories({ items }: { items: readonly CustomerStory[] }) {
  if (items.length === 0) return null
  const tr = await getTr()
  const shown = items.slice(0, 3)
  return (
    <section id="temoignages" aria-labelledby="temoignages-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <h2 id="temoignages-title" className={cn(H2, 'max-w-[14em]')}>{tr('Ils l’utilisent pour leurs annonces.')}</h2>
        <ul className={cn('mt-10 grid gap-10', shown.length === 2 && 'md:grid-cols-2', shown.length === 3 && 'md:grid-cols-3')}>
          {shown.map(s => (
            <li key={`${s.name}-${s.company}`} className="border-l-2 border-as-action pl-5">
              <figure>
                <p className="font-display text-2xl font-extrabold leading-tight text-as-ink text-balance">{s.result[tr.locale]}</p>
                <blockquote className="mt-3 text-base leading-relaxed text-as-ink md:text-lg">
                  <p>{tr('« {0} »', [s.quote[tr.locale]])}</p>
                </blockquote>
                <figcaption className="mt-4 text-base">
                  <span className="block font-semibold text-as-ink">{s.name}</span>
                  <span className="block text-as-muted">{[s.company, s.city].filter(Boolean).join(', ')}</span>
                  {s.writtenIn !== tr.locale && <span className={cn(NOTE, 'mt-1 block text-as-muted')}>{tr('Témoignage traduit')}</span>}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
