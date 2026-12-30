import { loadVideoForm, type VideoQuery } from '../form.server'
import StudioClient from './StudioClient'

// The signature film, made step by step (src/lib/presentation-video/signature.ts).
export default async function StudioPage({ searchParams }: { searchParams: VideoQuery }) {
  const { key, props, studio } = await loadVideoForm(searchParams)
  return <StudioClient key={key} {...props} {...studio} />
}
