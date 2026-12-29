// The phone number asked at sign-up, as on Florelis: dealers are reached by phone far more than by
// email. Kept as typed, only cleaned: the country is unknown, so a French « 06 12 34 56 78 » stays
// 0612345678 rather than being guessed into +33. Pure: shared by the form, the routes and the app.

/** A number cleaned to digits with an optional leading +, or null when it cannot be a phone number. */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || !/^[+\d\s.\-/()]+$/.test(trimmed)) return null
  let cleaned = trimmed.replace(/[\s.\-/()]/g, '')
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`
  if (cleaned.lastIndexOf('+') > 0) return null
  const digits = cleaned.replace('+', '')
  // E.164 allows 15 digits; no national number is shorter than 8 with its trunk prefix.
  return digits.length < 8 || digits.length > 15 ? null : cleaned
}

/**
 * From when an account must have given its number. Older accounts are never asked. Accounts made
 * with Google never see the sign-up form, so the app asks them once (PhoneGate).
 */
export const PHONE_REQUIRED_SINCE = new Date('2026-12-12T00:00:00Z')

export function needsPhone(user: { phone: string | null; createdAt: Date }): boolean {
  return !user.phone && user.createdAt >= PHONE_REQUIRED_SINCE
}

/** A stored number as it is read aloud, where we know how: France and Portugal. Others as stored. */
export function displayPhone(phone: string): string {
  const pairs = (s: string) => s.replace(/(\d{2})(?=\d)/g, '$1 ')
  if (/^\+33[1-9]\d{8}$/.test(phone)) return `+33 ${phone[3]} ${pairs(phone.slice(4))}`
  if (/^0[1-9]\d{8}$/.test(phone)) return pairs(phone)
  if (/^\+351\d{9}$/.test(phone)) return `+351 ${phone.slice(4, 7)} ${phone.slice(7, 10)} ${phone.slice(10)}`
  return phone
}
