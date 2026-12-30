import { redirect } from 'next/navigation'
import { LanguageSelect } from '@/components/LanguageSelect'
import { AccountCard } from '@/components/app/AccountCard'
import { getTr } from '@/i18n/tr.server'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { getWorkspaceSummary } from '@/lib/workspace-summary'

export async function generateMetadata() {
  const tr = await getTr()
  return { title: tr('Mon compte') }
}

/** Who is signed in, the plan and its credits, the password, the language, and the way out. */
export default async function AccountPage() {
  const tr = await getTr()
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')
  const account = await getWorkspaceSummary(session.user.id, session.user.email, session.user.name)
  if (!account) redirect('/signin')
  // The stock has no entry in the menu any more: a dealer with cars online still has to reach them.
  const cars = await db.vehicle.count({ where: { workspaceId: account.workspaceId } })
  return (
    <div className="min-h-screen bg-as-cream px-4 py-6 pb-24 sm:px-6 lg:px-10">
      <div className="max-w-[720px]">
        <h1 className="font-display text-[clamp(1.7rem,4vw,2.4rem)] font-bold leading-[1.1] text-as-ink">{tr('Mon compte')}</h1>
        <AccountCard name={account.name} email={account.email} plan={account.plan} credits={account.isSuperuser ? null : account.creditsRemaining} cars={cars} isSuperuser={account.isSuperuser} />
        {/* On a phone the sidebar, and its language menu, are hidden. */}
        <div className="mt-4 lg:hidden"><LanguageSelect /></div>
      </div>
    </div>
  )
}
