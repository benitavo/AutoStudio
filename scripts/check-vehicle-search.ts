// The one-field search of a car (src/lib/vehicle-search.ts), offline: npm run check:vehicle-search
import assert from 'node:assert/strict'
import { carKey, inCatalogue, searchCars, type OwnCar } from '../src/lib/vehicle-search'

const first = (q: string, own: OwnCar[] = []) => { const c = searchCars(q, own, 8, 2026)[0]; return c && `${c.make} ${c.model}${c.year ? ` ${c.year}` : ''}` }

assert.equal(first('clio 2019'), 'Renault Clio 2019')
assert.equal(first('renault clio'), 'Renault Clio')
assert.equal(first('308'), 'Peugeot 308')
assert.equal(first('bmw serie 3'), 'BMW Série 3')
assert.equal(first('BMW SÉRIE-3 2020'), 'BMW Série 3 2020')
// A model whose name is a year stays a model; the year said after it is one.
assert.equal(first('peugeot 2008'), 'Peugeot 2008')
assert.equal(first('peugeot 2008 2021'), 'Peugeot 2008 2021')
assert.equal(first('x-trail'), 'Nissan X-Trail')
// Words start the name, they are not found in the middle of another.
assert.ok(searchCars('mus').every(c => /(^|[\s-])mus/i.test(`${c.make} ${c.model}`)))
// A year the model was not sold is not filled in.
assert.equal(searchCars('peugeot 308 1995')[0]?.year ?? null, null)
for (const nothing of ['', ' ', 'z', 'zzzzz', '%$']) assert.deepEqual(searchCars(nothing), [])

// The garage's own cars come first, by their engine too, and are the same whatever the case.
const own: OwnCar = { make: 'Renault', model: 'Clio', year: 2021, engine: 'E-Tech 140', fuel: 'Hybride', gearbox: 'Automatique' }
assert.equal(searchCars('clio', [own])[0].own, own)
assert.equal(searchCars('clio e-tech', [own])[0].own, own)
assert.equal(searchCars('clio 2022', [own])[0].year, 2022)
assert.equal(carKey({ make: 'RENAULT', model: 'clio', engine: 'e-tech 140' }), carKey(own))
assert.notEqual(carKey({ make: 'Renault', model: 'Clio' }), carKey(own))
assert.ok(inCatalogue('nissan', 'X TRAIL') && !inCatalogue('Nissan', 'Fusée'))
const start = performance.now()
for (let i = 0; i < 100; i++) searchCars('peu 30')
assert.ok((performance.now() - start) / 100 < 15, 'the list follows the typing')
console.log('✓ recherche de voiture')
