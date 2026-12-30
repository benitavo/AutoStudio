import { generateSpeech } from '@/lib/gemini'
import { sentenceSeconds, type SpokenText } from './plan'
import { DEFAULT_VOICE, type VoiceId } from './voices'

// The voice-over of the presentation video. The whole scenario is read in one go, so that it
// sounds like one commentary; the recording then says where each sentence ends, and the pictures
// change on those pauses (plan.ts, buildTimeline).

export interface Voice extends SpokenText {
  /** Mono 16-bit samples, silence at both ends removed, at an even level. */
  samples: Int16Array
  rate: number
}

/** The voice did not come: the dealer is told, and can make the video without it. */
export class VoiceFailedError extends Error {}

const STYLE = 'Voice-over of a television car programme: warm, confident, enthusiastic about the car. Lively, natural pace with energy on the key figures, clear articulation, no long pauses.'
const WINDOW_SECONDS = 0.02
/** Average level of the voice, out of 1: well above the music under it. */
const LEVEL = 0.16

/** The sentences as one text to read: a sentence without a full stop would run into the next one. */
export function spokenText(sentences: readonly string[]): string {
  return sentences.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).map(l => (/[.!?…:;,]$/.test(l) ? l : `${l}.`)).join(' ')
}

/** The samples of a WAV file (or of bare 16-bit samples, which older models send). */
export function readWav(file: Buffer): { samples: Int16Array; rate: number } {
  let rate = 24_000
  let data = file
  if (file.toString('latin1', 0, 4) === 'RIFF') {
    for (let at = 12; at + 8 <= file.length;) {
      const id = file.toString('latin1', at, at + 4)
      const size = file.readUInt32LE(at + 4)
      if (id === 'fmt ') {
        if (file.readUInt16LE(at + 10) !== 1 || file.readUInt16LE(at + 22) !== 16) throw new Error('voice: not mono 16-bit')
        rate = file.readUInt32LE(at + 12)
      }
      // A file written as it is spoken may announce more than it holds.
      if (id === 'data') { data = file.subarray(at + 8, Math.min(file.length, at + 8 + size)); break }
      at += 8 + size + (size % 2)
    }
  }
  const samples = new Int16Array(Math.floor(data.length / 2))
  for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(i * 2)
  return { samples, rate }
}

/**
 * Where each sentence ends in the recording, in windows. Reading time gives a first guess; the voice
 * pauses between two sentences, so each end goes to a pause. The pauses are chosen all together, in
 * order, close to the guesses and the longer the better: with ten sentences, a pause chosen alone
 * could be the neighbouring sentence's. A sentence with no pause near its end keeps the guess.
 */
export function alignScreens(quiet: readonly boolean[], weights: readonly number[]): number[] {
  const length = quiet.length
  const count = weights.length
  if (count <= 1) return [length]
  const pauses: { middle: number; length: number }[] = []
  for (let i = 0; i < length; i++) {
    if (!quiet[i]) continue
    let end = i
    while (end < length && quiet[end]) end++
    if (end - i >= 5) pauses.push({ middle: (i + end) / 2, length: end - i })
    i = end
  }
  // The voice stops between two sentences about as long each time, whatever their length: that time
  // is left out of the reading time rather than shared out by length, which put every end before a
  // short last sentence too early (a second with ten sentences).
  const longest = pauses.map(p => p.length).sort((a, b) => b - a)
  const between = longest.slice(0, count - 1).reduce((a, b) => a + b, 0) / (count - 1)
  const total = weights.reduce((a, b) => a + b, 0)
  const scale = Math.max(0, length - between * (count - 1)) / total
  const guesses: number[] = []
  for (let i = 0, done = 0; i < count - 1; i++) { done += weights[i]; guesses.push(done * scale + (i + 0.5) * between) }

  // The pauses between sentences are the longest of the recording: a pause as long as the
  // count - 1 longest is worth what a pause almost a sentence away from its guess costs; a breath
  // inside a sentence, a third as long, a ninth of that. Worth more, a long breath would win over a
  // short pause at the right place.
  const reference = longest[Math.min(longest.length, count - 1) - 1] ?? 1
  const unit = length / count
  const cost = (k: number, j: number) => ((pauses[j].middle - guesses[k]) / unit) ** 2 * 8 - Math.min(1, pauses[j].length / reference) ** 2 * 6
  const SKIP = 1.5
  // State s: the last pause used is s - 1 (0: none yet).
  const states = pauses.length + 1
  let costs = Array.from({ length: states }, (_, s) => (s === 0 ? 0 : Infinity))
  const steps: { from: number[]; skipped: boolean[] }[] = []
  for (let k = 0; k < count - 1; k++) {
    const next = Array<number>(states).fill(Infinity)
    const from = Array<number>(states).fill(-1)
    const skipped = Array<boolean>(states).fill(false)
    for (let s = 0; s < states; s++) {
      if (costs[s] + SKIP < next[s]) { next[s] = costs[s] + SKIP; from[s] = s; skipped[s] = true }
    }
    let cheapest = Infinity
    let cheapestState = -1
    for (let j = 0; j < pauses.length; j++) {
      if (costs[j] < cheapest) { cheapest = costs[j]; cheapestState = j }
      const c = cheapest + cost(k, j)
      if (c < next[j + 1]) { next[j + 1] = c; from[j + 1] = cheapestState; skipped[j + 1] = false }
    }
    steps.push({ from, skipped })
    costs = next
  }
  let state = costs.indexOf(Math.min(...costs))
  const ends = Array<number>(count - 1)
  for (let k = count - 2; k >= 0; k--) {
    const { from, skipped } = steps[k]
    ends[k] = skipped[state] ? guesses[k] : pauses[state - 1].middle
    state = from[state]
  }
  // Each sentence lasts a moment at least, and they keep their order.
  for (let k = 0; k < ends.length; k++) ends[k] = Math.min(length - 10 * (ends.length - k), Math.max(ends[k], (k ? ends[k - 1] : 0) + 10))
  return [...ends, length]
}

/** The recording made ready for the video: silences trimmed, level set, sentences placed. */
export function prepareVoice(wav: Buffer, sentences: readonly string[]): Voice {
  const { samples, rate } = readWav(wav)
  const size = Math.round(rate * WINDOW_SECONDS)
  const levels = Array.from({ length: Math.floor(samples.length / size) }, (_, i) => {
    let sum = 0
    for (let j = i * size; j < (i + 1) * size; j++) sum += samples[j] ** 2
    return Math.sqrt(sum / size) / 32768
  })
  const threshold = Math.max(0.004, Math.max(0, ...levels) * 0.06)
  const first = levels.findIndex(l => l > threshold)
  const last = levels.findLastIndex(l => l > threshold)
  // A word lasts longer than this: the model answered with silence or a click.
  if (first < 0 || last - first < 15) throw new Error('voice: nothing spoken')
  // Two windows more, for the consonants that start or end below the threshold.
  const [from, to] = [Math.max(0, first - 2), Math.min(levels.length, last + 3)]
  const spoken = levels.slice(from, to)

  const loud = spoken.filter(l => l > threshold)
  const gain = Math.min(8, LEVEL / Math.sqrt(loud.reduce((sum, l) => sum + l * l, 0) / loud.length))
  const kept = samples.slice(from * size, to * size)
  // Rounded off near the top rather than clipped.
  for (let i = 0; i < kept.length; i++) kept[i] = Math.round(Math.tanh((kept[i] / 32768) * gain) * 32000)

  const ends = alignScreens(spoken.map(l => l <= threshold), sentences.map(sentenceSeconds)).map(e => e * WINDOW_SECONDS)
  return { samples: kept, rate, seconds: spoken.length * WINDOW_SECONDS, ends }
}

export async function readAloud(apiKey: string, sentences: readonly string[], voice: VoiceId = DEFAULT_VOICE): Promise<Voice> {
  try {
    return prepareVoice(await generateSpeech(apiKey, spokenText(sentences), { voice, style: STYLE, timeoutMs: 60_000 }), sentences)
  } catch (err) {
    throw new VoiceFailedError(err instanceof Error ? err.message : String(err))
  }
}
