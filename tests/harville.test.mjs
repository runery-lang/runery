import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawing } from '../compose/harville.mjs'
import { letters } from '../compose/letters.mjs'
import { registry } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { area } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

test('Harville keeps the new drawing at rest and the old recipe out of the menu', () => {
  assert.ok(!Object.keys(registry).includes('humanist'))
  assert.ok(Object.keys(registry).includes('harville'))
  const face = letters('foundation Harville')
  assert.deepEqual(face.review().findings, [])
  const reference = letters(drawing)
  for (const key of reference.keys) {
    assert.equal(ops.outline(face.raw.get(key)).d, ops.outline(reference.raw.get(key)).d, key)
  }
})

test('Harville keeps clean contours and gains ink across the width range', () => {
  const {width,weight} = registry.harville
  for (const w of [width.min,width.default,width.max]) {
    const previous = new Map()
    for (const k of [weight.min,weight.default,weight.max]) {
      const face = letters(`foundation Harville width=${w} weight=${k}`,{unspaced:true})
      assert.deepEqual(face.errors, [])
      assert.deepEqual(inspectKeys(face,face.keys).filter(f=>f.severity!=='note'), [])
      for (const key of face.keys) {
        const ink = ops.outline(face.raw.get(key)).contours.reduce((sum,c)=>sum+area(c),0)
        assert.ok(ink > (previous.get(key) ?? 0),key)
        previous.set(key,ink)
      }
    }
  }
})
