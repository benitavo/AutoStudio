'use client'

// Voice dictation through the browser's own speech recognition (Chrome, Edge, Safari): a dealer
// on the forecourt says the request out loud instead of typing it on a phone. Nothing goes through
// our servers, and nothing is spent. Ported from Florelis.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionConstructor = new () => Recognition

function recognitionConstructor(): RecognitionConstructor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Appends a dictated phrase to what is already written, as a sentence would continue. */
export function appendDictation(previous: string, spoken: string): string {
  const text = spoken.trim()
  if (!text) return previous
  const capital = text.charAt(0).toLocaleUpperCase() + text.slice(1)
  if (!previous.trim()) return capital
  return previous + (/\s$/.test(previous) ? '' : ' ') + (/[.!?]\s*$/.test(previous) ? capital : text)
}

/** The microphone button. Always shown: where the browser has no recognition, a click says so. */
export function DictationButton({ onText, onStatus, className }: { onText: (text: string) => void; onStatus: (status: string) => void; className?: string }) {
  const tr = useTr()
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<Recognition | null>(null)
  const onTextRef = useRef(onText)
  useEffect(() => { onTextRef.current = onText }, [onText])
  useEffect(() => () => recognitionRef.current?.abort(), [])

  const toggle = useCallback(() => {
    if (recognitionRef.current) { recognitionRef.current.stop(); return }
    const Constructor = recognitionConstructor()
    if (!Constructor) { onStatus(tr('La dictée ne fonctionne pas dans ce navigateur : essayez Chrome, Edge ou Safari.')); return }
    const recognition = new Constructor()
    const browser = navigator.language || ''
    // The interface's language, in the browser's own regional variant when it has one (fr-BE…).
    recognition.lang = browser.toLowerCase().startsWith(tr.locale) ? browser : tr.intl
    recognition.continuous = true
    recognition.interimResults = true
    let failed = false
    recognition.onresult = event => {
      let pending = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) onTextRef.current(result[0].transcript)
        else pending += result[0].transcript
      }
      onStatus(pending.trim() || tr('Je vous écoute…'))
    }
    recognition.onerror = event => {
      if (event.error === 'aborted') return
      failed = true
      onStatus(event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? tr('Le micro est bloqué : autorisez-le dans votre navigateur.')
        : event.error === 'no-speech'
          ? tr('Rien entendu. Réessayez en parlant plus près du micro.')
          : tr('La dictée s’est arrêtée. Réessayez.'))
    }
    recognition.onend = () => {
      recognitionRef.current = null
      setListening(false)
      if (!failed) onStatus('')
    }
    try {
      recognition.start()
      recognitionRef.current = recognition
      setListening(true)
      onStatus(tr('Je vous écoute…'))
    } catch {
      onStatus(tr('La dictée s’est arrêtée. Réessayez.'))
    }
  }, [onStatus, tr])

  const label = listening ? tr('Arrêter la dictée') : tr('Dicter à la voix')
  return (
    <button type="button" onClick={toggle} aria-pressed={listening} aria-label={label} title={label}
      className={cn(
        'hit-area relative grid place-items-center w-9 h-9 rounded-lg shrink-0 transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
        listening ? 'bg-rose-600 text-white animate-pulse' : 'text-charcoal/45 hover:text-accent-700 hover:bg-accent-50',
        className,
      )}>
      <Mic className="w-4 h-4" strokeWidth={1.75} aria-hidden />
    </button>
  )
}
