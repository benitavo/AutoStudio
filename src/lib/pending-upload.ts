// The photo dropped on the home page before any account (ported from Florelis' editor-draft.ts).
// It waits in this browser's IndexedDB while the visitor signs up or signs in, and the editor
// opens it once: takePendingUpload reads and deletes it. A day old it is stale, so a photo dropped
// and abandoned does not open over a later visit. Browser only: every function resolves and never
// throws, so private browsing without IndexedDB (or Node) simply stores nothing.

// Keeps the site's former name: renaming it would lose the photos waiting for a sign-up.
const DB_NAME = 'autostudio'
const STORE = 'pending'
const PENDING_KEY = 'landing:upload'
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000

interface PendingUpload { file: Blob; name: string; type: string; at: number }

export function isFreshPending(value: unknown, now: number = Date.now()): value is PendingUpload {
  const v = value as PendingUpload | undefined
  return !!v && v.file instanceof Blob && typeof v.at === 'number' && now - v.at < PENDING_MAX_AGE_MS
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

/** Keeps the photo for the editor; false where the browser cannot store it (sign-up goes on all the same). */
export async function putPendingUpload(file: File): Promise<boolean> {
  try {
    const value: PendingUpload = { file, name: file.name, type: file.type, at: Date.now() }
    await withStore('readwrite', store => store.put(value, PENDING_KEY))
    return true
  } catch {
    return false
  }
}

export async function hasPendingUpload(): Promise<boolean> {
  try {
    return isFreshPending(await withStore<unknown>('readonly', store => store.get(PENDING_KEY)))
  } catch {
    return false
  }
}

/** The photo dropped on the home page, once: it is deleted as it is read, fresh or not. */
export async function takePendingUpload(): Promise<File | null> {
  try {
    const value = await withStore<unknown>('readonly', store => store.get(PENDING_KEY))
    if (value === undefined) return null
    await withStore('readwrite', store => store.delete(PENDING_KEY))
    if (!isFreshPending(value)) return null
    return value.file instanceof File ? value.file : new File([value.file], value.name, { type: value.type })
  } catch {
    return null
  }
}
