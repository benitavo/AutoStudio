// Loaded into the test server (playwright.config.ts): Gemini's voice is played by a tone, so the
// journey needs no key and costs nothing. Every other request goes out as usual.
const real = globalThis.fetch
globalThis.fetch = async (input, init) => {
  if (!/generativelanguage\.googleapis\.com.*-tts:/.test(String(input?.url ?? input))) return real(input, init)
  // Bare 16-bit samples at 24 kHz: three sentences of 2.5 s, half a second apart.
  const samples = Int16Array.from({ length: 24_000 * 9 }, (_, i) => ((i / 24_000) % 3 < 2.5 ? 6000 * Math.sin(i / 17) : 0))
  const data = Buffer.from(samples.buffer).toString('base64')
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/l16', data } }] } }] }))
}
