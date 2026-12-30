import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { getWorkspaceSummary } from '@/lib/workspace-summary'
import { ChosenPlanBanner } from '../_components/ChosenPlanBanner'
import { loadVideoForm, type VideoQuery } from '../video/form.server'
import StudioClient from './StudioClient'

// The one entry to make photos, a video, or both (choices.ts).
export default async function CreatePage({ searchParams }: { searchParams: VideoQuery }) {
  const { key, props, studio } = await loadVideoForm(searchParams)
  const { goal } = await searchParams
  // Where every sign-in arrives: the plan chosen before the account existed is recalled here.
  const session = await getSessionOrDevBypass()
  const account = session?.user?.id ? await getWorkspaceSummary(session.user.id, session.user.email, session.user.name) : null
  return <>
    {account?.plan === 'FREE' && account.emailVerified && <ChosenPlanBanner />}
    <StudioClient key={key} {...props} {...studio} initialGoal={goal === 'photos' ? 'photos' : null} />
  </>
}
