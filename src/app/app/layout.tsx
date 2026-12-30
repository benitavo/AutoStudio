import { redirect } from 'next/navigation'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { getWorkspaceSummary } from '@/lib/workspace-summary'
import { ensureWorkspaceId } from '@/lib/workspace'
import { db } from '@/lib/db'
import { needsPhone } from '@/lib/phone'
import { PhoneGate } from '@/components/app/PhoneGate'
import AppLayoutClient from '@/components/AppLayoutClient'
import { RootDocument, rootMetadata } from '@/components/RootDocument'
import { getTr } from '@/i18n/tr.server'

export const metadata = { ...rootMetadata, robots: { index: false, follow: false } }

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')

  // Unverified accounts are deliberately allowed into the app shell (dashboard, editor,
  // library, brand kit) so a brand-new signup can see its first render without leaving
  // the app to click an email link first — that context-switch was the single biggest
  // drop-off point in the signup funnel. Verification is still required for anything
  // past that: a second generation (/api/background-swap blocks it directly), video/retouch/kit
  // marketing, and billing (each of those routes/pages checks it on its own). This layout
  // just needs a session, and passes verification status down so the shell can show a
  // non-blocking reminder banner.
  //
  // ensureWorkspaceId first: an account whose workspace provisioning failed at sign-up gets one
  // here, so every page of the shell has a workspace to work with.
  await ensureWorkspaceId(session.user.id, session.user.name)
  const workspaceSummary = await getWorkspaceSummary(session.user.id, session.user.email, session.user.name)

  const { locale } = await getTr()
  // An account made with Google gives its phone number once, before anything else.
  const account = await db.user.findUnique({ where: { id: session.user.id }, select: { phone: true, createdAt: true, locale: true } })
  // The emails sent outside a visit (renewals, reminders) follow the language last used here.
  if (account && account.locale !== locale) {
    await db.user.update({ where: { id: session.user.id }, data: { locale } }).catch(err => console.error('[app] language not kept:', err))
  }
  if (account && needsPhone(account)) return <RootDocument locale={locale}><PhoneGate /></RootDocument>

  return (
    <RootDocument locale={locale}>
      <AppLayoutClient initialWorkspace={workspaceSummary} emailVerified={!!workspaceSummary?.emailVerified}>
        {children}
      </AppLayoutClient>
    </RootDocument>
  )
}
