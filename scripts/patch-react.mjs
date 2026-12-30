// Run by `npm install` (postinstall). Next 15 bundles a React whose hydration has a known bug,
// corrected in the React of Next 16: when the page's data arrives in pieces and hydration reaches an
// element whose child has not arrived yet, React starts that element again without rewinding its place
// in the server's HTML. It then reports a mismatch that does not exist (error #418) and redraws the
// whole page. Reproduced on /de/features with a slow connection: 7 loads in 66, none once corrected.
// The lines added are those of next@16.5.3 (replaySuspendedUnitOfWork). Remove with Next 16.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const next = dirname(createRequire(import.meta.url).resolve('next/package.json'))
const { version } = JSON.parse(readFileSync(join(next, 'package.json'), 'utf8'))
const MARK = '/* virtuauto: hydration replay */'

for (const [build, fiber] of [['production', 'next'], ['development', 'unitOfWork']]) {
  const file = join(next, 'dist/compiled/react-dom/cjs', `react-dom-client.${build}.js`)
  const code = readFileSync(file, 'utf8')
  if (code.includes(MARK)) continue
  const at = new RegExp(`(case 5:\\s+resetHooksOnUnwind\\(${fiber}\\);)(\\s+default:\\s+unwindInterruptedWork\\(current, ${fiber}\\))`)
  if (!version.startsWith('15.') || !at.test(code)) {
    console.warn(`patch-react: next ${version} (${build}) ne correspond plus, rien n'a été changé. Vérifier si scripts/patch-react.mjs sert encore.`)
    continue
  }
  writeFileSync(file, code.replace(at, (_, before, after) => `${before} ${MARK}
      if (${fiber} === hydrationParentFiber) {
        if (isHydrating) {
          popToNextHostParent(${fiber});
          if (${fiber}.stateNode != null) nextHydratableInstance = ${fiber}.stateNode;
        } else {
          popToNextHostParent(${fiber});
          isHydrating = true;
        }
      }${after}`))
}
