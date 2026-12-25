/**
 * Offline checks of the guided shoot (src/lib/guided-shots.ts): seven angles once around the car,
 * the advice given for the way the phone is held, upright or on its side, and the 4:3 photo cut
 * from the camera's picture.
 *
 *   npx tsx scripts/check-guided-shots.ts   (npm run check:guided-shots)
 */
import assert from 'node:assert/strict'
import { GUIDED_SHOTS, adviseHold, frameCrop, nextMissing, readHold } from '../src/lib/guided-shots'
import { OUTLINES } from '../src/components/app/guided-shoot-outlines'

assert.equal(GUIDED_SHOTS.length, 7)
assert.equal(new Set(GUIDED_SHOTS.map(s => s.id)).size, 7)
GUIDED_SHOTS.forEach((s, i) => {
  assert.ok(OUTLINES[s.view].body.startsWith('M'), `${s.id} : gabarit`)
  assert.equal(s.mirrored, s.azimuth > 180, `${s.id} : gabarit en miroir du côté droit seulement`)
  if (i) assert.ok(s.azimuth > GUIDED_SHOTS[i - 1].azimuth, `${s.id} : dans l'ordre du tour`)
})

// Upright phone: beta 90 is vertical, less than 90 leans it back so that the camera looks down.
const upright = (down: number) => readHold(90 - down, 0)
assert.ok(Math.abs(upright(6).down - 6) < 1e-6)
assert.equal(adviseHold(upright(6), false), 'good')
assert.equal(adviseHold(upright(15), false), 'too-high')
assert.equal(adviseHold(upright(-5), false), 'too-low')

// On its side, either way round: gamma near ±90, the same advice.
for (const side of [1, -1]) {
  const hold = (down: number) => readHold(0, side * (90 - down))
  assert.ok(Math.abs(hold(6).down - 6) < 1e-6)
  assert.equal(hold(6).sideways, true)
  assert.equal(adviseHold(hold(6), true), 'good')
  assert.equal(adviseHold(hold(15), true), 'too-high')
  assert.equal(adviseHold(hold(-5), true), 'too-low')
  // The page stayed upright: rotation is locked on the phone.
  assert.equal(adviseHold(hold(6), false), 'rotation-locked')
  // Leaning towards one end.
  assert.equal(adviseHold(readHold(10, side * 84), true), 'crooked')
}

// What is shown is what is kept: a centred 4:3 picture, from an upright or a wide stream.
assert.deepEqual(frameCrop(1920, 1080), { x: 240, y: 0, width: 1440, height: 1080 })
assert.deepEqual(frameCrop(1080, 1920), { x: 0, y: 555, width: 1080, height: 810 })
assert.deepEqual(frameCrop(2560, 1920), { x: 0, y: 0, width: 2560, height: 1920 })

// After a photo: the next one missing, going back to the ones skipped, then none.
assert.equal(nextMissing([true, false, false], 0), 1)
assert.equal(nextMissing([false, true, true], 2), 0)
assert.equal(nextMissing([true, true, true], 1), null)
assert.equal(nextMissing([false, false], 0), 1)

console.log('guided shots: OK')
