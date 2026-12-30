import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { getWorkspaceSummary } from '@/lib/workspace-summary'
import { ChosenPlanBanner } from '../_components/ChosenPlanBanner'
import { loadVideoForm, type VideoQuery } from '../video/form.server'
import { firstGoal } from './choices'
import StudioClient from './StudioClient'

// The one entry to make photos, a video, or both (choices.ts).
export default async function CreatePage({ searchParams }: { searchParams: VideoQuery }) {
  const { key, props, studio } = await loadVideoForm(searchParams)
  const { goal, photos } = await searchParams
  // Where every sign-in arrives: the plan chosen before the account existed is recalled here.
  const session = await getSessionOrDevBypass()
  const account = session?.user?.id ? await getWorkspaceSummary(session.user.id, session.user.email, session.user.name) : null
  // Pictures sent from the library are sent to make a film of them.
  const initialGoal = firstGoal(goal, {
    askedFilm: !!photos, free: account?.plan === 'FREE', credits: props.initialCredits, filmCost: props.costs.video + props.costs.text,
  })
  return <>
    {account?.plan === 'FREE' && account.emailVerified && <ChosenPlanBanner />}
    <StudioClient key={key} {...props} {...studio} initialGoal={initialGoal} paying={!!account && account.plan !== 'FREE'} emailVerified={!!account?.emailVerified} />
  </>
}
