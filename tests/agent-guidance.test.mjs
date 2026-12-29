import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { advice } from '../scripts/scratch-draw.mjs'

function guide(...args) {
  return JSON.parse(execFileSync(process.execPath, ['runery.mjs', 'agent', ...args, '--json'], { stdio: 'pipe' })).guide
}

test('scratch guidance gives expressive tools without a prescribed alphabet', () => {
  const scratch = guide('full', '--scratch')
  assert.throws(() => guide('full', '--scratch', '--brush'))
  for (const text of [guide(), guide('full'), scratch, guide('parts')])
    assert.doesNotMatch(text, /ports auto|--brush|brush M|W auto|penFair|bow x0|ink x0|dip span/)
  for (const text of [scratch, guide('alphabet')]) {
    assert.doesNotMatch(text, /^[a-z]: |\bderive [a-z]+|G use C|spur to C|curl \d|thick \d/im)
    assert.match(text, /--strict/)
    assert.match(text, /sheet/)
  }
  for (const token of ['→', 'crossing', 'corner', 'contextual alternates', 'path ', 'closed outlines'])
    assert.ok(scratch.includes(token), token)
  assert.match(guide('curl'), /serif terminals/)
})

test('repair hints explain syntax and never substitute a letter recipe', () => {
  const drawing = 's: 0,0@E 120,20 200,90 320,45 425,60 502,32 581,55 600,50'
  assert.deepEqual(advice(drawing, [], []), [])
  for (const key of 'eGsY') {
    const group = [{ cause: key, keys: [key], rule: 'curve_flat_spot' }]
    assert.deepEqual(advice(drawing, [], group), [])
    assert.deepEqual(advice(key + ': ~ beam 0 20', [], group), [])
    const hints = advice(key + ': ~ beam 0 20', [key + ': beam needs 2 dimensions'], group)
    assert.equal(hints.length, 1)
    assert.match(hints[0], /beam width y/)
  }
})
