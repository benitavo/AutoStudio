// Offline check of a render asked for from a phone that loses its connection (render-request.ts):
// the render made meanwhile is found again, and a photo is never sent twice while its first
// request may still be running.   npm run check:render-request
import assert from 'node:assert/strict'
import { isRenderId, newRenderId, requestRender } from '../src/lib/render-request'

type R = { photoId?: string; error?: string }
const json = (data: unknown, status = 200) => async () => new Response(JSON.stringify(data), { status })
const cut = async (): Promise<Response> => { throw new TypeError('Failed to fetch') }

/** Plays the sends, then the status answers, in order; the last one repeats. */
async function play(sends: (() => Promise<Response>)[], asks: (() => Promise<Response>)[]) {
  let sent = 0
  let asked = 0
  const answer = await requestRender<R>(() => sends[Math.min(sent++, sends.length - 1)](), () => asks[Math.min(asked++, asks.length - 1)](), async () => {})
  return { answer, sent, asked }
}
const made = { photoId: 'p1' }
const processing = json({ state: 'processing' })
const done = json({ state: 'done', result: made })
const unknown = json({ state: 'unknown' })

async function main() {
  assert.ok(isRenderId(newRenderId()) && newRenderId() !== newRenderId())
  for (const bad of ['', 'cmy386zz9000407jq7bsmkxzl', `${newRenderId()}x`, 3, null]) assert.ok(!isRenderId(bad))

  let r = await play([json({ results: [made] })], [unknown])
  assert.deepEqual([r.answer.kind, r.sent, r.asked], ['response', 1, 0], 'a plain answer: nothing more is asked')
  r = await play([json({ error: 'x' }, 402)], [unknown])
  assert.ok(r.answer.kind === 'response' && r.answer.status === 402 && r.asked === 0)
  r = await play([async () => new Response('Request Entity Too Large', { status: 413 })], [unknown])
  assert.ok(r.answer.kind === 'response' && r.answer.data === null && r.sent === 1 && r.asked === 0)

  r = await play([cut], [cut, cut, processing, processing, done])
  assert.deepEqual([r.answer, r.sent], [{ kind: 'recovered', result: made }, 1], 'cut while waiting: the render is found, never asked twice')
  r = await play([async () => new Response('<html>Bad gateway', { status: 502 })], [processing, done])
  assert.deepEqual([r.answer.kind, r.sent], ['recovered', 1], 'an answer that is not ours: same thing')
  r = await play([cut], [processing, json({ state: 'failed', result: { error: 'non' } })])
  assert.deepEqual(r.answer, { kind: 'recovered', result: { error: 'non' } })

  r = await play([cut, json({ results: [made] })], [unknown])
  assert.deepEqual([r.answer.kind, r.sent, r.asked], ['response', 2, 5], 'the photo never arrived: sent once more, after a while')
  r = await play([cut, json({ results: [{ pending: true }] })], [unknown, unknown, unknown, unknown, unknown, processing, done])
  assert.deepEqual([r.answer.kind, r.sent], ['recovered', 2], 'the second request finds the first under way')

  r = await play([cut], [cut])
  assert.deepEqual([r.answer.kind, r.sent], ['lost', 1], 'no network at all: said so, nothing sent again')
  r = await play([cut], [processing])
  assert.deepEqual([r.answer.kind, r.sent], ['lost', 1], 'never waits for ever')
  console.log('OK : rendu retrouvé après une coupure, jamais demandé deux fois')
}
main().catch(err => { console.error(err); process.exit(1) })
