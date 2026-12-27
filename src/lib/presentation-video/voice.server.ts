import { generateSpeech } from '@/lib/gemini'
import { MAX_SECONDS, screenSeconds, TEXT_LEAD, TEXT_TAIL, textScreens, type SpokenText } from './plan'

// The voice that reads the text over the music. The model speaks at its own pace, so the recording
// decides when each screen of text is shown, not the other way round.

export interface Voice extends SpokenText {
  /** Mono 16-bit samples, silence at both ends removed, at an even level. */
  samples: Int16Array
  rate: number
}

/** The voice needs more time than a video lasts, even read a little faster. */
export class VoiceTooLongError extends Error {
  constructor(seconds: number) { super(`voice too long: ${seconds.toFixed(1)} s`) }
}

/** The voice did not come: the dealer is told, and can make the video without it. */
export class VoiceFailedError extends Error {}

const STYLE = 'Voice-over of a television car programme: warm, confident, enthusiastic about the car. Lively, natural pace with energy on the key figures, clear articulation, no long pauses.'
const VOICE = 'Charon'
/** Beyond this, a voice sped up sounds hurried. */
const MAX_TEMPO = 1.3
const WINDOW_SECONDS = 0.02
/** Average level of the voice, out of 1: well above the music under it. */
const LEVEL = 0.16

/** A line without a full stop would run into the next one. */
export function spokenText(text: string): string {
  return text.split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).map(l => (/[.!?…:;,]$/.test(l) ? l : `${l}.`)).join(' ')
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
 * Where each screen of text ends in the recording. Reading time gives a first guess; the voice pauses
 * between two sentences, so the end is moved to the pause nearby when there is one.
 */
export function alignScreens(quiet: readonly boolean[], weights: readonly number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0)
  const pauses: { middle: number; length: number }[] = []
  for (let i = 0; i < quiet.length; i++) {
    if (!quiet[i]) continue
    let end = i
    while (end < quiet.length && quiet[end]) end++
    if (end - i >= 5) pauses.push({ middle: (i + end) / 2, length: end - i })
    i = end
  }
  const near = quiet.length * 0.12
  let done = 0
  let previous = 0
  return weights.map((w, i) => {
    done += w
    if (i === weights.length - 1) return quiet.length
    const guess = (done / total) * quiet.length
    const score = (p: { middle: number; length: number }) => p.length - (Math.abs(p.middle - guess) / near) * 15
    const pause = pauses.filter(p => Math.abs(p.middle - guess) < near && p.middle > previous + 25).sort((a, b) => score(b) - score(a))[0]
    previous = Math.max(previous + 1, pause?.middle ?? guess)
    return previous
  })
}

/** The recording made ready for the video: silences trimmed, level set, screens placed. */
export function prepareVoice(wav: Buffer, text: string): Voice & { tempo: number } {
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

  const recorded = spoken.length * WINDOW_SECONDS
  const room = MAX_SECONDS - TEXT_LEAD - TEXT_TAIL
  const tempo = Math.max(1, recorded / room)
  if (tempo > MAX_TEMPO) throw new VoiceTooLongError(recorded)
  const ends = alignScreens(spoken.map(l => l <= threshold), textScreens(text).map(screenSeconds)).map(e => (e * WINDOW_SECONDS) / tempo)
  return { samples: kept, rate, tempo, seconds: recorded / tempo, ends }
}

export async function readAloud(apiKey: string, text: string): Promise<Voice & { tempo: number }> {
  try {
    return prepareVoice(await generateSpeech(apiKey, spokenText(text), { voice: VOICE, style: STYLE, timeoutMs: 60_000 }), text)
  } catch (err) {
    if (err instanceof VoiceTooLongError) throw err
    throw new VoiceFailedError(err instanceof Error ? err.message : String(err))
  }
}
