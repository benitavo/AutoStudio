// The film being prepared (src/app/app/video/studio), kept on this device until it is made: closing
// the tab, or coming back the next day, loses nothing. Browser only.

const DRAFT_KEY = 'virtuauto-studio-draft'
/** The pictures themselves are erased after 30 days: an older draft would open empty. */
const MAX_AGE_MS = 14 * 24 * 3600 * 1000

export const draftKeyOf = (vehicleId?: string) => (vehicleId ? `${DRAFT_KEY}-${vehicleId}` : DRAFT_KEY)

export function readDraft<T extends { userId: string }>(key: string, userId: string): T | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null') as (T & { savedAt?: number }) | null
    return kept?.userId === userId && Date.now() - (kept.savedAt ?? 0) < MAX_AGE_MS ? kept : null
  } catch { return null }
}
export function writeDraft<T extends { userId: string }>(key: string, draft: T) {
  try { localStorage.setItem(key, JSON.stringify({ ...draft, savedAt: Date.now() })) } catch { /* private mode: nothing kept */ }
}
export function dropDraft(key: string) {
  try { localStorage.removeItem(key) } catch { /* nothing was kept */ }
}
