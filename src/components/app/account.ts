'use client'

import { useCallback } from 'react'
import { getSession, signOut } from 'next-auth/react'
import { Gift, MessageSquare, ShieldCheck, Users } from 'lucide-react'
import { resetAnalyticsIdentity } from '@/lib/analytics/client'
import { trKey } from '@/i18n/tr-core'

// What the sidebar (computer) and the account's page (phone) both show.

/** The plans' names as the pricing page shows them (the enum values are internal). */
export const PLAN_LABELS: Record<string, string> = {
  FREE: trKey('Découverte'),
  MINI: trKey('Mini'),
  ESSENTIAL: trKey('Essentiel'),
  PRO: trKey('Pro'),
  BUSINESS: trKey('Business'),
  UNLIMITED: trKey('Illimité'),
}

export const ADMIN_NAV = [
  { label: trKey('Admin utilisateurs'), href: '/app/admin/users',    icon: Users },
  { label: trKey('Admin tarifs'),       href: '/app/admin/pricing',  icon: ShieldCheck },
  { label: trKey('Admin avis'),         href: '/app/admin/reviews',  icon: MessageSquare },
  { label: trKey('Admin feedback'),     href: '/app/admin/feedback', icon: Gift },
]

export function useSignOut() {
  return useCallback(async () => {
    await signOut({ redirect: false })
    // Every read of the session renews its cookie: one still on its way when the customer signs out (the
    // page just opened) would sign them in again.
    for (let i = 0; i < 3 && await getSession(); i++) await signOut({ redirect: false })
    resetAnalyticsIdentity()
    // A full page load: the app is another document (RootDocument), and nothing still on its way may bring the old session back.
    window.location.assign('/signin')
  }, [])
}
