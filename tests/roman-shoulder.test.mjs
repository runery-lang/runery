import { test } from 'node:test'
import assert from 'node:assert/strict'
import { section } from '../dist/index.js'
import { parameters } from '../compose/foundation.mjs'
import { romanFoundation } from '../compose/roman-foundation.mjs'
import { characters } from '../compose/letters.mjs'
import { ops } from '../scripts/runtime.mjs'
import { inspectKeys } from '../scripts/letters.mjs'

// Stand the u upright. Measure both m arches independently, from the
// side of the preceding stem to the top of the counter and the outer join.
function joins(L) {
  const measurements = []
  for (const key of 'nhmu') {
    const raw = ops.outline(L.font.get(key))
    const shape = key === 'u' ? raw.scale(-1, -1).translate(0, 489) : raw
    const stems = section(shape, [0, 115]).ink
    assert.equal(stems.length, key === 'm' ? 3 : 2, key)
    for (const [, edge] of stems.slice(0, -1)) {
      const [inside, outside] = section(shape, [edge + 2, 0], [0, 1]).ink.at(-1)
      measurements.push({ key, inside, outside })
    }
  }
  return measurements
}

test('Roman shoulders leave room above the join and turn smoothly into the stem', () => {
  const historical = romanFoundation(parameters('roman'), { beforeShoulders: true })
  const original = characters(historical, 'nhmu', { unspaced: true })
  assert.ok(joins(original).every(({ inside }) => inside > 320))
  for (const stem of [72, 94, 124])
    for (const hair of [17, 28, 40])
      for (const shoulder of [0.51, 0.6, 0.72]) {
        const source = romanFoundation(parameters('roman', { stem, hair, shoulder }))
        const L = characters(source, 'nhmu', { unspaced: true })
        assert.deepEqual(L.errors, [])
        assert.deepEqual(inspectKeys(L, L.keys), [])
        for (const { key, inside, outside } of joins(L)) {
          assert.ok(inside > 185 && inside < 290, key + ' inner turn ' + inside)
          assert.ok(outside > 309 && outside < 368, key + ' outer join ' + outside)
        }
      }
})
