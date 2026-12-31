// The gallery of the home page from films made in the app (« Créer »): each one is fetched, brought
// down to the size of the page, and given its poster. The list says which film is which:
//   { "citadine-rouge|landscape|fr": { "url": "https://…" }, … }
//   npx tsx scripts/marketing/gallery_films.ts films.json
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

const SIZE = { landscape: [640, 360], vertical: [360, 640] } as const
const OUT = 'public/exemples'
/** The poster: once the opening title is up. */
const POSTER_AT = 1.5

async function main() {
  const films = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Record<string, { url: string }>
  const dir = mkdtempSync(path.join(tmpdir(), 'galerie-'))
  mkdirSync(OUT, { recursive: true })
  for (const [key, { url }] of Object.entries(films)) {
    const [car, format, locale] = key.split('|') as [string, keyof typeof SIZE, string]
    const [w, h] = SIZE[format]
    const source = existsSync(url) ? url : path.join(dir, `${car}-${format}-${locale}.mp4`)
    if (source !== url) {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${key}: ${res.status}`)
      writeFileSync(source, Buffer.from(await res.arrayBuffer()))
    }
    const name = path.join(OUT, `${car}-${format}-${locale}`)
    execFileSync(ffmpeg.path, ['-v', 'error', '-y', '-i', source, '-vf', `scale=${w}:${h}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', `${name}.mp4`])
    const poster = path.join(dir, 'poster.png')
    execFileSync(ffmpeg.path, ['-v', 'error', '-y', '-ss', String(POSTER_AT), '-i', source, '-frames:v', '1', '-vf', `scale=${w}:${h}`, poster])
    await sharp(poster).webp({ quality: 78 }).toFile(`${name}.webp`)
    console.log(name)
  }
}
void main()
