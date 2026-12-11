'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, ArrowLeft, LifeBuoy } from 'lucide-react'
import { useTr } from '@/i18n/tr'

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
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/25 mb-6">
        <AlertTriangle className="w-7 h-7 text-rose-300" strokeWidth={1.5} />
      </div>

      <h1 className="font-display font-bold tracking-tight text-3xl xl:text-4xl leading-[1.1]">
        {meta.title}
      </h1>
      <p className="text-charcoal/65 mt-3 text-[15px] max-w-sm mx-auto">{meta.description}</p>

      <div className="mt-2 text-xs uppercase tracking-widest text-charcoal/35 font-mono">{errorKey}</div>

      <div className="mt-8 flex flex-col gap-2">
        <Link
          href="/signin"
          className="rounded-lg bg-accent-500 hover:bg-accent-600 text-white px-4 py-2.5 text-sm font-semibold shadow-accent-md inline-flex items-center justify-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
          {tr('Retour à la connexion')}
        </Link>
        <Link
          href="/contact"
          className="text-xs text-charcoal/55 hover:text-charcoal py-2 inline-flex items-center justify-center gap-1.5"
        >
          <LifeBuoy className="w-3.5 h-3.5" strokeWidth={1.75} />
          {tr('Nous contacter')}
        </Link>
      </div>
    </div>
  )
}
