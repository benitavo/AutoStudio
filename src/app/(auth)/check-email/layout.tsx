import { getTr } from '@/i18n/tr.server'

// The page itself runs in the browser and cannot name its tab.
export async function generateMetadata() {
  const tr = await getTr()
  return { title: tr('Vérifiez votre e-mail') }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
