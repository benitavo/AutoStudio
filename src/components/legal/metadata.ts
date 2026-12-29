import type { Metadata } from 'next'
import { alternatesFor, asLocale } from '@/lib/content-seo'

export interface LegalParams { params: Promise<{ locale: string }> }

/** Title, canonical URL and hreflang of a legal page, written in French and in German. */
export function legalMetadata(path: string, texts: Record<'fr' | 'de', { title: string; description: string }>) {
  return async ({ params }: LegalParams): Promise<Metadata> => {
    // The other languages redirect to the French page (middleware.ts).
    const locale = asLocale((await params).locale) === 'de' ? 'de' : 'fr'
    return { ...texts[locale], alternates: alternatesFor(locale, { fr: path, de: path }) }
  }
}
