import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { getWorkspaceSummary } from '@/lib/workspace-summary'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { ANGLED_BACKGROUNDS } from '@/lib/carBackgrounds'
import { isCarView } from '@/lib/car-view'
import { loadBackgroundReference } from '@/lib/background-reference.server'
import { loadLogo } from '@/lib/logo-overlay.server'
import { putLogoOnWall } from '@/lib/logo-wall.server'

// The dealer's logo on the wall of a decor, before any render: the very room a render would start
// from, shown in the editor. No image model, no credit.
export async function GET(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const decor = req.nextUrl.searchParams.get('decor') ?? ''
  const view = req.nextUrl.searchParams.get('view')
  if (!ANGLED_BACKGROUNDS.some(b => b.slug === decor) || !isCarView(view)) {
    return NextResponse.json({ error: 'Fond invalide.' }, { status: 400 })
  }
  const summary = await getWorkspaceSummary(session.user.id, session.user.email, session.user.name)
  const logoUrl = summary && (await getDefaultBrandKit(summary.workspaceId)).logoUrl
  if (!logoUrl) return NextResponse.json({ error: 'no_logo' }, { status: 404 })
  try {
    const room = await loadBackgroundReference(decor, view)
    const image = await putLogoOnWall(Buffer.from(room.base64, 'base64'), await loadLogo(logoUrl), decor, view)
    const small = await sharp(image).resize({ width: 800 }).jpeg({ quality: 82 }).toBuffer()
    return new NextResponse(new Uint8Array(small), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } })
  } catch (err) {
    console.error('[wall-preview]', err)
    return NextResponse.json({ error: 'Logo illisible' }, { status: 422 })
  }
}
