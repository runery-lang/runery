import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkAll, edges, weights } from '../examples/foundations/oldstyle/sweep.mjs'
import { oldstyleDirections } from '../compose/oldstyle-directions.mjs'

test('Old Style geometry survives every control limit, weight pair and foundation study', async () => {
  const settings = [{}, ...edges(), ...weights, ...oldstyleDirections.map(([, values]) => values)]
  const results = await checkAll(settings)
  for (const [i, { errors, findings }] of results.entries()) {
    assert.deepEqual([...errors, ...findings], [], JSON.stringify(settings[i]))
  }
})

test('mixed controls preserve spacing and anatomy and keep the descender checks clear', async () => {
  const { random } = await import('../examples/foundations/oldstyle/sweep.mjs')
  const settings = random(60, 43)
  const results = await checkAll(settings)
  const descender = new Set(['tail_hinge', 'tail_reversal', 'flat_loop_floor', 'fork_spur'])
  for (const [i, { errors, findings }] of results.entries()) {
    const blockers = findings.filter(f => f.severity === 'error' || descender.has(f.rule))
    assert.deepEqual([...errors, ...blockers], [], JSON.stringify(settings[i]))
  }
})
