import { getLocale } from 'next-intl/server'
import { makeTr, type Tr } from './tr-core'
import { loadUiMessages } from './ui-messages'
import { parseLocale } from './detect'
import type { Locale } from './routing-config'

/** The interface's texts in a server component, an API route or an email (see tr-core.ts). */
export async function getTr(locale?: Locale): Promise<Tr> {
  const l = locale ?? parseLocale(await getLocale()) ?? 'fr'
  return makeTr(l, await loadUiMessages(l))
}
