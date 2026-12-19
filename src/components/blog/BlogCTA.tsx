import { Link } from '@/i18n/routing'

// The call to action inside an article: the article's own sentence, then the trial button.
export function BlogCTA({ html, label = 'Essayer AutoStudio gratuitement' }: { html: string; label?: string }) {
  return (
    <div className="not-prose my-10 rounded-card bg-as-surface px-6 py-6">
      <div
        className="text-[15px] leading-relaxed text-as-ink [&_strong]:font-semibold [&_strong]:text-ink"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <Link href="/signup" className="btn btn-primary mt-4">{label}</Link>
    </div>
  )
}
