// Offline check of the room picture sent with a car (background-reference.server.ts, car-view.ts):
// every decor has its picture for every view, and each photo gets the one of its own side.
// No network, no cost.
//   npm run check:backgrounds
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { ANGLED_BACKGROUNDS, CAR_BACKGROUNDS, hasAngles, isModelledRoom } from '../src/lib/carBackgrounds'
import { loadBackgroundReference, loadFlatDecor } from '../src/lib/background-reference.server'
import { CAR_VIEWS, chooseView, guidedFileName, viewFromReading, viewOfFileName } from '../src/lib/car-view'
import { putLogoOnWall } from '../src/lib/logo-wall.server'
import { GUIDED_SHOTS } from '../src/lib/guided-shots'

async function main() {
  assert.equal(CAR_VIEWS.length, 8)

  // Every picture exists, in 4:3 like the guided photos, and none is another one's copy.
  for (const b of ANGLED_BACKGROUNDS) {
    const seen = new Set<string>()
    for (const { id } of CAR_VIEWS) {
      const r = await loadBackgroundReference(b.slug, id)
      const { width = 0, height = 0, format } = await sharp(Buffer.from(r.base64, 'base64')).metadata()
      assert.equal(format, 'jpeg', `${b.slug}/${id}`)
      assert.ok(width >= 1200 && Math.abs(width / height - 4 / 3) < .01, `${b.slug}/${id} : ${width}x${height}`)
      assert.equal(r.view, id)
      seen.add(r.base64)
    }
    assert.equal(seen.size, CAR_VIEWS.length, `${b.slug} : une image par angle`)
  }
  // The dealer's logo on the wall: whole, readable from left to right (red then blue), in the upper
  // half of the picture, and nothing else touched. Dark or light, it stands out from every wall.
  const flag = await sharp({ create: { width: 300, height: 100, channels: 4, background: '#e01010' } })
    .composite([{ input: { create: { width: 150, height: 100, channels: 4, background: '#1010e0' } }, left: 150, top: 0 }]).png().toBuffer()
  for (const b of ANGLED_BACKGROUNDS) for (const { id } of CAR_VIEWS) {
    const room = Buffer.from((await loadBackgroundReference(b.slug, id)).base64, 'base64')
    const { data, info } = await sharp(await putLogoOnWall(room, flag, b.slug, id)).raw().toBuffer({ resolveWithObject: true })
    const before = await sharp(room).raw().toBuffer()
    const seen = { red: [] as number[], blue: [] as number[] }
    let strays = 0
    for (let i = 0; i < data.length; i += 3) {
      const [x, y] = [(i / 3) % info.width, Math.floor(i / 3 / info.width)]
      if (data[i] > 170 && data[i + 1] < 70 && data[i + 2] < 70) seen.red.push(x)
      else if (data[i + 2] > 170 && data[i] < 70 && data[i + 1] < 70) seen.blue.push(x)
      else if (y > info.height / 2 && Math.abs(data[i] - before[i]) > 40) strays++
    }
    const mean = (l: number[]) => l.reduce((a, c) => a + c, 0) / l.length
    const at = `${b.slug}/${id}`
    assert.ok(seen.red.length > 1500 && seen.blue.length > 1500, `${at} : logo entier (${seen.red.length}, ${seen.blue.length})`)
    assert.ok(mean(seen.red) < mean(seen.blue), `${at} : logo à l'endroit`)
    assert.ok(Math.min(...seen.red) > 5 && Math.max(...seen.blue) < info.width - 5, `${at} : logo dans le cadre`)
    assert.equal(strays, 0, `${at} : le reste du décor intact`)
  }

  // The decors that are not 3D rooms: never asked for as one. Those drawn from every side send the
  // picture of the photo's own side, one per side, each a 4:3 JPEG; the others their one picture,
  // big enough, whatever the side.
  const flat = CAR_BACKGROUNDS.filter(b => !isModelledRoom(b.slug))
  assert.ok(flat.length >= 8)
  assert.ok(flat.filter(b => hasAngles(b.slug)).length >= 2)
  for (const b of flat) {
    await assert.rejects(loadBackgroundReference(b.slug, 'avant'))
    const seen = new Set<string>()
    for (const { id } of CAR_VIEWS) {
      const r = await loadFlatDecor(b.slug, id)
      const { width = 0, height = 0, format } = await sharp(Buffer.from(r.base64, 'base64')).metadata()
      assert.equal(format, 'jpeg', `${b.slug}/${id}`)
      if (hasAngles(b.slug)) {
        assert.equal(r.view, id)
        assert.ok(width >= 1200 && Math.abs(width / height - 4 / 3) < .01, `${b.slug}/${id} : ${width}x${height}`)
      } else {
        assert.equal(r.view, null)
        assert.ok(width >= 1200, `${b.slug} : ${width}`)
      }
      seen.add(r.base64)
    }
    assert.equal(seen.size, hasAngles(b.slug) ? CAR_VIEWS.length : 1, `${b.slug} : une image par angle, ou une seule`)
    // No side given, or a side that is not one: the decor's own picture.
    assert.equal((await loadFlatDecor(b.slug)).view, null)
    assert.equal((await loadFlatDecor(b.slug, '../../secret')).view, null)
  }
  for (const b of ANGLED_BACKGROUNDS) await assert.rejects(loadFlatDecor(b.slug, 'avant'))
  await assert.rejects(loadFlatDecor('inconnu'))

  await assert.rejects(loadBackgroundReference('inconnu', 'avant'))
  await assert.rejects(loadBackgroundReference('studio-noir', '../../secret'))

  // The guided shoot's file names carry the view; any other name says nothing.
  GUIDED_SHOTS.forEach((s, i) => assert.equal(viewOfFileName(guidedFileName(i, 'jpg')), s.id))
  assert.equal(viewOfFileName(guidedFileName(0, 'HEIC')), 'avant')
  for (const name of ['IMG_2041.jpg', '1-photo.jpg', 'avant.jpg', '']) assert.equal(viewOfFileName(name), undefined)

  // What is seen on an imported photo. From the car's left front, its nose is on the left of the
  // picture; from its left back, its tail is on the right.
  assert.equal(viewFromReading({ sideOn: true, nearEndSide: 'left', visibleEnd: 'front', frontSide: 'left' }), 'profil-gauche')
  assert.equal(viewFromReading({ sideOn: true, nearEndSide: 'right', visibleEnd: 'back', frontSide: 'left' }), 'profil-gauche')
  assert.equal(viewFromReading({ sideOn: false, nearEndSide: 'left', visibleEnd: 'front', frontSide: 'left' }), 'trois-quarts-avant-gauche')
  const read = (nearEndSide: unknown, visibleEnd?: unknown, frontSide?: unknown) => viewFromReading({ nearEndSide, visibleEnd, frontSide })
  assert.equal(read('left', 'front'), 'trois-quarts-avant-gauche')
  assert.equal(read('right', 'front'), 'trois-quarts-avant-droit')
  assert.equal(read('right', 'back'), 'trois-quarts-arriere-gauche')
  assert.equal(read('left', 'back'), 'trois-quarts-arriere-droit')
  assert.equal(read('none', 'front'), 'avant')
  assert.equal(read('none', 'back'), 'arriere')
  assert.equal(read('none', 'none', 'left'), 'profil-gauche')
  assert.equal(read('none', 'none', 'right'), 'profil-droit')
  // A profile whose headlights show is a profile all the same.
  assert.equal(read('none', 'front', 'left'), 'profil-gauche')
  assert.equal(read('none', 'back', 'right'), 'profil-droit')
  // Half an answer keeps the right slant; no answer says nothing.
  assert.equal(read('left'), 'trois-quarts-avant-gauche')
  assert.equal(read('right', 'none'), 'trois-quarts-avant-droit')
  assert.equal(read('none', 'none', 'none'), null)
  assert.equal(read(undefined, 'front'), null)
  assert.equal(read('up', 'front'), null)

  // The guided step wins, unless the car clearly runs off the other way.
  assert.equal(chooseView('profil-gauche', 'trois-quarts-avant-gauche'), 'profil-gauche')
  assert.equal(chooseView('arriere', null), 'arriere')
  assert.equal(chooseView('trois-quarts-avant-gauche', 'trois-quarts-avant-droit'), 'trois-quarts-avant-droit')
  assert.equal(chooseView('trois-quarts-avant-gauche', 'avant'), 'trois-quarts-avant-gauche')
  assert.equal(chooseView(undefined, 'arriere'), 'arriere')
  assert.equal(chooseView(undefined, null), 'avant')

  console.log('OK : un fond par angle pour chaque décor, choisi selon le côté photographié')
}
main().catch(err => { console.error(err); process.exit(1) })
