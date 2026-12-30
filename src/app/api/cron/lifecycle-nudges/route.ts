import { NextRequest, NextResponse } from 'next/server'
import { rejectUnauthorizedCron } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { MADE } from '@/lib/render-count'
import { asLocale, sendActivationNudgeEmail, sendFinalActivationNudgeEmail, sendCreditsExhaustedFollowupEmail } from '@/lib/email'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

// Scheduled daily via vercel.json (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
//
// Bundles three time-boxed, one-shot lifecycle nudges into a single cron rather than three
// separate ones — each is gated by its own "sent at most once" flag, so this never re-notifies
// on a later run. Deliberately conservative on volume: a workspace that never activates gets
// at most 2 nudges total (day 1, day 3-6) and then nothing further from this cron.
export async function GET(req: NextRequest) {
  const denied = rejectUnauthorizedCron(req)
  if (denied) return denied

  const now = Date.now()

  async function getOwner(workspaceId: string) {
    const member = await db.workspaceMember.findFirst({
      where: { workspaceId, role: 'OWNER' },
      select: { user: { select: { email: true, name: true, locale: true } } },
    })
    return member?.user.email ? member.user : null
  }

  // ── 1. Day-1 nudge: created 20-48h ago, no finished render (one that failed is no start) ──────────────────
  // Wider than the day between two runs: a 20-28h window missed every account created outside
  // 05:00-13:00 UTC. The flag below keeps it to one email.
  const day1Due = await db.workspace.findMany({
    where: {
      createdAt: { gte: new Date(now - 48 * HOUR_MS), lt: new Date(now - 20 * HOUR_MS) },
      neverActivatedNudgeSentAt: null,
      photos: { none: MADE },
    },
    select: { id: true },
  })
  let day1Sent = 0
  for (const ws of day1Due) {
    const claimed = await db.workspace.updateMany({
      where: { id: ws.id, neverActivatedNudgeSentAt: null },
      data: { neverActivatedNudgeSentAt: new Date() },
    })
    if (claimed.count === 0) continue
    const owner = await getOwner(ws.id)
    if (owner?.email) {
      await sendActivationNudgeEmail(owner.email, { name: owner.name ?? undefined }, asLocale(owner.locale))
      day1Sent++
    }
  }

  // ── 2. Day 3-6 final nudge: no finished render, one last time ───────────────
  // Three days wide, for the runs that fail; the flag keeps it to one email.
  const finalDue = await db.workspace.findMany({
    where: {
      createdAt: { gte: new Date(now - 6 * DAY_MS), lt: new Date(now - 3 * DAY_MS) },
      neverActivatedFinalNudgeSentAt: null,
      photos: { none: MADE },
    },
    select: { id: true },
  })
  let finalSent = 0
  for (const ws of finalDue) {
    const claimed = await db.workspace.updateMany({
      where: { id: ws.id, neverActivatedFinalNudgeSentAt: null },
      data: { neverActivatedFinalNudgeSentAt: new Date() },
    })
    if (claimed.count === 0) continue
    const owner = await getOwner(ws.id)
    if (owner?.email) {
      await sendFinalActivationNudgeEmail(owner.email, { name: owner.name ?? undefined }, asLocale(owner.locale))
      finalSent++
    }
  }

  // ── 3. Credits-exhausted follow-up: 2-5 days after the first notice, still at 0 ──
  const followupDue = await db.workspace.findMany({
    where: {
      creditsExhaustedEmailSentAt: { gte: new Date(now - 5 * DAY_MS), lt: new Date(now - 2 * DAY_MS) },
      creditsExhaustedFollowupSentAt: null,
      monthlyCredits: 0,
      bonusCredits: 0,
    },
    select: { id: true, plan: true },
  })
  let followupSent = 0
  for (const ws of followupDue) {
    const claimed = await db.workspace.updateMany({
      where: { id: ws.id, creditsExhaustedFollowupSentAt: null },
      data: { creditsExhaustedFollowupSentAt: new Date() },
    })
    if (claimed.count === 0) continue
    const owner = await getOwner(ws.id)
    if (owner?.email) {
      await sendCreditsExhaustedFollowupEmail(owner.email, { name: owner.name ?? undefined, paying: ws.plan !== 'FREE' }, asLocale(owner.locale))
      followupSent++
    }
  }

  return NextResponse.json({ day1Sent, finalSent, followupSent })
}
