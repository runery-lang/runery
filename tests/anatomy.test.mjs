import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rubric } from './fixtures/anatomy.mjs'

test('Latin letters and figures get individual defect statements with part names', () => {
  for (const letter of 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
    const items = rubric({ letter })
    assert.ok(items.length >= 6)
    for (const [part, statement] of items) assert.ok(part && statement)
    assert.equal(new Set(items.map((x) => x[1])).size, items.length)
  }
  assert.ok(!rubric({ letter: 'a' }).some(([p]) => p === 'Upper arch'))
  assert.ok(rubric({ letter: 'a', double: true }).some(([p]) => p === 'Upper arch'))
})
