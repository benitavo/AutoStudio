import { Link } from '@/i18n/routing'
import { cn } from '@/lib/utils'
import { getTr } from '@/i18n/tr.server'

export async function GuideSignupButton({ className, full }: { className?: string; full?: boolean }) {
  const tr = await getTr()
  return (
    <Link href="/signup" className={cn('btn btn-primary', full && 'w-full', className)}>
      {tr('Essayer gratuitement')}
    </Link>
  )
}
