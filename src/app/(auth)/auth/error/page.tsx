'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, ArrowLeft, LifeBuoy } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { writtenPath } from '@/i18n/routing-config'

export default function AuthErrorPage() {
  return (
    <Suspense fallback={null}>
      <ErrorContent />
    </Suspense>
  )
}

function ErrorContent() {
  const tr = useTr()
  const errorKey = useSearchParams().get('error') ?? 'Default'
  const meta = errorKey === 'OAuthAccountNotLinked'
    ? { title: tr('Ce compte existe déjà'), description: tr('Un compte existe déjà avec cette adresse, créé d’une autre façon. Connectez-vous comme la première fois.') }
    : errorKey === 'Verification'
      ? { title: tr('Lien expiré'), description: tr('Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.') }
      : errorKey === 'AccessDenied'
        ? { title: tr('Connexion impossible'), description: tr('Accès refusé.') }
        : { title: tr('Connexion impossible'), description: tr('La connexion n’a pas abouti. Réessayez, ou utilisez votre e-mail et votre mot de passe.') }

  return (
    <div className="text-center">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-card bg-[#FDF1EF] border border-[#E9B7B0] mb-6">
        <AlertTriangle className="w-7 h-7 text-[#8A2A1C]" strokeWidth={1.5} />
      </div>

      <h1 className="auth-title font-display">
        {meta.title}
      </h1>
      <p className="text-as-muted mt-3 text-[15px] max-w-sm mx-auto">{meta.description}</p>

      <div className="mt-2 text-sm text-as-muted">{errorKey}</div>

      <div className="mt-8 flex flex-col gap-2">
        <Link
          href="/signin"
          className="btn btn-primary"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
          {tr('Retour à la connexion')}
        </Link>
        <Link
          href={writtenPath('/contact', tr.locale)}
          className="text-xs text-as-muted hover:text-as-ink py-2 inline-flex items-center justify-center gap-1.5"
        >
          <LifeBuoy className="w-3.5 h-3.5" strokeWidth={1.75} />
          {tr('Nous contacter')}
        </Link>
      </div>
    </div>
  )
}
