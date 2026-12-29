// Offline check of the stock (« Mon parc »): the sheet's fields, the price crossed out, the texts put
// together from the sheet, the figures a model may not invent, and the free corrections of a video.
//   npm run check:vehicles
import assert from 'node:assert/strict'
import { makeTr } from '../src/i18n/tr-core'
import { inventsFigures, plainTexts, type AdCar } from '../src/lib/vehicle-ad'
import { newSlug, previousPriceAfter, readVehiclePatch, statusOf, whatsappNumber, wholeNumber } from '../src/lib/vehicles'
import { displayPhone } from '../src/lib/phone'
import { correctionsLeft, hadText, MAX_CORRECTIONS, samePictures } from '../src/lib/presentation-video/correction'

const patchOf = (body: unknown) => { const r = readVehiclePatch(body); assert('patch' in r, JSON.stringify(r)); return r.patch }
const errorOf = (body: unknown) => { const r = readVehiclePatch(body); assert('error' in r, 'refused'); return r.error }

// Numbers as dealers type them.
for (const [typed, read] of [['12 990 €', 12990], ['12.990', 12990], ['12,990', 12990], ['12990,00', 12990], ['12 990,5', 12990], ['1.250.000', 1250000], ['42 000 km', 42000], ['', null], [null, null], [500.4, 500]] as const) assert.equal(wholeNumber(typed), read, String(typed))
assert.equal(wholeNumber('à débattre'), undefined)
assert.equal(wholeNumber({}), undefined)

// The sheet.
assert.deepEqual(patchOf({ make: ' Peugeot ', model: '208', year: '2021', price: '12 990' }), { make: 'Peugeot', model: '208', year: 2021, price: 12990 })
assert.deepEqual(patchOf({ engine: '' }), { engine: null }, 'emptied')
assert.deepEqual(patchOf({}), {}, 'what is not sent does not change')
assert.deepEqual(patchOf({ trustPoints: ['warranty', 'made_up', 'service_book'] }).trustPoints, ['service_book', 'warranty'])
assert.equal(patchOf({ highlights: 'a\n\nb\u0000' }).highlights, 'a b')
assert.equal(patchOf({ flaws: 'a\r\nb\n\n\n\nc' }).flaws, 'a\nb\n\nc', 'its lines are kept')
assert.equal(patchOf({ adText: 'x'.repeat(9000) }).adText?.length, 4000)
errorOf({ make: 'Peugeot', model: '' }); errorOf({ year: 1850 }); errorOf({ year: 2100 }); errorOf({ price: 'cher' }); errorOf({ price: 99_999_999 }); errorOf({ status: 'GONE' }); errorOf({ trustPoints: 'warranty' })
assert.equal(statusOf('ARCHIVED'), 'SOLD'); assert.equal(statusOf('READY'), 'DRAFT'); assert.equal(statusOf('RESERVED'), 'RESERVED')

// The price crossed out: only a cut buyers have seen.
const onSale = { price: 12990, previousPrice: null, onSale: true }
assert.equal(previousPriceAfter(onSale, 11990), 12990)
assert.equal(previousPriceAfter({ ...onSale, price: 129900, onSale: false }, 12990), null, 'a slip corrected before the sale')
assert.equal(previousPriceAfter({ price: 11990, previousPrice: 12990, onSale: true }, 10990), 11990, 'the price just before')
assert.equal(previousPriceAfter({ price: 11990, previousPrice: 12990, onSale: true }, 11990), 12990, 'saved again unchanged')
assert.equal(previousPriceAfter({ price: 11990, previousPrice: 12990, onSale: true }, 12490), null, 'raised')
assert.equal(previousPriceAfter(onSale, null), null)

assert.equal(newSlug({ make: 'Citroën', model: 'C3 Aircross', year: 2020 }, 'ab12'), 'citroen-c3-aircross-2020-ab12')
assert.equal(newSlug({ make: '比亚迪', model: null, year: null }, 'ab12'), 'voiture-ab12')
assert.equal(whatsappNumber('+33612345678'), '33612345678'); assert.equal(whatsappNumber('0612345678'), null)

assert.equal(displayPhone('+33612345678'), '+33 6 12 34 56 78'); assert.equal(displayPhone('0612345678'), '06 12 34 56 78'); assert.equal(displayPhone('+351912345678'), '+351 912 345 678'); assert.equal(displayPhone('+4915112345678'), '+4915112345678')

// The texts of the sheet alone.
const fr = makeTr('fr', {})
const car: AdCar = { make: 'Peugeot', model: '208', year: 2021, engine: '1.2 PureTech 100', mileage: 42000, price: 12990, highlights: 'Toit ouvrant', flaws: 'Rayure sur le pare-chocs', trustPoints: ['service_book'], dealer: 'Garage du Lac', phone: '+33612345678', address: '1 rue du Lac, 38000 Grenoble' }
const { ad, post } = plainTexts(car, fr)
for (const part of ['Peugeot 208 1.2 PureTech 100', '2021', 'Toit ouvrant', 'Carnet d’entretien', 'Rayure sur le pare-chocs', 'Garage du Lac', '+33612345678']) assert(ad.includes(part), part)
assert(post.includes('#peugeot #208 #voitureoccasion'), post)
const bare = plainTexts({ ...car, engine: null, mileage: null, price: null, highlights: null, flaws: null, trustPoints: [], dealer: null, phone: null, address: null }, fr)
assert(!/null|undefined|NaN|\n{3}/.test(bare.ad + bare.post), bare.ad)

// A figure that is not on the sheet.
assert.equal(inventsFigures(ad, car), false, 'its own texts hold to the sheet')
assert.equal(inventsFigures('Prix : 12 990 €, 42.000 km, 2021', car), false)
assert.equal(inventsFigures('Prix : 12\u202f990 €', car), false, 'narrow space')
assert.equal(inventsFigures('Consomme 5,4 L aux 100 km', car), true)
assert.equal(inventsFigures('Prix : 11 990 €', car), true)

// Corrections of a video.
const day = 86_400_000, now = Date.now()
assert.equal(correctionsLeft(new Date(now), 0, now), MAX_CORRECTIONS)
assert.equal(correctionsLeft(new Date(now), MAX_CORRECTIONS + 2, now), 0)
assert.equal(correctionsLeft(new Date(now - 15 * day), 0, now), 0, 'too old')
assert(samePictures({ photoIds: ['a', 'b'] }, ['b'])); assert(!samePictures({ photoIds: ['a', 'b'] }, ['a', 'c'])); assert(!samePictures({}, []))
assert(hadText({ lines: [{ photoId: 'a', view: null, kind: 'exterior', sentences: ['x'] }] })); assert(!hadText({ lines: [{ photoId: 'a', view: null, kind: 'exterior', sentences: [] }] })); assert(hadText({ textPaid: true }))
console.log('check-vehicles: OK')
