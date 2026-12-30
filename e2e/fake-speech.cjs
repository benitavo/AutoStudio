// Loaded into the test server (playwright.config.ts): what Gemini answers while a presentation video
// is made is played, so the journey needs no key and costs nothing. The voice is a tone, one per
// sentence of the text sent, half a second apart, as long as a voice would take; the car's place on
// an outside picture is a fixed box. Every other request goes out as usual.
const real = globalThis.fetch
const RATE = 24_000

function tones(text) {
  const sentences = text.split(/(?<=[.!?…])\s+/).filter(Boolean)
  const seconds = (sentences.length ? sentences : ['x']).map(s => Math.max(1, s.length / 16))
  const samples = new Int16Array(Math.round(seconds.reduce((sum, s) => sum + s + 0.5, 0) * RATE))
  let at = 0
  for (const s of seconds) {
    const end = at + Math.round(s * RATE)
    for (let i = at; i < end; i++) samples[i] = 6000 * Math.sin(i / 17)
    at = end + Math.round(0.5 * RATE)
  }
  return Buffer.from(samples.buffer)
}

globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input)
  if (!/generativelanguage\.googleapis\.com/.test(url)) return real(input, init)
  const body = typeof init?.body === 'string' ? init.body : ''
  if (/-tts:/.test(url)) {
    let text = ''
    try { text = JSON.parse(body).contents[0].parts[0].text ?? '' } catch { /* a tone all the same */ }
    // Bare 16-bit samples at 24 kHz, as older speech models send them.
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/l16', data: tones(text).toString('base64') } }] } }] }))
  }
  if (body.includes('Find the car this photo shows')) {
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ found: true, box_2d: [250, 120, 860, 880] }) }] } }] }))
  }
  // An imported photo looked at before it is kept (photo-check.server.ts): a car, from its right side.
  if (body.includes('You check a picture uploaded to a tool')) {
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ vehicle_present: true, is_photograph: true, near_end_side: 'none', visible_end: 'none', front_side: 'right', inside_view: false }) }] } }] }))
  }
  return real(input, init)
}
