'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { signIn } from 'next-auth/react'
import { GoogleIcon } from '@/components/GoogleIcon'
import { useTr } from '@/i18n/tr'

// Whether Google sign-in is configured is only known on the server (GOOGLE_CLIENT_ID/SECRET);
// the auth layout passes it down to the client sign-in and sign-up pages through this context.
const GoogleSignInContext = createContext(false)

export function GoogleSignInProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <GoogleSignInContext.Provider value={enabled}>{children}</GoogleSignInContext.Provider>
}

// The Google button and the "ou avec e-mail" divider below it; nothing when Google isn't set up.
export function GoogleSignInSection({ label, note, callbackUrl = '/app' }: { label: string; note?: ReactNode; callbackUrl?: string }) {
  const tr = useTr()
  const enabled = useContext(GoogleSignInContext)
  if (!enabled) return null

  return (
    <>
      <button
        type="button"
        onClick={() => signIn('google', { callbackUrl })}
        className="btn btn-secondary btn-lg w-full gap-2.5"
      >
        <GoogleIcon className="w-4 h-4" />
        {label}
      </button>
      {note}

      <div className="flex items-center gap-3 my-6">
        <div className="h-px flex-1 bg-as-line" />
        <span className="text-sm text-as-muted">{tr('ou avec votre email')}</span>
        <div className="h-px flex-1 bg-as-line" />
      </div>
    </>
  )
}
