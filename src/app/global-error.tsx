'use client'

import { useEffect, useState } from 'react'
import { captureClientException } from '@/lib/analytics/client'
import { LOCALE_COOKIE, parseLocale } from '@/i18n/detect'
import { localizedPath, splitLocale, type Locale } from '@/i18n/routing-config'

// This page stands outside every provider: its few texts are kept here rather than in messages/ui.
const TEXTS: Record<Locale, { title: string; body: string; retry: string; home: string }> = {
  fr: { title: 'Une erreur est survenue', body: 'Réessayez, ou revenez à l’accueil si le problème persiste.', retry: 'Réessayer', home: 'Retour à l’accueil' },
  en: { title: 'Something went wrong', body: 'Try again, or go back to the home page if the problem persists.', retry: 'Try again', home: 'Back to the home page' },
  es: { title: 'Se ha producido un error', body: 'Inténtelo de nuevo o vuelva a la página de inicio si el problema continúa.', retry: 'Reintentar', home: 'Volver al inicio' },
  pt: { title: 'Ocorreu um erro', body: 'Tente novamente ou volte à página inicial se o problema persistir.', retry: 'Tentar novamente', home: 'Voltar à página inicial' },
  it: { title: 'Si è verificato un errore', body: 'Riprovi oppure torni alla home page se il problema persiste.', retry: 'Riprova', home: 'Torna alla home page' },
  de: { title: 'Ein Fehler ist aufgetreten', body: 'Versuchen Sie es erneut oder kehren Sie zur Startseite zurück, wenn das Problem bestehen bleibt.', retry: 'Erneut versuchen', home: 'Zur Startseite' },
}

/** The language in the address, else (sign-in pages, the app) the one kept in the cookie. */
function currentLocale(): Locale {
  const [locale] = splitLocale(window.location.pathname)
  if (locale !== 'fr') return locale
  const kept = document.cookie.split('; ').find(c => c.startsWith(`${LOCALE_COOKIE}=`))
  return parseLocale(kept?.slice(LOCALE_COOKIE.length + 1)) ?? 'fr'
}

// The site's colours and buttons (tailwind.config.ts, globals.css) written inline: whatever broke the
// layout may have taken the stylesheet with it.
const BUTTON = { display: 'inline-flex', alignItems: 'center', minHeight: 44, boxSizing: 'border-box', padding: '10px 20px', borderRadius: 4, border: '1px solid transparent', font: 'inherit', fontSize: 15, fontWeight: 600, color: '#15171A', textDecoration: 'none', cursor: 'pointer' } as const

// Next.js only invokes global-error.tsx for errors thrown above the root layout (it
// replaces the whole document, hence the html/body tags) — this is the last-resort
// catch-all for PostHog Error Tracking on the client. Route-level error.tsx boundaries
// elsewhere in the app should call posthog.captureException(error) the same way.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  // French first, as the server writes it: the address and the cookie are read once in the browser.
  const [locale, setLocale] = useState<Locale>('fr')
  useEffect(() => setLocale(currentLocale()), [])
  useEffect(() => {
    captureClientException(error)
  }, [error])
  const text = TEXTS[locale]

  return (
    <html lang={locale}>
      <body style={{ margin: 0, background: '#F2EFE6', color: '#15171A', fontFamily: 'system-ui, sans-serif' }}>
        <title>{`${text.title} | VirtuAuto`}</title>
        <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, minHeight: '100vh', boxSizing: 'border-box', padding: 24, textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.1, fontWeight: 800 }}>{text.title}</h1>
          <p style={{ margin: 0, maxWidth: 440, lineHeight: 1.5, color: '#4A4F57' }}>{text.body}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 8 }}>
            <button type="button" onClick={reset} style={{ ...BUTTON, background: '#F2A93B' }}>{text.retry}</button>
            {/* A full page load: the application that failed is left behind. */}
            <a href={localizedPath('/', locale)} style={{ ...BUTTON, borderColor: 'rgba(21, 23, 26, 0.2)' }}>{text.home}</a>
          </div>
        </main>
      </body>
    </html>
  )
}
