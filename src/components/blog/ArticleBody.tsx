import type { ContentSegment } from '@/lib/markdown'
import { Callout } from './Callout'
import { FaqSection } from './FaqSection'
import { BlogCTA } from './BlogCTA'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { FAQ_HEADING } from '@/lib/blog'

// Markdown segments of an article or a photo guide. Text gets French non-breaking spaces (the
// parser's HTML has no ' ?' or ' :' inside its tags; text in other languages has no space there).

export async function ArticleBody({ segments }: { segments: ContentSegment[] }) {
  const tr = await getTr()
  return (
    <div className="article-body">
      {segments.map((segment, i) => {
        switch (segment.type) {
          case 'html':
            return <div key={i} dangerouslySetInnerHTML={{ __html: fr(segment.html) }} />
          case 'callout':
            return <Callout key={i} label={segment.label} html={fr(segment.html)} />
          case 'faq':
            return <FaqSection key={i} heading={FAQ_HEADING[tr.locale]} items={segment.items.map(it => ({ ...it, question: fr(it.question), answerHtml: fr(it.answerHtml) }))} />
          case 'cta':
            return <BlogCTA key={i} html={fr(segment.html)} label={tr('Essayer AutoStudio gratuitement')} />
          default:
            return null
        }
      })}
    </div>
  )
}
