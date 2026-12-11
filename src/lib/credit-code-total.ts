// Kept apart from credit-codes.ts so the billing page (a client component) can show what a code
// gives without bundling the list of codes into public JavaScript.

/** Total monthly credits a code gives for the first period of a plan with this allotment. */
export function firstPeriodTotal(
  code: { firstPeriodCredits?: number; firstPeriodMultiplier?: number },
  planCredits: number,
): number {
  const byMultiplier = code.firstPeriodMultiplier ? Math.round(planCredits * code.firstPeriodMultiplier) : 0
  return Math.max(planCredits, code.firstPeriodCredits ?? 0, byMultiplier)
}
