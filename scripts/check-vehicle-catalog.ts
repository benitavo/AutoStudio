// The list of cars (src/lib/vehicle-catalog*.ts), offline: well formed, no model twice, the cars of
// every continent found with their years, and any year since 1990 still open to the dealer.
//   npm run check:vehicle-catalog
import assert from 'node:assert/strict'
import { COMMON_MAKES, MAKES, modelsOf, otherYears, yearsOf } from '../src/lib/vehicle-catalog'
import { WORLD } from '../src/lib/vehicle-catalog-world'

const plain = (s: string) => s.normalize('NFD').replace(/[^a-z0-9+#]/gi, '').toLowerCase()
const NOW = 2026

assert.equal(new Set(MAKES.map(plain)).size, MAKES.length, 'marque en double')
let count = 0
for (const make of MAKES) {
  const models = modelsOf(make)
  assert.ok(models.length > 0, `${make}: aucun modèle`)
  assert.equal(new Set(models.map(m => plain(m.name))).size, models.length, `${make}: modèle en double`)
  for (const m of models) {
    count++
    const car = `${make} ${m.name}`
    assert.ok(m.name.length > 0 && m.name.length <= 40 && m.name === m.name.trim(), car)
    assert.ok(Number.isInteger(m.from) && m.from >= 1990 && m.from <= NOW, `${car}: début ${m.from}`)
    assert.ok(m.to === null || (Number.isInteger(m.to) && m.to >= m.from && m.to <= NOW), `${car}: fin ${m.to}`)
    // Known years first, then the others: together every year since 1990, once.
    const all = [...yearsOf(make, m.name, NOW), ...otherYears(make, m.name, NOW)]
    assert.equal(new Set(all).size, NOW + 1 - 1990 + 1, `${car}: années`)
    assert.equal(all.length, NOW + 1 - 1990 + 1, `${car}: année en double`)
  }
}
// Names are said by the voice and printed: one name each.
for (const [make, list] of Object.entries(WORLD)) assert.ok(!/ \/ |[()]/.test(make + list), `${make}: nom double ou entre parenthèses`)
for (const make of COMMON_MAKES) assert.ok(MAKES.includes(make), make)

// One car per market, with a year it was sold.
const CARS: [string, string, number][] = [
  ['Renault', 'Clio', 1992], ['Peugeot', '205', 1995], ['Trabant', '601', 1990], ['Lada', 'Niva', 2003],
  ['Ford', 'F-150', 2015], ['Pontiac', 'Aztek', 2002], ['Cadillac', 'XTS', 2014], ['Rivian', 'R1T', 2023],
  ['Toyota', 'Crown', 1999], ['Nissan', 'Skyline', 1994], ['Honda', 'N-Box', 2020], ['Mazda', 'RX-7', 1993],
  ['Hyundai', 'Grandeur', 2008], ['BYD', 'Seagull', 2024], ['Geely', 'Monjaro', 2023], ['Xiaomi', 'SU7', 2025],
  ['Maruti Suzuki', '800', 2001], ['Tata', 'Nano', 2010], ['Mahindra', 'Thar', 2021], ['Proton', 'Saga', 1996],
  ['Holden', 'Commodore', 2006], ['Volkswagen', 'Gol', 2005], ['Fiat', 'Uno', 2012], ['Iran Khodro', 'Samand', 2009],
  ['UAZ', 'Patriot', 2012], ['Togg', 'T10X', 2024], ['VinFast', 'VF 8', 2023], ['TVR', 'Chimaera', 1997],
]
for (const [make, model, year] of CARS) assert.ok(yearsOf(make, model, NOW).includes(year) && modelsOf(make).some(m => m.name === model), `${make} ${model} ${year}`)

console.log(`Liste des voitures : ${MAKES.length} marques, ${count} modèles depuis 1990, OK`)
