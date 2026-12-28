import path from 'node:path'
import Image from 'next/image'
import sharp from 'sharp'
import { cn } from '@/lib/utils'

// A picture or a film in the body of an article. The real size is read from the file, so the page
// keeps its place while it loads. Nothing of a film is downloaded before the visitor presses play.
export async function ArticleMedia({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  const film = src.endsWith('.mp4')
  const still = film ? src.replace(/\.mp4$/, '.webp') : src
  const { width = 1600, height = 900 } = await sharp(path.join(process.cwd(), 'public', still)).metadata().catch(() => ({ width: undefined, height: undefined }))
  // An upright film is shown at a phone's width: across the page it would be taller than the screen.
  return (
    <figure className={cn('my-10', height > width && 'mx-auto max-w-[20rem]')}>
      {film ? (
        <video controls playsInline preload="none" poster={still} width={width} height={height} aria-label={alt} className="block h-auto w-full rounded-card bg-as-ink">
          <source src={src} type="video/mp4" />
        </video>
      ) : (
        <Image src={src} alt={alt} width={width} height={height} sizes="(min-width: 800px) 768px, 100vw" className="block h-auto w-full rounded-card" />
      )}
      {caption && <figcaption className="mt-3 text-sm leading-relaxed text-as-muted">{caption}</figcaption>}
    </figure>
  )
}
