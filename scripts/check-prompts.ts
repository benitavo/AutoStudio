// Offline check of the render prompt (src/lib/carPrompts.ts): the car must end up parked square in
// the dealer's room, seen from the photo's own camera. Until 2026-12-14 the prompt asked both to
// keep IMAGE 1's angle and to match IMAGE 2's perspective, and the model pasted the room
// frontally behind a car seen in three-quarter view (walls and floor joints askew to the car).
//   npm run check:prompts
import assert from 'node:assert/strict'
import { buildBackgroundSwapPrompt, buildInteriorDecorPrompt } from '../src/lib/carPrompts'
import { CAR_BACKGROUNDS } from '../src/lib/carBackgrounds'

const p = buildBackgroundSwapPrompt()

// The contradiction is gone: IMAGE 2 no longer dictates the perspective.
assert.ok(!/Match the lighting and perspective of IMAGE 2/i.test(p), 'IMAGE 2 must not set the perspective')
// IMAGE 2 is the place, not a framing to copy.
assert.match(p, /IMAGE 2 shows the PLACE/i)
// The place is rebuilt from IMAGE 1's camera, horizon included.
assert.match(p, /camera (position|height)[^.]*IMAGE 1/i)
assert.match(p, /horizon/i)
// The car is parked square to a main wall or the glass front.
assert.match(p, /parallel\s+or\s+perpendicular/i)
// Floor and wall lines run to the same vanishing points as the car's own lines.
assert.match(p, /vanishing\s+point/i)
// A car seen in three-quarter view needs the room turned with it: the reference backgrounds are
// head-on photos, and the first trials (2026-12-14) kept them head-on behind a car at 35°.
assert.match(p, /two-point\s+perspective/i)
assert.match(p, /three-quarter/i)
// Wheels on the floor, a contact shadow under each.
assert.match(p, /every wheel|all four wheels|each wheel/i)
// The vehicle rules are kept.
assert.match(p, /pixel-identical/i)
assert.match(p, /never invent or alter text/i)
// The model recognised a coupé in a trial and put its maker's emblem on a bonnet that had none.
assert.match(p, /Never\s+add\s+a\s+badge,\s+emblem,\s+logo/i)
// The dealer's own request still reaches the model.
assert.match(buildBackgroundSwapPrompt('fond plus clair'), /"fond plus clair"/)

// A seamless studio has no wall, corner or floor joint: the parking clause would invite the model
// to invent them on a cyclorama. Studios keep the instruction their site renders were made with
// (24/11/2026), plus the no-added-badge rule; the room choice goes by the background's own flag.
const studio = buildBackgroundSwapPrompt(undefined, 'seamless')
assert.ok(!/PARKING|wall|corner|joint|vanishing/i.test(studio), 'no wall, corner or joint asked of a studio')
assert.match(studio, /Replace the background of IMAGE 1 with the exact scene shown in IMAGE 2/)
assert.match(studio, /Keep the exact camera angle, framing, and perspective of IMAGE 1/)
assert.match(studio, /contact shadows/i)
assert.match(studio, /pixel-identical/i)
assert.match(studio, /Never\s+add\s+a\s+badge,\s+emblem,\s+logo/i)
assert.match(buildBackgroundSwapPrompt('fond plus clair', 'seamless'), /"fond plus clair"/)
assert.equal(buildBackgroundSwapPrompt(undefined, 'walls'), p, 'a room with walls keeps the parking clause')

// Behind the glass of a photo of the inside too.
assert.ok(!/IMAGE 3|LOGO:/.test(buildInteriorDecorPrompt(undefined, 'walls')), 'no logo unless asked')
for (const room of ['walls', 'seamless'] as const) assert.match(buildInteriorDecorPrompt(undefined, room, true), /three images[\s\S]*IMAGE 3 is the dealer's own logo/)

// The dealer's logo on the wall, only when he asks for it: a third image, to be copied exactly.
for (const room of ['walls', 'seamless'] as const) {
  const plain = buildBackgroundSwapPrompt('fond plus clair', room)
  assert.ok(!/IMAGE 3|LOGO:/.test(plain), 'no logo unless asked')
  for (const kind of ['sign', 'add'] as const) {
    const withLogo = buildBackgroundSwapPrompt('fond plus clair', room, kind)
    assert.match(withLogo, /three images/)
    assert.match(withLogo, /IMAGE 3 is the dealer's own logo/)
    assert.match(withLogo, /same letters/)
    assert.match(withLogo, /never on the vehicle/)
    assert.equal(withLogo.match(/IMAGE 3 is/g)?.length, 1)
    // Nothing else of the prompt changes.
    assert.equal(withLogo.replace(/\n\nDEALER'S LOGO:[\s\S]*?(?=\n\nMOOD:)/, '').replace('three images', 'two images'), plain)
  }
}
const seamless = Object.fromEntries(CAR_BACKGROUNDS.map(b => [b.slug, b.seamless]))
assert.deepEqual(seamless, { 'showroom-lumiere': false, 'studio-noir': true, 'studio-blanc': true, 'showroom-nuit': false })

// A photo of the inside: only the outside changes, the cabin is neither relit nor tidied up.
for (const room of ['walls', 'seamless'] as const) {
  const inside = buildInteriorDecorPrompt('fond plus clair', room)
  assert.match(inside, /Replace ONLY the surroundings/)
  assert.match(inside, /windscreen[\s\S]*open door/)
  assert.match(inside, /pixel-identical to IMAGE 1/)
  assert.match(inside, /do not relight/)
  assert.match(inside, /every trace of wear/)
  assert.match(inside, /Never invent, complete or alter any text or number/)
  assert.match(inside, /"fond plus clair"/)
}
assert.ok(!/\bwalls?\b|corner|joint/i.test(buildInteriorDecorPrompt(undefined, 'seamless')), 'no wall asked of a studio')

console.log('OK : consigne de rendu (perspective, voiture intacte, demande du client, studios sans murs)')
