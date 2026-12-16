import { NextRequest, NextResponse } from 'next/server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { findCreditCode } from '@/lib/credit-codes'

// Lets /app/billing say what a credit code gives before the customer pays. Checkout checks the
// code again on its own, so this answer is only for display.
export async function GET(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const workspaceId = req.nextUrl.searchParams.get('workspaceId')
  const raw = req.nextUrl.searchParams.get('code')
  if (!workspaceId || !raw) {
    return NextResponse.json({ error: 'workspaceId and code are required' }, { status: 400 })
  }

  const member = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: session.user.id } },
    select: { id: true },
  })
  if (!member) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const code = findCreditCode(raw, workspaceId)
  if (!code) return NextResponse.json({ error: 'Ce code est inconnu ou n’est plus valable.' }, { status: 404 })

  return NextResponse.json({
    code: code.code,
    firstPeriodCredits: code.firstPeriodCredits ?? null,
    firstPeriodMultiplier: code.firstPeriodMultiplier ?? null,
  })
}
