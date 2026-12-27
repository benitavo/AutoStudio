// The demonstration video of the home page and of /features, one per language: npx tsx
// scripts/marketing/demo/presentation-videos.ts
// Drawn by the product's own renderer from a real render. The car is an invented one (ASSETS.md), so
// its figures are too: the page says so. No voice: it needs the Gemini key, and the page says that
// as well. Once a real one is recorded, replace the files and the caption (VideoPromo.tsx).
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { path as ffmpeg } from '@ffmpeg-installer/ffmpeg'
import sharp from 'sharp'
import { renderPresentationVideo } from '../../../src/lib/presentation-video/render.server'
import { DEMO_COMMENTARY } from '../../../src/lib/presentation-video/demo'

const OUT = 'public/video'

async function main() {
  mkdirSync(OUT, { recursive: true })
  const photo = await sharp(readFileSync('public/renders/sportive/showroom-lumiere.webp')).png().toBuffer()
  for (const [locale, lines] of Object.entries(DEMO_COMMENTARY)) {
    const film = await renderPresentationVideo({ photos: [photo], format: 'vertical', text: lines.join('\n'), music: true })
    const full = `${OUT}/${locale}-full.mp4`
    writeFileSync(full, film.video)
    // Shown about 300 px wide: 720 px is enough, and light on a phone's connection.
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', full, '-vf', 'scale=720:-2', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', `${OUT}/presentation-${locale}.mp4`])
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-ss', '5', '-i', full, '-frames:v', '1', `${OUT}/${locale}.png`])
    await sharp(`${OUT}/${locale}.png`).resize(720).webp({ quality: 80 }).toFile(`${OUT}/presentation-${locale}.webp`)
    rmSync(full); rmSync(`${OUT}/${locale}.png`)
    console.log(locale, film.timeline.seconds.toFixed(1), 's')
  }
}
main().catch(err => { console.error(err); process.exit(1) })
