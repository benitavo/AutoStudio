'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import { useTr } from '@/i18n/tr'

// The password field of the sign-in pages, with a button to read what was typed: on a phone's
// keyboard a typo in a hidden password is the first reason a sign-in fails.
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  const tr = useTr()
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOff : Eye
  return (
    <div className="relative">
      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-as-muted" strokeWidth={1.75} aria-hidden="true" />
      <input {...props} type={shown ? 'text' : 'password'} className="auth-input" style={{ paddingRight: '2.75rem' }} />
      <button
        type="button"
        onClick={() => setShown(v => !v)}
        aria-label={shown ? tr('Masquer le mot de passe') : tr('Afficher le mot de passe')}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-as-muted hover:text-as-ink"
      >
        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  )
}
