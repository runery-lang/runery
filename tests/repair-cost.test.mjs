import assert from 'node:assert/strict'
import { test } from 'node:test'
import { glyph, path, oval } from '../compose/draw.mjs'
import { project } from '../compose/index.mjs'
import { ops } from '../scripts/runtime.mjs'

// Abstract blobs with a set number of bumps.
const bumpy = (n) => {
  let p = path(0, 0).line(900, 0).line(900, 300)
  for (let i = n; i > 0; i--) {
    const w = 900 / n
    p = p.cubic(-w * 0.1, 90, -w * 0.4, -80, -w, i % 2 ? 40 : -40)
  }
  return p.close()
}
test('repair says what it cost and why it stopped', () => {
  const rig = project({
    name: 'Cost',
    keys: 'ab',
    groups: { all: 'ab' },
    repair: true,
  })
  const out = rig.render({
    all: ({ letter }) => {
      letter('a', oval(300, 300, 200, 200), 40)
      letter('b', bumpy(5), 40)
    },
  })
  const { repair } = out
  assert.equal(repair.fixed + repair.unfixed, out.repairs.length + out.attempts.length)
  assert.equal(repair.unfixed, 1)
  assert.equal(repair.slowest[0].key, 'b')
  assert.ok(Object.values(repair.stopped).reduce((a, b) => a + b, 0) === 1)
})
