import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createLetterSession } from '../compose/letters.mjs'
import { monoDirections } from '../compose/mono-directions.mjs'
import { monoRecipe } from '../compose/mono-foundation.mjs'
import { check, edges, random } from '../examples/foundations/mono/sweep.mjs'

const draw = createLetterSession()
const say = (f) => f.key + ' ' + f.rule + ' ' + (f.at ?? []).map(Math.round)
const clean = (values, label) => {
  const { errors, findings } = check(values, draw)
  assert.deepEqual([...errors, ...findings.map(say)], [], label ?? JSON.stringify(values))
}

test('light, regular and bold pass every drawing check', () => {
  for (const weight of [48, 56, 84, 104, 124]) clean({ weight })
})

test('presets and studies pass every drawing check', () => {
  const folder = 'examples/foundations/mono/presets/'
  for (const file of readdirSync(folder)) clean(monoRecipe(JSON.parse(readFileSync(folder + file, 'utf8'))).values, file)
  for (const [name, values] of monoDirections) clean(values, name)
})

test('every control passes at both ends of its range', () => {
  for (const values of edges()) clean(values)
})

test('low joins stay open where shoulders are tightest', () => {
  for (const weight of [48, 60, 84, 124])
    for (const xHeight of [480, 560])
      for (const squareness of [0.55, 0.66]) {
        const values = { weight, xHeight, squareness, shoulderJoin: -36, width: 0.9 }
        const { errors, findings } = check(values, draw)
        assert.deepEqual([...errors, ...findings.filter((f) => f.severity === 'error').map(say)], [], JSON.stringify(values))
      }
})

test('unusual combinations keep their counters, dots, cells and joins', () => {
  // Rare curvature advice is allowed here. Broken anatomy is not.
  for (const values of random(12, 11)) {
    const { errors, findings } = check(values, draw)
    assert.deepEqual([...errors, ...findings.filter((f) => f.severity === 'error').map(say)], [], JSON.stringify(values))
    assert.ok(findings.length <= 6, findings.map(say).join(', '))
  }
})

test('the closed four meets the bar cleanly in a wide cell', () => {
  const { errors, findings } = check({width: 1.08, capHeight: 686, weight: 85, contrast: .02, fourForm: 'closed'}, draw)
  assert.deepEqual(errors, [])
  assert.deepEqual(findings.filter(f => f.key === '4').map(say), [])
})
