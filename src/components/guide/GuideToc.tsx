import { getTr } from '@/i18n/tr.server'
import { GuideSignupButton } from './GuideSignupButton'

interface TocEntry { id: string; label: string }

export async function GuideTocSidebar({ toc }: { toc: TocEntry[] }) {
  const tr = await getTr()
  return (
    <aside className="hidden w-64 shrink-0 lg:block">
      <div className="sticky top-[calc(var(--header-h)+1.5rem)]">
        <p className="mb-3 text-sm font-bold text-ink">{tr('Sommaire')}</p>
        <nav aria-label={tr('Sommaire')} className="mb-6 flex flex-col gap-0.5 border-l border-as-line">
          {toc.map((item, i) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="-ml-px border-l-2 border-transparent px-3 py-1.5 text-sm text-as-muted transition-colors hover:border-as-action hover:text-ink"
            >
              {i + 1}. {item.label}
            </a>
          ))}
        </nav>
        <GuideSignupButton full />
      </div>
    </aside>
  )
}

export async function GuideTocMobile({ toc }: { toc: TocEntry[] }) {
  const tr = await getTr()
  return (
    <details className="group not-prose mb-10 rounded-card border border-as-line lg:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-bold text-ink [&::-webkit-details-marker]:hidden">
        {tr('Sommaire')}
        <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" fill="none">
          <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <nav aria-label={tr('Sommaire')} className="flex flex-col gap-0.5 px-3 pb-4">
        {toc.map((item, i) => (
          <a key={item.id} href={`#${item.id}`} className="rounded-img px-3 py-2 text-sm text-as-muted hover:bg-as-surface hover:text-ink">
            {i + 1}. {item.label}
          </a>
        ))}
      </nav>
    </details>
  )
}
