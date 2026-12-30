import { redirect } from 'next/navigation'
import { loadVideoForm, type VideoQuery } from './form.server'
import VideoClient from './VideoClient'

export default async function VideoPage({ searchParams }: { searchParams: VideoQuery }) {
  const { key, template, props } = await loadVideoForm(searchParams)
  // A signature film is corrected where it was made: this form knows nothing of its choices.
  if (props.correction && template === 'signature') redirect(`/app/video/studio?correct=${key}`)
  return <VideoClient key={key} {...props} />
}
