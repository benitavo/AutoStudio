import { safeCallback } from './safe-callback'

/** Where a new account goes: the page asked for before signing up, else making photos, which is what
 *  the free credits pay (a video costs more than them). */
export function afterSignup(callbackUrl: string | null): string {
  const asked = safeCallback(callbackUrl)
  return asked === '/app' || asked === '/app/create' ? '/app/create?goal=photos' : asked
}
