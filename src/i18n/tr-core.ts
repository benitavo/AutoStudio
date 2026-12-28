// The interface's texts outside the home page. The French text is the key, written where it is
// shown: tr('Mes rendus'), tr('Il reste {0} crédits', [n]). The other languages are dictionaries
// from that French text (messages/ui/*.json, checked by scripts/check-translations.ts); a text
// missing from one shows in French rather than breaking. The same lookup translates the French
// messages the API routes answer with. The home page keeps next-intl's keys (messages/*.json).
import type { Locale } from './routing-config'

export type UiMessages = Record<string, string>

export interface Tr {
  (french: string, args?: readonly unknown[]): string
  locale: Locale
  /** BCP 47 tag for Intl: dates, numbers, currencies. */
  intl: string
}

/**
 * Marks a French text kept in a list or a table and translated later with tr(variable): it returns
 * the text unchanged, and scripts/check-translations.ts checks it like a tr('…').
 */
export function trKey<T extends string>(french: T): T {
  return french
}

export const INTL: Record<Locale, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', pt: 'pt-PT', it: 'it-IT', de: 'de-DE' }

export function makeTr(locale: Locale, messages: UiMessages): Tr {
  const tr = (french: string, args?: readonly unknown[]) => {
    const text = messages[french] ?? french
    // `false`, null and undefined show as nothing, as they do in JSX.
    return args ? text.replace(/\{(\d)\}/g, (_, i) => { const v = args[+i]; return v === false || v == null ? '' : String(v) }) : text
  }
  return Object.assign(tr, { locale, intl: INTL[locale] })
}
