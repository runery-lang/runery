import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'
import { ops } from '../scripts/runtime.mjs'

function draw(settings, key = 'y') {
  const L = letters('foundation oldstyle ' + settings + '\n', { only: key, unspaced: true, cache: false })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, L.keys), [], settings)
  const s = ops.outline(L.font.get(key))
  assert.equal(s.contours.length, key === 'j' ? 2 : 1)
  assert.ok(Math.abs(s.bounds.bottom - L.settings.desc) < 0.01)
  return L
}
test('Old Style j keeps a legible hook at both widths and descender limits', () => {
  for (const w of [0.86, 1.14])
    for (const depth of [195, 285])
      for (const slant of [-10, 12])
        draw(
          'width=' +
            w +
            ' descender=' +
            depth +
            ' slant=' +
            slant +
            ' stem=112 hair=24 xHeight=405 terminalSize=.86 lip=14',
          'j',
        )
})
test('a vertical j uses the same live return as the inclined y', () => {
  const L = letters('foundation oldstyle\n', { only: 'jy', unspaced: true, cache: false })
  assert.deepEqual(L.affected(['_fall']), ['j', 'y'])
  assert.equal(L.fields('j.tail').fields.m.value, 0)
  assert.ok(L.fields('y.right').fields.m.value > 0)
})
for (const [label, settings] of [
  ['Old Style diamond', 'aForm=single gForm=single reach=40 descender=242 dotForm=diamond'],
  [
    'a light terminal with a long drop',
    'width=1.06 xHeight=419 stem=101 hair=34 stress=13 descender=284 slant=-3 serifStyle=slab reach=53 bracket=50 lip=21 tension=.59 asymmetry=.08 terminalForm=teardrop terminalSize=.89',
  ],
  [
    'a high-contrast heavy terminal',
    'width=.93 xHeight=448 stem=89 hair=37 stress=25 descender=262 slant=8 serifStyle=bracketed reach=39 bracket=29 lip=23 tension=.65 asymmetry=.18 terminalForm=teardrop terminalSize=1.13',
  ],
  [
    'a cut tail near the join',
    'width=.93 xHeight=436 stem=97 hair=31 stress=24 descender=269 slant=-9 serifStyle=wedge reach=55 bracket=27 lip=28 tension=.45 asymmetry=.19 terminalForm=cut terminalSize=1.1',
  ],
])
  test('Old Style y turns smoothly in ' + label, () => {
    draw(settings)
  })
for (const terminalForm of ['teardrop', 'cut'])
  test('the ' + terminalForm + ' tail preserves its stroke count and alignment', () => {
    for (const [axis, values] of Object.entries({
      descender: [195, 220, 242, 285],
      stem: [66, 84, 112],
      width: [0.86, 0.93, 1, 1.14],
      terminalSize: [0.86, 1, 1.16],
    })) {
      const samples = values.map((v) => ({
        at: { [axis]: v },
        source: draw('terminalForm=' + terminalForm + ' ' + axis + '=' + v),
      }))
      const report = partCorrespondence(samples, { only: 'y' })
      assert.deepEqual(report.findings, [], axis)
    }
  })
