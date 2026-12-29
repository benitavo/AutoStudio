import type { Locale } from '@/i18n/routing-config'

/**
 * A customer who agreed in writing to be quoted on the home page: name, company and result.
 *
 * Never an invented or "example" entry: whatever is in this list is shown to visitors as a real
 * customer. `quote` and `result` are the customer's own words and figures; the other languages are
 * translations of them (the page says so), never improvements.
 */
export interface CustomerStory {
  name: string
  company: string
  city?: string
  /** The language the customer wrote in. */
  writtenIn: Locale
  /** What changed for them, in a few words, with a figure only if they gave it. */
  result: Record<Locale, string>
  quote: Record<Locale, string>
  /** When they agreed in writing to be quoted with this text (YYYY-MM-DD). Not shown. */
  agreedOn: string
}

// Empty until real customers agree: the home page then shows no such section at all.
export const CUSTOMER_STORIES: readonly CustomerStory[] = []
