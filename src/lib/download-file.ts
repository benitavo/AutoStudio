// Browser-only: saves a file under a name of our own.

export function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Not at once: Safari starts reading the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

// Fetched first, because a browser ignores the `download` attribute of a link to another site
// (the renders live on Vercel Blob) and would open the picture instead of saving it. Works for
// `data:` URIs too. Throws when the file cannot be read.
export async function downloadUrlAsFile(url: string, filename: string): Promise<void> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`download: ${res.status}`)
  saveBlob(await res.blob(), filename)
}

/** A downloaded render is kept past the 30-day purge (api/cron/purge-expired-renders). */
export function markDownloaded(photoId: string) {
  fetch(`/api/photos/${photoId}/mark-downloaded`, { method: 'POST', keepalive: true }).catch(() => {})
}

/** One render saved, and kept from the purge, wherever it is downloaded from. */
export async function downloadRender(render: { id: string; url: string; filename: string }): Promise<void> {
  try {
    await downloadUrlAsFile(render.url, render.filename)
  } catch (err) {
    if (render.url.startsWith('data:')) throw err
    // Vercel Blob serves the same file as an attachment with ?download=1.
    window.location.assign(`${render.url}${render.url.includes('?') ? '&' : '?'}download=1`)
  }
  markDownloaded(render.id)
}
