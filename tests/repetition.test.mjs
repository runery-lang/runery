import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { layout, section } from '../dist/index.js'

const src = `thick 94 thin 36 gap 78 reach 48 lip 22 rise 38 profile smooth
n: bay(334)
m: chain(n,2)
u: invert(n)
i: n.s; tittle(114,92)
`
const build = (s) => {
  const d = letters(s, { cache: false })
  assert.deepEqual(d.errors, [])
  assert.deepEqual(d.review().findings, [])
  return d
}
test('chain, invert and tittle retain live links to named bay components', () => {
  const d = build(src)
  const plain = build(
    src
      .replace('bay(334)', 's=post(0,$x,head=left); a=arch(334,smooth=on)')
      .replace('chain(n,2)', 'n; n.a pin base at &a[exit]')
      .replace('invert(n)', 'n fx fy=$(x/2)')
      .replace('tittle(114,92)', 'dot(114) above s gap=92'),
  )
  for (const k of 'nmiu') assert.equal(d.outline(k), plain.outline(k))
  assert.equal(d.links().linked, 6)
  assert.deepEqual(d.discoverReuse(), [])
  const edit = build(src.replace('chain(n,2)', 'chain(n,3)') + 'x 540\nreplace n.a: with(span=366)')
  assert.equal(edit.layers('m').at(-1).bounds.right, 366 * 3 + 95)
  assert.equal(edit.layers('u')[1].bounds.bottom, -10)
  assert.equal(edit.layers('i')[1].bounds.bottom, 632)
  assert.equal(edit.layers('u')[0].bounds.top, 540)
})
test('G² shoulders and serif brackets retain small jumps after union', () => {
  for (const span of [302, 334, 366]) {
    const d = build(src.replace('334', span))
    const jumps = d.joinJumps('n')
    assert.ok(jumps.filter((j) => j.straight).length >= 8)
    assert.ok(jumps.every((j) => j.delta < 0.001))
  }
  const old = build(
    src.replace('profile smooth', '').replace('bay(334)', 's=post(0,$x,head=left); a=arch(334)'),
  )
  assert.ok(old.joinJumps('n').some((j) => j.delta > 10))
})
test('discovery finds independent copies, half turns and offsets', () => {
  const d = build(
    'reach 40\nn: a=post(0,500,head=left)\nu: b=post(0,500,head=left) fx=167 fy=250\nv: c=post(0,500,head=left) +334,0\nw: d=post(0,520,head=left)',
  )
  assert.deepEqual(
    d.discoverReuse().map((m) => [m.source, m.halfTurn, m.offset]),
    [
      ['n.a', true, [334, 500]],
      ['n.a', false, [334, 0]],
    ],
  )
})
test('stem rhythm separates inner spaces from pair gaps and tracks changes live', () => {
  const session = createLetterSession()
  const old = session(src).stemRhythm('minimum')
  assert.deepEqual(
    old.groups[0].outliers.map((r) => r.pair),
    ['mu'],
  )
  const d = session(src + 'stemGap 174')
  const r = d.stemRhythm('minimum')
  assert.equal(r.stems, 15)
  assert.equal(r.groups[1].spread, 0)
  // The stem distance remains an outlier because both shoulders retreat.
  // Check the actual white area independently of the fitter's samples.
  assert.deepEqual(r.groups[0].outliers.map(q => q.pair), ['mu'])
  assert.deepEqual(r.groups[0].rows.map(q => q.gap), [174, 178, 174, 178, 152, 180])
  const [a, b] = layout(d.font, 'mu').items
  let area = 0
  for (let y = 0.5; y < 500; y++) {
    const left = section(a.glyph.layers[0], [0, y]).ink.at(-1)[1]
    const right = section(b.glyph.layers[0], [0, y]).ink[0][0]
    area += b.x + right - a.x - left
  }
  assert.ok(Math.abs(area / 500 - 174) < 1)
  assert.equal(layout(d.font, 'minimum').advance, layout(build(src + 'stemGap 174').font, 'minimum').advance)
  assert.equal(d.stemRhythm('n i').groups[0].rows.length, 0)
})
test('invalid chain counts, missing anchors and incompatible smooth controls are rejected', () => {
  for (const source of [
    'n: bay(300)\nm: chain(n,0)',
    'n: bay(300)\nm: chain(n,65)',
    'n: post(0,500)\nm: chain(n,2)',
    'n: arch(310,smooth=on,join=.4)',
  ])
    assert.ok(letters(source).errors.length)
})
