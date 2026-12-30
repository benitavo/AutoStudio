import { getTr } from '@/i18n/tr.server'

export async function generateMetadata() {
  const tr = await getTr()
  return { title: tr('Créer') }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
