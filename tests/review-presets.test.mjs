import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foundationPresets, reviewPresets } from './fixtures/foundation-cases.mjs'

test('presets sharing a label still reach strict review', () => {
  const presets = foundationPresets({})
  const all = reviewPresets(presets)
  assert.equal(Object.keys(all).length, Object.values(presets).flat().length)
  const regular = reviewPresets(presets, ['Regular'])
  assert.deepEqual(Object.keys(regular).sort(), ['harville/Regular','humanist/Regular','mono/Regular','oldstyle/Regular','roman/Regular','script/Regular','woodhouse/Regular'])
  assert.deepEqual(Object.keys(reviewPresets(presets, ['oldstyle/Regular'])), ['oldstyle/Regular'])
  assert.throws(() => reviewPresets(presets, ['missing']), /Choose cases/)
  assert.throws(() => reviewPresets({roman: [['One', {}], ['One', {}]]}), /Duplicate preset/)
})
