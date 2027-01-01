// The gallery of the home page from the films its owner made in the app (« Créer », 31/12/2026), named
// one by one in gallery_films.json. Each is fetched, brought down to the size of the page and given its poster.
//
// Run by the production build of Vercel, whose machine reaches the site's storage, until the files it
// leaves in public/exemples can be committed from a machine that reaches it too: run it there with
// --force, commit, and take the step out of `vercel-build`. It reads public
// addresses only: no database, no key, nothing written elsewhere. If anything fails, the build goes
// on with the gallery as it was.
//   npx tsx scripts/marketing/gallery_films.ts --force    (from any machine that reaches the storage)
import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import sharp from 'sharp'

const run = promisify(execFile)
const OUT = path.join('public', 'exemples')
/** Kept by Vercel from one build to the next: a film already reduced is not fetched again. */
const KEPT = path.join('.next', 'cache', 'galerie')
/** The poster: once the opening title is up. */
const POSTER_AT = 1.5
const MAX_MS = 20 * 60_000

async function reduce(name: string, url: string, dir: string) {
  // The address names the file: a film made again is another one.
  if (existsSync(path.join(dir, `${name}.url`)) && readFileSync(path.join(dir, `${name}.url`), 'utf8') === url) return
  const [w, h] = name.includes('-vertical-') ? [360, 640] : [640, 360]
  const file = path.join(dir, name)
  const source = `${file}.source`
  const res = await fetch(url, { signal: AbortSignal.timeout(90_000) })
  if (!res.ok) throw new Error(`${name}: ${res.status}`)
  writeFileSync(source, Buffer.from(await res.arrayBuffer()))
  await run(ffmpeg.path, ['-v', 'error', '-y', '-i', source, '-vf', `scale=${w}:${h}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', `${file}.mp4`])
  await run(ffmpeg.path, ['-v', 'error', '-y', '-ss', String(POSTER_AT), '-i', source, '-frames:v', '1', '-vf', `scale=${w}:${h}`, `${file}.png`])
  await sharp(`${file}.png`).webp({ quality: 78 }).toFile(`${file}.webp`)
  rmSync(source)
  rmSync(`${file}.png`)
  writeFileSync(`${file}.url`, url)
}

async function main() {
  if (process.env.VERCEL_ENV !== 'production' && !process.argv.includes('--force')) return
  const started = Date.now()
  const films = Object.entries(JSON.parse(readFileSync('scripts/marketing/gallery_films.json', 'utf8')) as Record<string, string>)
  const dir = KEPT
  mkdirSync(dir, { recursive: true })
  const queue = [...films]
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let film = queue.shift(); film; film = queue.shift()) {
      if (Date.now() - started > MAX_MS) throw new Error('trop long')
      await reduce(film[0], film[1], dir)
    }
  }))
  // Only once they are all there: a gallery half old and half new would show two kinds of films.
  for (const [name] of films) for (const ext of ['mp4', 'webp']) copyFileSync(path.join(dir, `${name}.${ext}`), path.join(OUT, `${name}.${ext}`))
  console.log(`[galerie] ${films.length} films prêts en ${Math.round((Date.now() - started) / 1000)} s`)
}

main().catch(err => console.warn('[galerie] inchangée :', err instanceof Error ? err.message : err))
