import { db } from '@/lib/db'
import { getPricingConfig, monthlyCreditsForPlan, creditsForSubscriptionPeriod, subscriptionInterval } from '@/lib/pricing'
import { isYearlyOnlyPlan, type BillingInterval } from '@/lib/billing-interval'
import { isSuperuserAccount } from '@/lib/superusers'

export interface WorkspaceSummary {
  userId: string
  email: string | null
  name: string | null
  workspaceId: string
  workspaceName: string
  plan: string
  monthlyCredits: number
  bonusCredits: number
  creditsRemaining: number
  /** The credits of one billing period: a month's, or a year's for a yearly subscription. */
  creditsPerMonth: number
  /** How the subscription is billed; null on a plan without one. */
  billingInterval: BillingInterval | null
  subscriptionStatus: string
  renewalDate: Date | null
  cancelAtPeriodEnd: boolean
  /** A Stripe customer exists (a plan or a pack was paid once): invoices are in the portal. */
  hasBillingAccount: boolean
  isSuperuser: boolean
  role: string
  emailVerified: boolean
  feedbackCreditGranted: boolean
}

// Shared by /api/me and the /app layout — having the layout fetch this server-side and
// pass it down means AppLayoutClient's sidebar renders with real data on first paint
// instead of showing "—" placeholders until a client-side round trip to /api/me resolves.
export async function getWorkspaceSummary(
  userId: string,
  email?: string | null,
  name?: string | null,
): Promise<WorkspaceSummary | null> {
  const [member, user] = await Promise.all([
    db.workspaceMember.findFirst({
      where:   { userId },
      include: { workspace: true },
      orderBy: { joinedAt: 'asc' },
    }),
    db.user.findUnique({ where: { id: userId }, select: { emailVerified: true } }),
  ])
  if (!member) return null

  const { workspace } = member
  const [isSuperuser, config] = await Promise.all([isSuperuserAccount({ id: userId }), getPricingConfig()])

  // creditsPerMonth keeps its name for the pages that read it, but is the period's allotment: a
  // yearly subscriber's year, granted at once (billing-interval.ts).
  const subscriptionId = workspace.stripeSubscriptionId && workspace.plan !== 'FREE' ? workspace.stripeSubscriptionId : null
  const billingInterval = !subscriptionId ? null : isYearlyOnlyPlan(workspace.plan) ? 'year' : await subscriptionInterval(workspace.id, subscriptionId)
  const creditsPerMonth = subscriptionId && billingInterval
    ? await creditsForSubscriptionPeriod(config, { workspaceId: workspace.id, subscriptionId, plan: workspace.plan, interval: billingInterval })
    : monthlyCreditsForPlan(config, workspace.plan)

  return {
    userId,
    email: email ?? null,
    name: name ?? null,
    workspaceId:        workspace.id,
    workspaceName:      workspace.name,
    plan:               isSuperuser ? 'UNLIMITED' : workspace.plan,
    monthlyCredits:      isSuperuser ? 999999 : workspace.monthlyCredits,
    bonusCredits:       isSuperuser ? 0 : workspace.bonusCredits,
    creditsRemaining:   isSuperuser ? 999999 : workspace.monthlyCredits + workspace.bonusCredits,
    creditsPerMonth:    isSuperuser ? 999999 : creditsPerMonth,
    billingInterval:    isSuperuser ? null : billingInterval,
    subscriptionStatus: workspace.subscriptionStatus,
    renewalDate:        workspace.renewalDate,
    cancelAtPeriodEnd:  workspace.cancelAtPeriodEnd,
    hasBillingAccount:  !!workspace.stripeCustomerId,
    isSuperuser,
    role: member.role,
    emailVerified: !!user?.emailVerified,
    feedbackCreditGranted: !!workspace.feedbackCreditGrantedAt,
  }
}
