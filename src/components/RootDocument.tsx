import type { Metadata } from 'next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Providers } from '@/components/Providers'
import { BrandStorageMigration } from '@/components/BrandStorageMigration'
import { ChunkReloadGuard } from '@/components/ChunkReloadGuard'
import { TranslationGuard } from '@/components/TranslationGuard'
import { ConsentEarlyMark } from '@/components/consent/ConsentEarlyMark'
import { SITE_URL } from '@/lib/site-config'
import { archivo, inter } from '@/lib/fonts'
import { TrProvider } from '@/i18n/tr'
import { loadUiMessages } from '@/i18n/ui-messages'
import type { Locale } from '@/i18n/routing-config'
import PUBLIC_KEYS from '@/i18n/public-texts.json'
import '@/app/globals.css'

// The document of every page, given by each of the four root layouts: src/app/[locale] (public site),
// (auth), app and v. There is no single src/app/layout.tsx on purpose: it cannot know the language in
// the address, and asking for it (getLocale) read the request's headers, which stopped every public
// page from being prerendered (30/12/2026: each visit recomputed the page, half a second or more).

export const rootMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'VirtuAuto : vos photos de voitures en photos de showroom',
    template: '%s | VirtuAuto',
  },
  description:
    "VirtuAuto remplace l'arrière-plan des photos de votre stock véhicules par un décor professionnel en quelques secondes, et en tire des vidéos prêtes à publier pour vos annonces et vos réseaux.",
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  // Meta Business domain verification — rendered server-side via Next's Metadata API,
  // so it's present in the initial HTML <head> rather than injected by client JS
  // (Meta explicitly requires the former; the latter fails verification). The token is
  // tied to one domain, so it comes from the environment of the deployment serving it.
  ...(process.env.FACEBOOK_DOMAIN_VERIFICATION
    ? { verification: { other: { 'facebook-domain-verification': process.env.FACEBOOK_DOMAIN_VERIFICATION } } }
    : {}),
}

/**
 * `publicTexts`: only the texts the public site's client components show go to the browser
 * (public-texts.json, written by scripts/check-translations.ts --write), not the whole application's.
 */
export async function RootDocument({ locale, publicTexts = false, children }: { locale: Locale; publicTexts?: boolean; children: React.ReactNode }) {
  const all = await loadUiMessages(locale)
  const messages = publicTexts ? Object.fromEntries(PUBLIC_KEYS.flatMap(k => (k in all ? [[k, all[k]]] : []))) : all
  return (
    <html lang={locale} className={`${inter.variable} ${archivo.variable}`} suppressHydrationWarning>
      {/* eslint-disable-next-line @next/next/no-head-element -- the App Router document, not a page */}
      <head>
        {/* Both before anything hydrates: a stale-deploy chunk error reloads the page once, and
            a browser translator no longer crashes React (see each component). */}
        <ChunkReloadGuard />
        <TranslationGuard />
        {/* Before the consent is read. */}
        <BrandStorageMigration />
        <ConsentEarlyMark />
        {/* Warms up the TCP+TLS handshake ahead of time for third-party origins the site
            actually loads (PostHog, Meta Pixel) — each is still deferred/lazy on
            its own terms, this just means the connection is already half-open by the time
            they're needed instead of paying that cost cold. */}
        {process.env.NEXT_PUBLIC_POSTHOG_KEY && (
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com'} />
        )}
        {process.env.NEXT_PUBLIC_META_PIXEL_ID && <link rel="preconnect" href="https://connect.facebook.net" />}
      </head>
      <body className="bg-as-cream text-as-ink antialiased">
        <TrProvider locale={locale} messages={messages}>
          <Providers>{children}</Providers>
        </TrProvider>
        {/* Its script is served by Vercel's edge (/_vercel/speed-insights): anywhere else,
            `next start` on a developer's machine included, it is a 404 and a console error. */}
        {process.env.VERCEL && <SpeedInsights />}
      </body>
    </html>
  )
}
