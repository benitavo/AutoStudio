import { redirect } from 'next/navigation'
import { queryOf, type VideoQuery } from '../form.server'

/** The address of the video alone, before photos and video were made in one place. */
export default async function OldStudioPage({ searchParams }: { searchParams: VideoQuery }) {
  redirect(`/app/create${queryOf(await searchParams)}`)
}
