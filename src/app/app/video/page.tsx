import { redirect } from 'next/navigation'
import { loadVideoForm, queryOf, type VideoQuery } from './form.server'
import VideoClient from './VideoClient'

/**
 * The report, corrected where it was made. Everything else is made in /app/create; the form itself
 * still opens with ?simple=1.
 */
export default async function VideoPage({ searchParams }: { searchParams: VideoQuery }) {
  const query = await searchParams
  if (!query.correct && !query.simple) redirect(`/app/create${queryOf(query)}`)
  const { key, template, props } = await loadVideoForm(searchParams)
  // A signature film is corrected where it was made: this form knows nothing of its choices.
  if (props.correction && template === 'signature') redirect(`/app/create?correct=${key}`)
  return <VideoClient key={key} {...props} />
}
