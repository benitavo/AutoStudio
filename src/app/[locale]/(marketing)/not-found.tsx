import { Link } from '@/i18n/routing'
import { getTr } from '@/i18n/tr.server'
import { H2, SOFT } from '@/components/croquis/styles'
import { cn } from '@/lib/utils'

export default async function NotFound() {
  const tr = await getTr()
  return (
    <section className="page-container flex min-h-[60vh] flex-col items-start justify-center py-16">
      <h1 className={cn(H2, 'text-as-ink')}>{tr('Cette page n\'existe pas ou plus.')}</h1>
      <p className={cn('mt-4 max-w-[36em] text-lg', SOFT)}>{tr('L\'adresse a peut-être changé. Repartez de l\'accueil, ou parcourez nos guides photo.')}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">{tr('Retour à l\'accueil')}</Link>
        <Link href="/guides" className="btn btn-secondary">{tr('Voir les guides photo')}</Link>
      </div>
    </section>
  )
}
