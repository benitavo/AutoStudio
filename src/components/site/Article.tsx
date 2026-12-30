import type { ReactNode } from 'react'
import Image from 'next/image'
import { Link } from '@/i18n/routing'
import { cn } from '@/lib/utils'
import { fr } from '@/lib/typo'

// The pieces shared by the blog, the photo guides and the user guide: breadcrumbs, an article's
// header and the cards of an index. Light pages, one reading column.

export function Breadcrumbs({ items, label = "Fil d'Ariane" }: { items: { href?: string; label: string }[]; label?: string }) {
  return (
    <nav aria-label={label} className="text-sm text-as-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((item, i) => (
          <li key={item.label} className="flex min-w-0 items-center gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {item.href ? (
              <Link href={item.href} className="hover:text-ink hover:underline">{item.label}</Link>
            ) : (
              <span aria-current="page" className="truncate text-as-ink">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function ArticleHeader({
  breadcrumbs,
  category,
  title,
  description,
  meta,
  image,
  breadcrumbLabel,
}: {
  breadcrumbs: { href?: string; label: string }[]
  breadcrumbLabel?: string
  category?: string
  title: string
  description: string
  meta: ReactNode
  image?: { src: string; alt: string; caption?: string }
}) {
  return (
    <header>
      <Breadcrumbs items={breadcrumbs} label={breadcrumbLabel} />
      {category && <p className="mt-8 text-sm font-semibold text-as-amber">{category}</p>}
      <h1 className={cn('font-display text-[clamp(2.25rem,5vw,3.75rem)] font-extrabold leading-[1.0] text-ink', category ? 'mt-2' : 'mt-8')}>
        {fr(title)}
      </h1>
      <p className="mt-5 text-lg leading-relaxed text-as-muted">{fr(description)}</p>
      <div className="mt-6 border-y border-as-line py-4 text-sm text-as-muted">{meta}</div>
      {image && (
        <figure className="mt-10">
          <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-as-surface">
            <Image src={image.src} alt={image.alt} fill priority sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
          </div>
          {image.caption && <figcaption className="mt-3 text-sm leading-relaxed text-as-muted">{fr(image.caption)}</figcaption>}
        </figure>
      )}
    </header>
  )
}

export function ArticleCard({
  href,
  image,
  title,
  description,
  meta,
  headingLevel: H = 'h3',
}: {
  href: string
  image: ReactNode
  title: string
  description: string
  meta: string
  headingLevel?: 'h2' | 'h3'
}) {
  return (
    <Link href={href} className="group flex h-full flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-as-surface">{image}</div>
      <H className="mt-4 text-lg font-bold leading-snug text-ink group-hover:underline group-hover:decoration-as-action group-hover:decoration-2 group-hover:underline-offset-4">
        {fr(title)}
      </H>
      <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-as-muted">{fr(description)}</p>
      <p className="mt-3 text-sm text-as-muted">{meta}</p>
    </Link>
  )
}

/** « À lire aussi », under an article or a guide. */
export function RelatedArticles({ title, items }: { title: string; items: { href: string; title: string; description: string; meta: string; image: ReactNode }[] }) {
  if (items.length === 0) return null
  return (
    <aside aria-labelledby="a-lire-aussi" className="border-t border-as-line bg-as-surface py-16">
      <div className="page-container">
        <h2 id="a-lire-aussi" className="font-display text-[1.875rem] font-extrabold text-ink">{title}</h2>
        <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-3">
          {items.map(item => <li key={item.href}><ArticleCard {...item} /></li>)}
        </ul>
      </div>
    </aside>
  )
}

export function formatDateFr(iso: string) {
  return formatDate(iso, 'fr-FR')
}

/** A date written out in a language (BCP 47 tag, tr.intl): « 17 décembre 2026 », "17 December 2026". */
export function formatDate(iso: string, intl: string) {
  return new Date(iso).toLocaleDateString(intl, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
