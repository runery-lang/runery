import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const ink = (L, k) => ops.outline(L.raw.get(k)).d
const point = (L, key, name) =>
  L.catalog()
    .drawings.find((p) => p.key === key)
    .parts[0].points.find((p) => p.name === name)
const draft = (src) => letters(src, { unspaced: true })

test('the spine and cup in a live design can be isolated and drawn again without a foundation', () => {
  const src = 'foundation geometric width=.94 serif=45 cup=6'
  const L = draft(src)
  for (const k of 'SsUJ') {
    const subset = L.extract(k)
    assert.match(subset, /[=](spine|cup)\(/)
    assert.doesNotMatch(subset, /^foundation /m)
    const copy = draft(subset)
    assert.deepEqual(copy.errors, [])
    assert.equal(ink(copy, k), ink(L, k))
  }
  assert.ok(point(L, 'S', 'head').x > point(L, 'S', 'foot').x)
  assert.equal(point(L, 'U', 'right').y, point(L, 'U', 'left').y)
  assert.ok(point(L, 'J', 'right').y > point(L, 'J', 'left').y)
})

test('spine angle, cup depth and shared dimensions are editable in notation', () => {
  const draw = createLetterSession()
  const src =
    'let span=435\nS: back=spine($span,$cap)\nU: base=cup($span,238)\nJ: base=cup($span,238,side=right)'
  const a = draw(src, { unspaced: true })
  const b = draw(src + '\nreplace S.back: spine($span,$cap,head=53,foot=55)\nreplace U.base: cup($span,284)', {
    unspaced: true,
  })
  assert.deepEqual([...a.errors, ...b.errors], [])
  assert.notEqual(point(a, 'S', 'head').y, point(b, 'S', 'head').y)
  assert.equal(point(b, 'U', 'turn').y, 284)
  assert.notEqual(ink(a, 'U'), ink(b, 'U'))
  assert.equal(ink(a, 'J'), ink(b, 'J'))
  assert.equal(b.report.reused, 1)
  const c = draw(src, { unspaced: true, values: { span: 380 } })
  for (const k of 'SUJ') assert.notEqual(ink(a, k), ink(c, k))
})

test('invalid turns report an actionable drawing error', () => {
  for (const [src, message] of [
    ['cup(280,160,join=150)', /below its join/],
    ['cup(380,200,side=two)', /side/],
    ['spine(415,700,upper=5)', /lobes/],
    ['spine(415,700,head=92)', /head angle/],
    ['spine(415,700,top=240,bottom=210)', /turns/],
  ])
    assert.match(draft('S: ' + src + '\n').errors.join(' '), message)
})
