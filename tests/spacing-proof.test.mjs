import test from 'node:test'
import assert from 'node:assert/strict'
import { family, glyph, rect, layout, svg, clearance } from '../dist/index.js'
import { loadDesign } from './fixtures/geometry.mjs'

test('proof uses individually quantized advance and pair even on negative half-unit ties', () => {
  const f = family('Proof', {})
    .glyph('I', () => glyph(220.5, rect(50, 0, 64, 700)))
    .glyph('J', () => glyph(221.5, rect(55, 0, 64, 700)))
  f.kern('I', 'J', -1.5).kern('J', 'I', 1.5)
  const proof = layout(f, 'IJI', { metrics: 'otf', tracking: 0.25 })
  assert.deepEqual(
    proof.items.map((it) => it.x),
    [0, 218.25, 442.5],
  )
  assert.equal(proof.advance, 662.5)
  assert.equal(layout(f, 'IJI', 0.25).advance, 663)
  assert.throws(() => layout(f, 'IJI', { metrics: 'unknown' }), /source or otf/)
  assert.match(svg(f, 'IJ', { metrics: 'otf' }), /translate\(218 0\)/)
  assert.equal(f.get('I').advance, 220.5)
  assert.equal(f.pair('I', 'J'), -1.5)
})
test('a repeated fractional advance cannot accumulate preview drift', () => {
  const { font } = loadDesign('Book')
  assert.ok(Math.abs(layout(font, 'fifffl').advance - 2215.36) < 0.0001)
  assert.equal(layout(font, 'fifffl', { metrics: 'otf' }).advance, 2215)
})
test('clearance accounts for the direction of rounding at exact half units', () => {
  const f = family('Test', {}).glyph('I', () => glyph(220.5, rect(0, 0, 204.4, 700)))
  f.spacing(clearance(16))
  assert.equal(f.pair('I', 'I'), 1)
  for (const metrics of ['otf', 'source']) {
    const { items } = layout(f, 'II', { metrics })
    assert.ok(items[1].x - items[0].glyph.bounds.right >= 16)
  }
})
