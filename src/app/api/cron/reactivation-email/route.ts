import { NextRequest, NextResponse } from 'next/server'
import { rejectUnauthorizedCron } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { getAvailableCredits } from '@/lib/credits'
import { asLocale, sendReactivationEmail } from '@/lib/email'
import { trackServerEvent } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'

const DAY_MS = 24 * 60 * 60 * 1000
const QUIET_DAYS = 14
// Beyond it an account is left alone for good: nobody quiet for months is written to when this first
// runs. A few days wide rather than one, so that a run that fails loses nobody.
const LATEST_DAYS = 17

// Scheduled daily via vercel.json (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
//
// Workspaces whose latest photo is 14 to 17 days old, on every plan (a paying customer gone quiet is
// the one that matters most), and who have credits left. Once per account, ever
// (User.reactivationSentAt).
export async function GET(req: NextRequest) {
  const denied = rejectUnauthorizedCron(req)
  if (denied) return denied

  const now = Date.now()
  const due = await db.photo.groupBy({
    by: ['workspaceId'],
    _max: { createdAt: true },
    having: { createdAt: { _max: { gte: new Date(now - LATEST_DAYS * DAY_MS), lt: new Date(now - QUIET_DAYS * DAY_MS) } } },
  })

  let sentCount = 0
  for (const { workspaceId, _max } of due) {
    const owner = await db.workspaceMember.findFirst({
      where: { workspaceId, role: 'OWNER', user: { reactivationSentAt: null, marketingUnsubscribedAt: null } },
      select: { userId: true, user: { select: { email: true, name: true, locale: true } }, workspace: { select: { plan: true } } },
    })
    if (!owner?.user.email) continue
    // Read before writing: the email says how many are left, and with none there is nothing to say.
    const credits = (await getAvailableCredits(workspaceId)).total
    if (credits <= 0) continue

    const claimed = await db.user.updateMany({ where: { id: owner.userId, reactivationSentAt: null }, data: { reactivationSentAt: new Date() } })
    if (claimed.count === 0) continue
    if (!await sendReactivationEmail(owner.user.email, { name: owner.user.name ?? undefined, credits }, asLocale(owner.user.locale))) continue
    sentCount++

    trackServerEvent(ANALYTICS_EVENTS.REACTIVATION_EMAIL_SENT, {
      userId: owner.userId,
      email: owner.user.email,
      plan: owner.workspace.plan,
      remainingCredits: credits,
      workspaceId,
      daysSinceLastRender: Math.round((now - _max.createdAt!.getTime()) / DAY_MS),
    })
  }

  return NextResponse.json({ sent: sentCount })
}
