import { notFound } from 'next/navigation'
import { NextIntlClientProvider, hasLocale } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { routing } from '@/i18n/routing'
import { RootDocument, rootMetadata } from '@/components/RootDocument'

export const metadata = rootMetadata

// A Vercel preview has no database, and the home page or the prices can't be built without one: a
// preview draws its pages on demand. In production a database out of reach must fail the build, so
// that the version online stays there rather than one with wrong prices.
export function generateStaticParams() {
  if (process.env.VERCEL_ENV === 'preview') return []
  return routing.locales.map((locale) => ({ locale }))
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params

  if (!hasLocale(routing.locales, locale)) {
    notFound()
  }

  // Required for static rendering of locale-specific routes
  setRequestLocale(locale)

  return (
    <RootDocument locale={locale} publicTexts>
      <NextIntlClientProvider>
        {children}
      </NextIntlClientProvider>
    </RootDocument>
  )
}
