'use client'

import { createContext, useContext, useMemo } from 'react'
import { makeTr, type Tr, type UiMessages } from './tr-core'
import type { Locale } from './routing-config'

const TrContext = createContext<Tr>(makeTr('fr', {}))

// Mounted by the root layout with the page's language. Changing language is a full page load
// (LanguageSelect), so it never has to change under a mounted page.
export function TrProvider({ locale, messages, children }: { locale: Locale; messages: UiMessages; children: React.ReactNode }) {
  const tr = useMemo(() => makeTr(locale, messages), [locale, messages])
  return <TrContext.Provider value={tr}>{children}</TrContext.Provider>
}

/** The interface's texts in a client component (see tr-core.ts). */
export function useTr(): Tr {
  return useContext(TrContext)
}
