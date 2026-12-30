'use client'

import Link from 'next/link'
import { CarFront, CreditCard, KeyRound, LogOut, Palette } from 'lucide-react'
import { ADMIN_NAV, PLAN_LABELS, useSignOut } from '@/components/app/account'
import { useTr } from '@/i18n/tr'

// The account's page (/app/account). On a phone the sidebar is hidden: without this card
// there was no way to sign out, change the password or reach the admin pages.
export function AccountCard({ name, email, plan, credits, cars, isSuperuser }: { name: string | null; email: string | null; plan: string; /** Null: unlimited. */ credits: number | null; /** Cars made when the stock had its own page. */ cars: number; isSuperuser: boolean }) {
  const tr = useTr()
  const signOut = useSignOut()
  const row = 'inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-muted hover:text-as-ink'
  return (
    <section aria-label={tr('Mon compte')} className="mt-6 rounded-card border border-as-line bg-white px-5 py-4 shadow-sm">
      <dl className="grid gap-x-6 gap-y-2 py-1 text-sm sm:grid-cols-2">
        {([[tr('Nom'), name], [tr('E-mail'), email], [tr('Abonnement'), tr(PLAN_LABELS[plan] ?? plan)], [tr('Crédits restants'), credits === null ? tr('Illimités') : credits.toLocaleString(tr.intl)]] as const)
          .filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-as-muted">{label}</dt><dd className="break-words font-semibold text-as-ink">{value}</dd></div>)}
      </dl>
      {isSuperuser && (
        <nav aria-label={tr('Administration')} className="mt-2 grid grid-cols-2 gap-x-4 border-t border-as-line pt-2 lg:hidden">
          {ADMIN_NAV.map(item => (
            <Link key={item.href} href={item.href} className={row}>
              <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />{tr(item.label)}
            </Link>
          ))}
        </nav>
      )}
      <div className="mt-2 flex flex-wrap gap-x-6 border-t border-as-line pt-2">
        <Link href="/app/billing" className={row}><CreditCard className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Gérer mon abonnement')}</Link>
        {cars > 0 && <Link href="/app/vehicles" className={row}><CarFront className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Mes fiches de voitures ({0})', [cars])}</Link>}
        {/* Left out of the phone's bar. */}
        <Link href="/app/brand-kit" className={`${row} lg:hidden`}><Palette className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Kit de marque')}</Link>
        <Link href="/forgot-password" className={row}><KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Changer mon mot de passe')}</Link>
        {/* The sidebar has its own button on a computer. */}
        <button onClick={signOut} className={`${row} lg:hidden`}><LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Se déconnecter')}</button>
      </div>
    </section>
  )
}
