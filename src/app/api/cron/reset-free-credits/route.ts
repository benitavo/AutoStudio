import { NextRequest, NextResponse } from 'next/server'
import { rejectUnauthorizedCron } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { resetMonthlyCredits } from '@/lib/credits'
import { asLocale, sendCreditsResetEmail } from '@/lib/email'

// Scheduled daily via vercel.json (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
//
// FREE workspaces have no Stripe subscription, so nothing else resets their monthly credits —
// paid plans get that from the Stripe renewal webhook (see /api/webhooks/stripe), this route
// is the FREE-plan equivalent. A workspace is due once its renewalDate has passed (or was never
// set, for workspaces created before this cron existed).
export async function GET(req: NextRequest) {
  const denied = rejectUnauthorizedCron(req)
  if (denied) return denied

  const due = await db.workspace.findMany({
    where: {
      plan: 'FREE',
      OR: [{ renewalDate: null }, { renewalDate: { lte: new Date() } }],
    },
    select: { id: true },
  })

  let resetCount = 0
  for (const ws of due) {
    const nextReset = new Date()
    nextReset.setMonth(nextReset.getMonth() + 1)
    const balance = await resetMonthlyCredits(ws.id, { renewalDate: nextReset })
    resetCount++

    const owner = await db.workspaceMember.findFirst({
      where: { workspaceId: ws.id, role: 'OWNER' },
      select: { user: { select: { email: true, name: true, locale: true } } },
    })
    if (owner?.user.email) {
      // Awaited one at a time: un-awaited sends can be cut off once the response is returned,
      // and firing them all at once trips Resend's per-second rate limit. Never throws.
      await sendCreditsResetEmail(owner.user.email, { credits: balance.monthly, name: owner.user.name ?? undefined }, asLocale(owner.user.locale))
    }
  }

  return NextResponse.json({ reset: resetCount })
}
