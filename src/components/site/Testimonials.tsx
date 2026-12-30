import type { PublicTestimonial, ReviewSummary } from '@/lib/reviews'
import { cn } from '@/lib/utils'
import { TrackedLink } from '@/app/[locale]/(marketing)/_components/TrackedLink'
import { H2, NOTE } from '@/components/croquis/styles'
import { getTr } from '@/i18n/tr.server'
import type { Tr } from '@/i18n/tr-core'

// Real, admin-approved reviews only (src/lib/reviews.ts). With none, nothing here is rendered: no
// invented quote, rating or number of customers ever stands in for a real one.

const rating = (n: number, tr: Tr) => n.toLocaleString(tr.intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** The stars of a rating, filled to the tenth. `label` is what a screen reader says. */
export function Stars({ value, label, dark, className }: { value: number; label: string; dark?: boolean; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn('relative inline-block whitespace-nowrap leading-none', className)}>
      <span aria-hidden className={dark ? 'text-as-cream/25' : 'text-as-line'}>★★★★★</span>
      <span aria-hidden className={cn('absolute inset-y-0 left-0 overflow-hidden', dark ? 'text-as-action' : 'text-as-amber')} style={{ width: `${(value / 5) * 100}%` }}>★★★★★</span>
    </span>
  )
}

/** « 4,6/5 sur 12 avis de clients »: the computed average and the number of customers behind it. */
export async function RatingLine({ summary, dark, className }: { summary: ReviewSummary; dark?: boolean; className?: string }) {
  const tr = await getTr()
  const value = rating(summary.average, tr)
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-2.5 gap-y-1', className)}>
      <Stars value={summary.average} label={tr('{0} sur 5', [value])} dark={dark} className="text-xl" />
      <span>{tr('{0}/5 sur {1} avis de clients', [value, summary.count.toLocaleString(tr.intl)])}</span>
    </span>
  )
}

export async function ReviewList({ items, className }: { items: readonly PublicTestimonial[]; className?: string }) {
  const tr = await getTr()
  return (
    <ul className={cn('grid gap-x-10 gap-y-12', items.length > 1 && 'md:grid-cols-2', items.length > 2 && 'lg:grid-cols-3', className)}>
      {items.map(t => (
        <li key={t.id} className="min-w-0 border-l-2 border-as-action pl-5">
          <figure className="break-words">
            <Stars value={t.stars} label={tr('{0} sur 5', [t.stars])} />
            <div lang={t.locale}>
              {t.result && <p className="mt-2 font-display text-2xl font-extrabold leading-tight text-as-ink text-balance">{t.result}</p>}
              <blockquote className="mt-2 text-base leading-relaxed text-as-ink md:text-lg"><p>{tr('« {0} »', [t.quote])}</p></blockquote>
            </div>
            <figcaption className="mt-3 text-base">
              <span className="block font-semibold text-as-ink">{t.name}</span>
              <span className="block text-as-muted">{[t.role, t.company, t.location].filter(Boolean).join(', ')}</span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  )
}

/** The home's section: the rating, three reviews, and the way to all of them. */
export async function Testimonials({ items, summary }: { items: readonly PublicTestimonial[]; summary: ReviewSummary | null }) {
  if (items.length === 0) return null
  const tr = await getTr()
  const shown = items.slice(0, 3)
  return (
    <section id="avis" aria-labelledby="avis-title" className="py-14 md:py-16">
      <div className="page-container">
        <h2 id="avis-title" className={cn(H2, 'max-w-[14em]')}>{tr('Ils l’utilisent pour leurs annonces.')}</h2>
        {summary && <p className="mt-4 text-base text-as-ink md:text-xl"><RatingLine summary={summary} /></p>}
        <ReviewList items={shown} className="mt-10" />
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          <TrackedLink href="/reviews" ctaId="home_reviews" label="Lire tous les avis" location="home_reviews" className="btn btn-secondary">
            {tr('Lire tous les avis')}
          </TrackedLink>
          {shown.some(t => t.locale !== tr.locale) && <p className={cn(NOTE, 'text-as-muted')}>{tr('Chaque avis est montré dans la langue du client.')}</p>}
        </div>
      </div>
    </section>
  )
}
