import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parameters } from '../compose/foundation.mjs'
import { reviewGeometric } from '../compose/foundation-review.mjs'
import { geometric } from '../compose/geometric.mjs'
import { characters } from '../compose/letters.mjs'

function review(values, previous = false, text = 'ry') {
  const settings = parameters('geometric', values)
  const L = characters(geometric(settings, { previous }), text, {
    unspaced: true,
  })
  assert.deepEqual(L.errors, [])
  return reviewGeometric(L, settings)
}

const examples = {
  Keystone: {
    width: 0.8,
    xHeight: 520,
    weight: 98,
    contrast: 0.05,
    serif: 53,
    serifBracket: 0.3,
  },
  Counterturn: { width: 0.9, weight: 101, serif: 56, cup: 9, slant: -9 },
}

for (const [name, values] of Object.entries(examples)) {
  test(name + ' balances both arms of y and gives r a serif terminal', () => {
    const old = review(values, true)
    assert.deepEqual(
      old.findings.map(({ rule }) => rule),
      ['fork_step', 'arm_imbalance', 'serif_imbalance', 'r_terminal_flare'],
    )
    assert.ok(old.measurements.y.step > 1)
    assert.ok(old.measurements.y.disparity > 20)
    assert.ok(old.measurements.y.serifDisparity > 20)
    const {
      findings,
      measurements: { y, r },
    } = review(values)
    assert.deepEqual(findings, [])
    assert.ok(y.disparity < 1 && y.serifDisparity < 1)
    assert.ok(Math.abs(y.left - values.weight * 0.95) < 1)
    assert.ok(r.terminalDrop > old.measurements.r.terminalDrop)
  })
}

test('partial geometric review respects stroke contrast and removes slant before measuring', () => {
  for (const values of [
    {
      width: 0.78,
      xHeight: 460,
      weight: 104,
      contrast: 0,
      serif: 56,
      cup: 10,
      slant: 14,
    },
    { width: 1.15, xHeight: 540, weight: 66, contrast: 0.24, slant: -10 },
  ]) {
    const {
      findings,
      measurements: { r, y },
    } = review(values)
    assert.deepEqual(findings, [])
    assert.ok(Math.abs(r.shoulder - Math.round(values.weight * (1 - values.contrast))) < 2)
    assert.ok(Math.abs(y.right - values.weight * 0.95) < 1)
  }
  const onlyR = review(examples.Keystone, false, 'r')
  assert.deepEqual(onlyR.findings, [])
  assert.deepEqual(Object.keys(onlyR.measurements), ['r'])
})

test('r shoulder weight and height are checked independently against the requested metrics', () => {
  const L = characters(geometric(parameters('geometric')), 'r', { unspaced: true })
  const rules = (patch) =>
    reviewGeometric({ ...L, settings: { ...L.settings, ...patch } }).findings.map(({ rule }) => rule)
  assert.deepEqual(rules({ thin: 60 }), ['r_shoulder_weight'])
  assert.deepEqual(rules({ x: 480 }), ['r_shoulder_height'])
})

test('compressed and backslanted bowls pass visual geometry checks including related letters', async () => {
  const { inspectKeys } = await import('../scripts/letters.mjs')
  for (const values of Object.values(examples)) {
    const settings = parameters('geometric', values)
    const L = characters(geometric(settings), 'PRÞB3&', { unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
  }
})
