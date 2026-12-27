// Offline check of the sign-in return address (src/lib/safe-callback.ts): a path of this site is
// kept, anything a browser could read as another site falls back to the dashboard.
//   npm run check:safe-callback
import assert from 'node:assert/strict'
import { safeCallback } from '../src/lib/safe-callback'

const kept: [string, string][] = [
  ['/app', '/app'],
  ['/app/editor', '/app/editor'],
  ['/app/billing?plan=pro#changer-de-plan', '/app/billing?plan=pro#changer-de-plan'],
  ['/app/../pricing', '/pricing'],
]
for (const [raw, expected] of kept) assert.equal(safeCallback(raw), expected, raw)

const refused = [
  null, undefined, '', 'app', 'https://evil.example', '//evil.example', '/\\evil.example',
  '/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '\t//evil.example',
  'javascript:alert(1)', '/\u0000/evil.example',
  // Dot segments, plain or percent-encoded, that resolve to "//evil.example".
  '/.//evil.example', '/..//evil.example', '/%2e//evil.example', '/%2E%2E//evil.example', '/a/..//evil.example',
]
for (const raw of refused) assert.equal(safeCallback(raw), '/app', JSON.stringify(raw))

// What the browser itself does with the refused values: the reason for the check.
assert.equal(new URL('/\t/evil.example', 'https://virtuauto.test').host, 'evil.example')

console.log(`safe-callback: ${kept.length} kept, ${refused.length} refused, OK`)
