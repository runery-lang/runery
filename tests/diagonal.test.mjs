import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkpoint, family, glyph, rect, changes } from 'runery-lang'
import { review } from 'runery-lang/compose'
import { compile, shape } from 'runery-lang/export'
import original from '../examples/neon-before.mjs'
import quick from '../examples/neon-quick.mjs'
import final from '../examples/neon.mjs'

test('Flèche proves the difference between a horizontal span and stroke thickness', () => {
  const widths = [408, 486, 554]
  for (const [program, expected] of [
    [original, [103.1565, 98.7844, 94.7012]],
    [quick, [87.6845, 83.8625, 80.3329]],
    [final, [86.24, 86.24, 86.24]],
  ]) {
    const { font, policy, word } = program
    const initial = font.values
    try {
      for (const [i, width] of widths.entries()) {
        font.set({ width })
        const result = review(font, { ...policy, strict: true })
        const traces = result.observations.filter((r) => r.rule === 'diagonal_weight')
        assert.equal(traces.length, 7)
        for (const { actual } of traces)
          assert.ok(Math.abs(actual - expected[i]) < 0.00015, width + ' ' + actual)
        assert.equal(result.ok, expected[i] >= 81 && expected[i] <= 91)
        if (program === final) {
          const compiled = compile(font, { policy, strict: true })
          assert.deepEqual(shape(compiled, word).glyphs, [...word])
        }
      }
    } finally {
      font.set(initial)
    }
  }
  const delta = checkpoint(original.font).compare(final.font)
  assert.deepEqual(
    delta.glyphs.map((g) => g.key),
    ['N'],
  )
  assert.deepEqual(
    changes(final.font, { cut: 78 }).glyphs.map((g) => g.key),
    ['E', 'É'],
  )
})

test('a checkpoint records keys, effective kerning and ink even after a recipe rewrite', () => {
  const face = family('Door', { width: 90 })
  face.letter('I', (p) => rect(0, 0, p.width, 700)).letter('L', () => rect(0, 0, 90, 700))
  face.kern('I', 'L', -20)
  const before = checkpoint(face)
  face.redraw('I', () => glyph(138, rect(30, 0, 78, 700)))
  const first = before.compare(face)
  assert.deepEqual(
    first.glyphs.map((g) => g.key),
    ['I'],
  )
  assert.equal(first.glyphs[0].ink, true)
  assert.equal(first.glyphs[0].advance.before, first.glyphs[0].advance.after)
  const next = family('New', { cap: 700 })
  next.letter('I', () => rect(0, 0, 90, 700)).letter('J', () => rect(0, 0, 100, 700))
  next.kern('J', 'I', -8)
  const result = before.compare(next)
  assert.deepEqual(result.added, ['J'])
  assert.deepEqual(result.removed, ['L'])
  assert.deepEqual(result.glyphs, [])
  assert.deepEqual(result.pairs, [
    { left: 'I', right: 'L', before: -20, after: 0 },
    { left: 'J', right: 'I', before: 0, after: -8 },
  ])
  assert.deepEqual(before.compare(face), { ...first, rebuilt: 0 })
})
