// Asking for a render from a phone. The answer takes half a minute or more, and a phone drops the
// request meanwhile: another application in front, the screen off, wifi giving way to 4G. The
// server goes on all the same, stores the render and keeps the credit, while the editor used to
// say « Connexion au serveur impossible » and send the photo again, as a second paid render
// (2026-12-25). The browser now names the render before asking for it: once the connection is
// lost it asks after that name, and a repeated request finds the render already there.
// No import, so that scripts/check-render-request.ts runs it with a fake network.

const RENDER_ID = /^r[0-9a-f]{32}$/
export const newRenderId = () => `r${crypto.randomUUID().replaceAll('-', '')}`
export const isRenderId = (v: unknown): v is string => typeof v === 'string' && RENDER_ID.test(v)

/** What GET /api/photos/[id]/status answers. */
export type RenderStatus<R> = { state: 'unknown' | 'processing' } | { state: 'done' | 'failed'; result: R }

export type RenderAnswer<R> =
  | { kind: 'response'; ok: boolean; status: number; data: unknown }
  | { kind: 'recovered'; result: R }
  /** Neither the answer nor the server: the render may still have been made. */
  | { kind: 'lost' }

const POLL_MS = 4_000
// Counted in tries, not in minutes: a phone asleep stops the timers but not the clock.
const MAX_UNREACHABLE = 15
/** The server knows of no such render after this many tries: the photo never arrived. The row only
 *  exists after the photo check (8 s at most). */
const MAX_UNKNOWN = 5
/** An image ends within 285 s, a film within 540 s. */
const MAX_PROCESSING = 150

export async function requestRender<R>(
  send: () => Promise<Response>,
  ask: () => Promise<Response>,
  sleep: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms)),
): Promise<RenderAnswer<R>> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await send()
      const data = await res.json().catch(() => null)
      const pending = !!data?.results?.[0]?.pending
      // A body too large never reached the route: asking after it is pointless.
      if ((data && !pending) || res.status === 413) return { kind: 'response', ok: res.ok, status: res.status, data }
    } catch { /* connection lost: the render may be under way */ }

    let unreachable = 0
    let unknown = 0
    let processing = 0
    while (unreachable < MAX_UNREACHABLE && unknown < MAX_UNKNOWN && processing < MAX_PROCESSING) {
      await sleep(POLL_MS)
      let status: RenderStatus<R> | null = null
      try {
        const res = await ask()
        if (res.ok) status = await res.json()
      } catch { /* still no network */ }
      if (!status) { unreachable++; continue }
      unreachable = 0
      if (status.state === 'done' || status.state === 'failed') return { kind: 'recovered', result: status.result }
      if (status.state === 'processing') { processing++; unknown = 0 } else unknown++
    }
    if (unknown < MAX_UNKNOWN) return { kind: 'lost' }
  }
  return { kind: 'lost' }
}
