// The editor's work, kept in the browser while the customer pays on Stripe: photos, background,
// instructions, renders, and the action the credits ran out on. Saved when Checkout opens and read
// once on the way back, so paying never costs the work that made them pay.
//
// IndexedDB rather than localStorage: five phone photos do not fit there. Keyed by user, so two
// accounts on one computer never see each other's work. Every function is a no-op where storage is
// unavailable (private window): the payment goes ahead all the same.

export type PendingAction = 'generate' | 'retouch'

export interface EditorDraft {
  files: File[]
  backgroundSlug: string
  characteristics: string
  retouchText: string
  versions: { id: string; url: string; kind: 'generate' | 'retouch'; processingMs?: number; photo?: number }[]
  selectedIdx: number | null
  action: PendingAction
}

// Photos as bytes, not as Files: a Blob read back from IndexedDB stays tied to its record, and
// WebKit fails every read of it once the record is deleted.
interface StoredDraft extends Omit<EditorDraft, 'files'> {
  files: { name: string; type: string; bytes: ArrayBuffer }[]
  at: number
}

// Keeps the site's former name: renaming it would lose the work of whoever is paying right then.
const DB_NAME = 'autostudio-editor'
const STORE = 'drafts'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'))
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Resolves once the transaction is committed, not when the request succeeds: the page leaves for
// Stripe right after a write.
async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(STORE, mode)
      const request = run(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    database.close()
  }
}

export async function saveDraft(userId: string, draft: EditorDraft): Promise<boolean> {
  try {
    const files = await Promise.all(draft.files.map(async f => ({ name: f.name, type: f.type, bytes: await f.arrayBuffer() })))
    const stored: StoredDraft = { ...draft, files, at: Date.now() }
    await withStore('readwrite', store => store.put(stored, userId))
    return true
  } catch {
    return false
  }
}

/** The saved work, once: deleted as it is read, so the pending action can never run twice. */
export async function takeDraft(userId: string): Promise<EditorDraft | null> {
  try {
    const stored = await withStore<StoredDraft | undefined>('readonly', store => store.get(userId))
    if (!stored) return null
    await withStore('readwrite', store => store.delete(userId))
    if (Date.now() - stored.at > MAX_AGE_MS) return null
    const { backgroundSlug, characteristics, retouchText, versions, selectedIdx, action } = stored
    return {
      backgroundSlug, characteristics, retouchText, versions, selectedIdx, action,
      files: stored.files.map(f => new File([f.bytes], f.name, { type: f.type })),
    }
  } catch {
    return null
  }
}
