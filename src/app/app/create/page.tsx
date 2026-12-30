import { loadVideoForm, type VideoQuery } from '../video/form.server'
import StudioClient from './StudioClient'

// The one entry to make photos, a video, or both (choices.ts).
export default async function CreatePage({ searchParams }: { searchParams: VideoQuery }) {
  const { key, props, studio } = await loadVideoForm(searchParams)
  const { goal } = await searchParams
  return <StudioClient key={key} {...props} {...studio} initialGoal={goal === 'photos' ? 'photos' : null} />
}
