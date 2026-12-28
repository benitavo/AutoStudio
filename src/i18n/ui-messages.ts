import type { Locale } from './routing-config'
import type { UiMessages } from './tr-core'

/** The dictionary of a language; French needs none. */
export async function loadUiMessages(locale: Locale): Promise<UiMessages> {
  switch (locale) {
    case 'en': return (await import('../../messages/ui/en.json')).default
    case 'es': return (await import('../../messages/ui/es.json')).default
    case 'pt': return (await import('../../messages/ui/pt.json')).default
    case 'it': return (await import('../../messages/ui/it.json')).default
    case 'de': return (await import('../../messages/ui/de.json')).default
    default: return {}
  }
}
