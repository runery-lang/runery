import { section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderRecipe } from '../compose/foundation.mjs'
import { letters, logo, latin } from '../compose/letters.mjs'

// Compare actual ink placement. The side bearings and kern table can redistribute
// the same advance differently when only a subset of letters is drawn.
const word = 'Runery'
const proofs = [
  [
    'Keystone',
    'geometric',
    { width: 0.8, weight: 98, contrast: 0.05, xHeight: 520, serif: 53, serifBracket: 0.3 },
  ],
  ['Counterturn', 'geometric', { width: 0.9, weight: 101, serif: 56, cup: 9, slant: -9 }],
  ['sans', 'geometric'],
  ['roman', 'roman'],
  ['editorial', 'editorial'],
]
for (const [label, name, values] of proofs)
  test(label + ' word proof matches the full foundation', async () => {
    const source = await renderRecipe({ name, values })
    const whole = letters(source, { cache: false })
    const quick = logo(source, word, { only: word, cache: false })
    assert.deepEqual(whole.errors, [])
    assert.deepEqual(quick.errors, [])
    assert.equal(quick.letters.report.drawn, new Set(word).size)
    assert.deepEqual(new Set(quick.letters.raw.keys), new Set(word + ' '))
    assert.equal(quick.svg, logo(whole, word).svg)
    for (let i = 1; i < word.length; i++) {
      const pair = word.slice(i - 1, i + 1)
      const fast = quick.letters.explain(...pair)
      const full = whole.explain(...pair)
      assert.equal(fast.target, full.target, pair)
      assert.equal(fast.after, full.after, pair)
      assert.ok(fast.adjustmentAboveFloor >= 0, pair)
      if (values?.serif) {
        if (fast.adjustmentAboveFloor === 0) assert.ok(fast.after >= fast.target - 0.5, pair)
        else assert.ok(Math.abs(fast.after - fast.target) <= 0.5, pair)
        assert.ok(fast.after < 0.34 * whole.settings.x, pair)
      }
    }
  })

test('a broken unused model does not prevent proofing a partial alphabet', () => {
  const source = 'gap 73\nE: stem=0,0 0,700\nu: stem=0,0 0,500\nH: missing'
  const proof = letters(source, { only: new Set('Eu') })
  assert.deepEqual(proof.errors, [])
  assert.equal(proof.explain('E', 'u').target, 73)
  assert.deepEqual(proof.keys, ['E', 'u'])
})

for (const [label, name, values] of proofs.slice(0, 2)) {
  test(label + ' spaces stem-to-round pairs consistently in word, alphabet and Western layouts', async () => {
    const source = await renderRecipe({ name, values })
    const old = await renderRecipe({ name, values }, { beforeShoulders: true })
    const word = 'Runerynonehome0123456789'
    const quick = letters(source, { only: word })
    const full = letters(source)
    const western = latin(full)
    assert.deepEqual(western.errors, [])
    const oldLayout = letters(old, { only: word })
    function separation(L, pair, t = 0.5) {
      const [a, b] = [...pair].map((k) => L.font.get(k))
      const ink = (g) => section(ops.outline(g), [0, L.settings.x * t]).ink
      return a.advance + L.font.pair(...pair) + ink(b)[0][0] - ink(a).at(-1)[1]
    }
    const ne = separation(full, 'ne')
    assert.ok(ne < separation(oldLayout, 'ne') - 25)
    assert.ok(ne > values.weight * 0.7 && ne < values.weight)
    for (const p of ['ne', 'no', 'me', 'he']) assert.ok(Math.abs(separation(full, p) - ne) < 3)
    for (const p of ['Ru', 'un', 'ne', 'er', 'ry', 'no', 'me', 'he', '01', '45', '67', '78']) {
      const t = p === 'ry' ? 0.96 : 0.5
      for (const L of [quick, western])
        assert.ok(Math.abs(separation(L, p, t) - separation(full, p, t)) < 1.1, p)
    }
  })
}
