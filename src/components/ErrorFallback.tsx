'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { captureClientException } from '@/lib/analytics/client'
import { localizedPath } from '@/i18n/routing-config'
import { useTr } from '@/i18n/tr'

// Shared body of the route-level error.tsx boundaries: a server error (database unreachable,
// say) shows this inside the page's own layout instead of a blank 500.
export function ErrorFallback({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const tr = useTr()
  useEffect(() => {
    captureClientException(error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="font-display text-[40px] font-extrabold leading-[1] text-as-ink">{tr('Une erreur est survenue')}</h1>
      <p className="max-w-md text-as-muted">{tr('Le service est momentanément indisponible. Réessayez dans quelques instants.')}</p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={reset} className="btn btn-primary">{tr('Réessayer')}</button>
        <Link href={localizedPath('/', tr.locale)} className="btn btn-secondary">{tr('Retour à l’accueil')}</Link>
      </div>
    </div>
  )
}
