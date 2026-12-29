'use client'

import Link from 'next/link'
import { KeyRound, LogOut, Palette } from 'lucide-react'
import { ADMIN_NAV, PLAN_LABELS, useSignOut } from '@/components/app/account'
import { useTr } from '@/i18n/tr'

// The account at the foot of the dashboard. On a phone the sidebar is hidden: without this card
// there was no way to sign out, change the password or reach the admin pages.
export function AccountCard({ name, email, plan, isSuperuser }: { name: string | null; email: string | null; plan: string; isSuperuser: boolean }) {
  const tr = useTr()
  const signOut = useSignOut()
  const row = 'inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-muted hover:text-as-ink'
  return (
    <section aria-labelledby="account-title" className="mt-6 rounded-2xl border border-as-line bg-white px-5 py-4 shadow-sm">
      <h2 id="account-title" className="font-display font-semibold text-[15px] text-as-ink">{tr('Mon compte')}</h2>
      <p className="mt-1 break-words text-sm text-as-muted">
        {[name, email].filter(Boolean).join(' · ')}
        <span className="block">{tr('Plan {0}', [tr(PLAN_LABELS[plan] ?? plan)])}</span>
      </p>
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
        {/* Left out of the phone's bar, which holds six entries. */}
        <Link href="/app/brand-kit" className={`${row} lg:hidden`}><Palette className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Kit de marque')}</Link>
        <Link href="/forgot-password" className={row}><KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Changer mon mot de passe')}</Link>
        {/* The sidebar has its own button on a computer. */}
        <button onClick={signOut} className={`${row} lg:hidden`}><LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Se déconnecter')}</button>
      </div>
    </section>
  )
}
