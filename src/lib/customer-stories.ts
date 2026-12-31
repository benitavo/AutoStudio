import type { Locale } from '@/i18n/routing-config'

/** Where the customer's words come from: the badge of their card. */
export type StorySource = 'video' | 'instagram' | 'message' | 'google' | 'community' | 'linkedin'

/**
 * A customer who agreed in writing to be quoted on the home page (the cards at its bottom, laid
 * out as videotour.ai shows its own).
 *
 * Never an invented or "example" entry: whatever is in this list is shown to visitors as a real
 * customer. `quote` is the customer's own words; the other languages are translations of them
 * (the card says so), never improvements. A figure appears only if they gave it.
 */
export interface CustomerStory {
  /** First name only, as they agreed to be shown (the card blurs the rest, as videotour.ai does). */
  name: string
  source: StorySource
  /** When they said it (YYYY-MM-DD), shown on the card; without it, a filmed story says so. */
  saidOn?: string
  stars: 1 | 2 | 3 | 4 | 5
  /** The language the customer spoke or wrote in. */
  writtenIn: Locale
  quote: Record<Locale, string>
  /**
   * A picture next to the words, in portrait (9:16, under public/temoignages/). It illustrates
   * what they said and is not their own screenshot or film: the card labels it « Illustration ».
   */
  media?: { src: string; alt: Record<Locale, string> }
  /** When they agreed in writing to be quoted with this text (YYYY-MM-DD). Not shown. */
  agreedOn: string
}

// Empty until real customers agree: the home page then shows no such section at all.
export const CUSTOMER_STORIES: readonly CustomerStory[] = []
