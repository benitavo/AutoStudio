import type { FaqItem } from '@/lib/markdown'

// The questions at the end of an article: every answer shown (they are short, and search engines
// read them with the page's FAQPage data).
export function FaqSection({ items, showHeading = true, heading = 'Questions fréquentes' }: { items: FaqItem[]; showHeading?: boolean; heading?: string }) {
  return (
    <div className="not-prose my-8">
      {showHeading && <h2 className="font-display mb-4 text-[1.875rem] font-extrabold leading-tight text-ink">{heading}</h2>}
      <dl className="divide-y divide-as-line border-y border-as-line">
        {items.map(item => (
          <div key={item.question} className="py-4">
            <dt className="text-[1.0625rem] font-semibold text-ink">{item.question}</dt>
            <dd
              className="mt-1.5 text-[15px] leading-relaxed text-as-muted [&_a]:text-as-amber [&_a]:underline [&_em]:italic [&_strong]:font-semibold [&_strong]:text-ink"
              dangerouslySetInnerHTML={{ __html: item.answerHtml }}
            />
          </div>
        ))}
      </dl>
    </div>
  )
}
