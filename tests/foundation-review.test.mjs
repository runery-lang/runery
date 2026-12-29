import assert from 'node:assert/strict'
import { test } from 'node:test'
import { glyph, inspect, path, rect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { foundation } from '../compose/foundation.mjs'
import { reviewGeometric } from '../compose/foundation-review.mjs'
import { letters, characters } from '../compose/letters.mjs'

test('an e can lose its opening, eye or flush bar independently', () => {
  const source =
    'thick 86 thin 79\ne: bowl=432,211.5@N 220,470.5@W 0,250@S 220,29.5@E 404,119@55; bar=0,251 432,251'
  const rules = (s) => reviewGeometric(letters(s)).findings.map((f) => f.rule)
  assert.deepEqual(rules(source), [])
  assert.deepEqual(rules(source.replace('211.5', '249')), ['bar_step'])
  assert.deepEqual(rules(source.replace('470.5', '362')), ['small_eye'])
  assert.deepEqual(rules(source.replace('404,119', '404,175')), ['closed_mouth'])
  assert.ok(rules(source.replace('404,119', '404,216')).includes('counter_count'))
})

test('the heavy condensed e and repeated feet hold up in the completed outline', async () => {
  const values = { width: 0.78, weight: 104, xHeight: 460, aperture: -15, contrast: 0, serif: 56, cup: 10 }
  const L = letters(await foundation('geometric', values), { unspaced: true })
  assert.deepEqual(L.errors, [])
  const review = reviewGeometric(L, values)
  assert.deepEqual(review.findings, [])
  assert.deepEqual(review.measurements.m, { feet: 3, tips: 6 })
  const post = L.font.get('I')
  const center = (post.bounds.left + post.bounds.right) / 2
  const covered = glyph(post.advance, ...post.layers, rect(center - 36, 0, 72, 50))
  const font = { keys: L.font.keys, get: (key) => (key === 'I' ? covered : L.font.get(key)) }
  const broken = reviewGeometric({ ...L, font }, values)
  assert.deepEqual(
    broken.findings.map(({ key, rule }) => [key, rule]),
    [['I', 'serif_underside']],
  )
})

test('flag a post that projects below flat feet', async () => {
  const values = { serif: 40 }
  const L = letters(await foundation('geometric', values), { unspaced: true })
  assert.deepEqual(reviewGeometric(L, values).findings, [])
  const post = L.font.get('I')
  const center = (post.bounds.left + post.bounds.right) / 2
  const low = glyph(post.advance, ...post.layers, rect(center - 36, -4, 72, 40))
  const font = { keys: L.font.keys, get: (key) => (key === 'I' ? low : L.font.get(key)) }
  assert.deepEqual(
    reviewGeometric({ ...L, font }, values).findings.map((f) => f.rule),
    ['serif_baseline'],
  )
})

test('narrow stems retain positive advances at the maximum forward slant', async () => {
  const settings = { slant: 14, width: 0.78, weight: 66 }
  const L = letters(await foundation('geometric', settings))
  assert.deepEqual(L.errors, [])
  for (const key of 'Il') assert.ok(L.font.get(key).advance > 0)
})

test('slanted quarter fractions keep a clean miniature 4 and a visible counter', async () => {
  for (const slant of [-10, 14]) {
    const source = await foundation('geometric', { slant })
    const L = characters(source, '¼¾', { unspaced: true })
    assert.deepEqual(L.errors, [])
    for (const key of '¼¾') {
      const report = inspect(key, L.font.get(key), { ops })
      assert.equal(report.counters, 1)
      assert.equal(report.bodies, 3)
      assert.ok(!report.findings.some((f) => f.rule === 'edge_spur'))
    }
  }
})

test('opposite crossbar projections protect f and t without excusing one-sided ledges', async () => {
  const source = await foundation('geometric', {
    width: 0.94,
    weight: 86,
    slant: 11,
    xHeight: 515,
    capHeight: 727,
    contrast: 0.23,
  })
  const both = letters(source, { unspaced: true })
  const one = letters(
    source.replace(/(f:.*bar=0,[\d.]+ )[\d.]+,/, (_, start) => start + '98,'),
    { unspaced: true },
  )
  for (const [key, rule] of [
    ['f', 'edge_spur'],
    ['t', 'edge_spur'],
  ]) {
    const flagged = (shape) => inspect(key, glyph(0, shape), { ops }).findings.some((f) => f.rule === rule)
    const bar = ops.outline(both.font.get(key))
    assert.equal(flagged(bar), false)
    assert.equal(flagged(bar.reverse()), false)
    assert.equal(flagged(ops.outline(one.font.get(key))), true)
  }
})

test('G follows the round bowl of Q across widths, including the lower turn under the bar', async () => {
  for (const values of [
    {},
    { width: 0.78, weight: 104, capHeight: 660 },
    { width: 1.15, weight: 66, roundness: 1.1 },
    { roundness: 0.9, slant: 14, weight: 104 },
  ]) {
    const source = await foundation('geometric', values)
    const L = letters(source, { unspaced: true })
    const check = reviewGeometric(L, values)
    assert.ok(check.measurements.G.maxDrift < 4)
    assert.deepEqual(check.findings, [])
    if (!values.width && !values.weight) {
      const old = letters(
        source.replace(
          /^G: .+$/m,
          'G: bowl=580,524@122 315,670.5@W 0,350@S 315,29.5@E 580,202@N 580,350@N; bar=340,310.5 580,310.5',
        ),
        { unspaced: true },
      )
      assert.equal(old.raw.get('Q').layers[0].d, L.raw.get('Q').layers[0].d)
      assert.ok(reviewGeometric(old).findings.some((f) => f.rule === 'bowl_mismatch'))
    }
  }
})

test('parallel stem ends are distinct from a converging hook in either direction', async () => {
  const hook = (shape, key = 'V') =>
    inspect(key, glyph(350, shape), { ops }).findings.some((f) => f.rule === 'apex_hook')
  for (const x of [30, 30.001, 31, 45]) {
    const shape = path(x, 100).line(0, 0).line(85, 0).line(235, 500).line(140, 500).line(100, 100).close()
    assert.equal(hook(shape), x >= 31)
    assert.equal(hook(shape.reverse()), x >= 31)
  }
  const source = await foundation('geometric', { slant: -10, roundness: 0.9, aForm: 'double' })
  const L = letters(source, { unspaced: true })
  for (const key of 'bdgmnpqruÞ') assert.equal(hook(ops.outline(L.font.get(key)), key), false, key)
})
