import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { ops } from '../scripts/runtime.mjs'
import { registry, parameters } from '../compose/foundation.mjs'
import { controlActive } from '../compose/variation.mjs'

const draw = (src, only) => letters(src, { only, cache: false, unspaced: true })
function clean(src, only) {
  const L = draw(src, only)
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  return L
}
const edge = (L, key) =>
  ops.outline(L.raw.get(key)).contours.flatMap((c) => c.edges.filter((e) => e.length === 2))
const layer = (L, k, n) => L.layers(k).find((p) => p.name === n).path

test('one Runery hook carries the four short returns and the deep g with independent cuts', () => {
  const source = 'foundation geometric width=.81 slant=14 serif=60 lForm=hooked'
  const L = clean(source, 'fgjtl')
  const working = L.extract('fgjtl')
  assert.doesNotMatch(working, /\bpath\b/)
  assert.match(working, /smoothMax\(hookLift-\.2,0,\.02\)/)
  const copy = clean(working)
  for (const key of 'fgjtl') {
    assert.equal(L.outline(key), copy.outline(key))
    const item = L.catalog()
      .drawings.find((d) => d.key === key)
      .parts.find((p) => p.name === (key === 'l' ? 'stroke' : 'hook'))
    assert.deepEqual(
      item.points.map((p) => p.name),
      ['head', 'turn', 'floor', 'tip'],
    )
  }
  const changed = clean(source + '\nreplace j.hook: with(cut=0,lift=.14)', 'fgjtl')
  assert.equal(layer(changed, 'j', 'dot'), layer(L, 'j', 'dot'))
  assert.equal(layer(changed, 'j', 'stem'), layer(L, 'j', 'stem'))
  assert.notEqual(layer(changed, 'j', 'hook'), layer(L, 'j', 'hook'))
  assert.equal(changed.outline('j'), draw(changed.extract('j')).outline('j'))
  for (const k of 'fgtl') assert.equal(changed.outline(k), L.outline(k))
})
test('cut angles stay true on the finished ink in a compressed backslant and a wide oblique', () => {
  for (const slant of [-10, 0, 14])
    for (const width of [0.78, 1.15])
      for (const hookCut of [-6, 0, 24, 33]) {
        const L = clean(
          'foundation geometric serif=60 lForm=hooked weight=94 contrast=.16 width=' +
            width +
            ' slant=' +
            slant +
            ' hookCut=' +
            hookCut,
          'fjtl',
        )
        for (const key of 'fjtl') {
          const hits = edge(L, key).filter(
            ([[x, y], [u, v]]) => Math.abs(Math.hypot(u - x, v - y) - 79) < 0.001 && Math.abs(y - v) > 60,
          )
          const angles = hits.map(([[x, y], [u, v]]) => (Math.atan((u - x) / (v - y)) * 180) / Math.PI)
          const target = 'fj'.includes(key) ? hookCut : -hookCut
          assert.ok(
            angles.some((deg) => Math.abs(target - deg) < 0.001),
            JSON.stringify({ key, width, slant, hookCut, angles }),
          )
        }
      }
})
test('single-storey tails and double-storey ears only affect their own g', () => {
  const fields = registry.geometric
  for (const gForm of ['single', 'double']) {
    const p = parameters('geometric', { gForm })
    const a = clean('foundation geometric gForm=' + gForm, 'g')
    for (const [name, next] of [
      ['gExit', 0.88],
      ['gLift', 17],
      ['earLength', 0.85],
    ]) {
      const b = clean('foundation geometric gForm=' + gForm + ' ' + name + '=' + next, 'g')
      const active = controlActive(fields[name], p)
      assert.equal(active, (gForm === 'double') === (name === 'earLength'))
      assert.equal(a.outline('g') !== b.outline('g'), active)
    }
  }
})
test('a named hook accepts a free tip and rejects incompatible geometry locally', () => {
  const stroke = 'j: hook=hook(-210,500,170,128,turn=left,'
  const a = clean(stroke + 'tip=-80,entry=.43,follow=.62)')
  const b = clean(stroke + 'tip=-80,entry=.43,follow=.74)')
  assert.notEqual(a.outline('j'), b.outline('j'))
  for (const field of [
    'turn=sideways',
    'tip=-99,lift=.14',
    'cut=90',
    'follow=.6',
    'lift=1',
    'tip=-280',
    'entry=.1',
    'depth=3',
  ])
    assert.ok(draw(stroke + field + ')').errors.length, field)
})
test('bracket tension carries a long foot smoothly into a straight post at both ends of the control', () => {
  for (const profile of ['bracketed', 'flare', 'slab', 'wedge']) {
    const source =
      'thick 94 thin 85 slant -6 reach 60 rise 48.88 lip 34 profile ' + profile + '\nI: post(0,$cap,tension='
    const low = clean(source + '.45)')
    const high = clean(source + '.85)')
    assert.notEqual(low.outline('I'), high.outline('I'))
  }
})
test('a joined bowl exposes its inner curve independently from the outer shoulder', () => {
  const a = clean(
    'foundation geometric weight=85 width=1.04 slant=7 xHeight=498 contrast=.14 roundness=.9 notch=-.033 serif=46 serifStyle=wedge',
    'bpdqa',
  )
  const original = a.extract('b')
  const b = clean(original.replace('bowl($span,', 'bowl($span,inner=.558,'))
  const cs = (L) => ops.outline(L.raw.get('b')).contours.map((c) => JSON.stringify(c.edges))
  assert.equal(cs(a)[0], cs(b)[0])
  assert.notEqual(cs(a)[1], cs(b)[1])
  clean(
    'foundation geometric aForm=double width=.78 weight=88 contrast=.22 roundness=.93 aperture=-13 xHeight=468 serif=7 slant=-3',
    'a',
  )
})
