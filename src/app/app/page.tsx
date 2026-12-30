import { redirect } from 'next/navigation'

/** The space opens on what the dealer came to do. This address stays: sign-in and emails lead to it. */
export default function SpacePage() {
  redirect('/app/create')
}
