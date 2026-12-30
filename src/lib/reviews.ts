import { db } from '@/lib/db'
import { parseLocale } from '@/i18n/detect'
import type { Locale } from '@/i18n/routing-config'

export interface PublicTestimonial {
  id: string
  quote: string
  name: string
  role: string | null
  company: string | null
  location: string | null
  /** What changed for them, in their own words. */
  result: string | null
  stars: number
  /** The language it is written in: a review is shown as written, in every edition. */
  locale: Locale
}

/** Under this number of customers, an average says nothing: the reviews show, the rating doesn't. */
export const MIN_REVIEWS_FOR_RATING = 5

export interface ReviewSummary {
  /** One decimal, 1 to 5. */
  average: number
  /** Customers (workspaces), not reviews. */
  count: number
}

/** The average of the reviews given, always computed, never typed in. */
export function summarize(reviews: readonly { stars: number }[]): ReviewSummary | null {
  if (reviews.length < MIN_REVIEWS_FOR_RATING) return null
  const average = reviews.reduce((sum, r) => sum + r.stars, 0) / reviews.length
  return { average: Math.round(average * 10) / 10, count: reviews.length }
}

/** The reader's language first, the rest in the order given (latest first). */
export function forReader<T extends { locale: Locale }>(reviews: readonly T[], locale: Locale): T[] {
  return [...reviews.filter(r => r.locale === locale), ...reviews.filter(r => r.locale !== locale)]
}

// Real, admin-approved customer reviews only (see /app/review + /app/admin/reviews). The
// sections that show them, and the page /reviews, disappear while there are none: the invented
// placeholder quotes this used to pad with were presented to visitors as genuine customer reviews.
// One review per customer, the latest: a garage that writes twice does not count twice.
//
// The homepage and every auth page render these, so a database hiccup hides the testimonials
// instead of taking those pages down with it.
export async function getPublicTestimonials(): Promise<PublicTestimonial[]> {
  try {
    const approved = await db.review.findMany({
      where: { approved: true },
      orderBy: { createdAt: 'desc' },
      distinct: ['workspaceId'],
      select: { id: true, quote: true, displayName: true, role: true, company: true, location: true, result: true, stars: true, locale: true },
    })

    return approved.map(({ displayName, locale, ...r }) => ({ ...r, name: displayName, locale: parseLocale(locale) ?? 'fr' }))
  } catch (err) {
    console.error('[reviews] testimonials unavailable:', err)
    return []
  }
}
