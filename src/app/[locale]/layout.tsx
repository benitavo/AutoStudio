import { notFound } from 'next/navigation'
import { NextIntlClientProvider, hasLocale } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { routing } from '@/i18n/routing'
import { RootDocument, rootMetadata } from '@/components/RootDocument'

export const metadata = rootMetadata

export function generateStaticParams() {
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
