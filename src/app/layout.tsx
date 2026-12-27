import type { Metadata } from 'next'
import { getLocale } from 'next-intl/server'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Providers } from '@/components/Providers'
import { BrandStorageMigration } from '@/components/BrandStorageMigration'
import { ChunkReloadGuard } from '@/components/ChunkReloadGuard'
import { TranslationGuard } from '@/components/TranslationGuard'
import { ConsentEarlyMark } from '@/components/consent/ConsentEarlyMark'
import { SITE_URL, CALENDLY_URL } from '@/lib/site-config'
import { archivo, inter } from '@/lib/fonts'
import { TrProvider } from '@/i18n/tr'
import { loadUiMessages } from '@/i18n/ui-messages'
import { parseLocale } from '@/i18n/detect'
import './globals.css'

export const metadata: Metadata = {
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

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = parseLocale(await getLocale()) ?? 'fr'
  const messages = await loadUiMessages(locale)
  return (
    <html lang={locale} className={`${inter.variable} ${archivo.variable}`} suppressHydrationWarning>
      <head>
        {/* Both before anything hydrates: a stale-deploy chunk error reloads the page once, and
            a browser translator no longer crashes React (see each component). */}
        <ChunkReloadGuard />
        <TranslationGuard />
        {/* Before the consent is read. */}
        <BrandStorageMigration />
        <ConsentEarlyMark />
        {/* Warms up the TCP+TLS handshake ahead of time for third-party origins the site
            actually loads (PostHog, Meta Pixel, Calendly) — each is still deferred/lazy on
            its own terms, this just means the connection is already half-open by the time
            they're needed instead of paying that cost cold. */}
        {process.env.NEXT_PUBLIC_POSTHOG_KEY && (
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com'} />
        )}
        {process.env.NEXT_PUBLIC_META_PIXEL_ID && <link rel="preconnect" href="https://connect.facebook.net" />}
        {CALENDLY_URL && <link rel="preconnect" href="https://calendly.com" />}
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
