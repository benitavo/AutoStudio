'use client'

import { TrProvider } from '@/i18n/tr'
import type { Locale } from '@/i18n/routing-config'
import type { UiMessages } from '@/i18n/tr-core'

// The page arrives from the server as a lazy node: a component stands between it and the DOM element
// around it, or React sometimes gives up on the server's HTML (AppLayoutClient, PageContent).
function PageContent({ children }: { children: React.ReactNode }) {
  return children
}

/** The page in the dealer's language, whatever the visitor's. */
export function CarShell({ locale, messages, children }: { locale: Locale; messages: UiMessages; children: React.ReactNode }) {
  return (
    <TrProvider locale={locale} messages={messages}>
      <div lang={locale} className="min-h-screen bg-as-cream text-as-ink"><PageContent>{children}</PageContent></div>
    </TrProvider>
  )
}
